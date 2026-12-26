import { AiError, callGemini } from '@fahim/ai';

export interface Turn { speaker: 'explainer' | 'student'; text: string }
export interface Clip { from: number; to: number; seconds: number; wav: Buffer }
/** The one door to any voice engine. Clips arrive one by one, so listening can start before the last is made. */
export interface Voice { speak(turns: Turn[], signal?: AbortSignal): AsyncGenerator<Clip> }

const MODEL = 'gemini-3.8-flash-tts';
const CAST = { explainer: { name: 'Sharif', voice: 'Charon' }, student: { name: 'Mona', voice: 'Leda' } };
const STYLE = {
  explainer: 'Egyptian Arabic, Cairo accent. A warm, lively university tutor talking to a friend, never reading aloud. English medical terms in clear English.',
  student: 'Egyptian Arabic, Cairo accent. A curious student who reacts, interrupts and gets it. English medical terms in clear English.',
};
/** About a minute of speech. Longer clips drift away from the chosen voice, and make the listener wait. */
const CLIP_LETTERS = 900;

export function clipsOf(turns: Turn[], limit = CLIP_LETTERS): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  let letters = Infinity;
  for (const [i, turn] of turns.entries()) {
    const last = out.at(-1);
    if (last && letters + turn.text.length <= limit) last.to = i;
    else {
      out.push({ from: i, to: i });
      letters = 0;
    }
    letters += turn.text.length;
  }
  return out;
}

export function geminiVoice(apiKey: string, host?: string): Voice {
  return {
    async *speak(turns, signal) {
      for (const { from, to } of clipsOf(turns)) {
        const answer = await callGemini(
          apiKey,
          MODEL,
          {
            contents: [{ role: 'user', parts: turns.slice(from, to + 1).map((t) => ({ text: spoken(t.text), speechMetadata: { speaker: CAST[t.speaker].name, style: STYLE[t.speaker] } })) }],
            generationConfig: { responseModalities: ['AUDIO'], speechConfig: { multiSpeakerVoiceConfig: { speakerVoiceConfigs: Object.values(CAST).map((c) => ({ speaker: c.name, voiceConfig: { prebuiltVoiceConfig: { voiceName: c.voice } } })) } } },
          },
          signal,
          host,
        );
        const audio = answer.candidates[0]?.content?.parts.find((p) => p.inlineData)?.inlineData;
        if (!audio) throw new AiError('invalid', 'no audio came back');
        yield { from, to, ...toWav(Buffer.from(audio.data, 'base64'), audio.mimeType) };
      }
    },
  };
}
/** Marks that are for the eye only. */
export const spoken = (text: string) => text.replace(/\*\*|==/g, '').replace(/\s+/g, ' ').trim();

/** Google sends bare 16-bit sound. Browsers need a header in front of it that says how fast to play it. */
export function toWav(sound: Buffer, type: string): { wav: Buffer; seconds: number } {
  if (sound.subarray(0, 4).toString('latin1') === 'RIFF') {
    const bytesPerSecond = sound.readUInt32LE(28);
    return { wav: sound, seconds: (sound.length - 44) / bytesPerSecond };
  }
  const rate = Number(type.match(/rate=(\d+)/)?.[1] ?? 24000);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(36 + sound.length, 4);
  head.write('WAVEfmt ', 8, 'latin1');
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // plain samples
  head.writeUInt16LE(1, 22); // one channel
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36, 'latin1');
  head.writeUInt32LE(sound.length, 40);
  return { wav: Buffer.concat([head, sound]), seconds: sound.length / (rate * 2) };
}
