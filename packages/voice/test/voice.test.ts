import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from 'vitest';
import { clipsOf, geminiVoice, spoken, toWav, type Turn } from '../src/index.ts';

const turn = (n: number, speaker: Turn['speaker'] = 'student'): Turn => ({ speaker, text: 'ا'.repeat(n) });
test('clips are about a minute, and no turn is lost', () => {
  expect(clipsOf([turn(400), turn(400), turn(400), turn(2000), turn(10)])).toEqual([{ from: 0, to: 1 }, { from: 2, to: 2 }, { from: 3, to: 3 }, { from: 4, to: 4 }]);
  expect(clipsOf([])).toEqual([]);
});
test('sound without a header gets one with the right speed', () => {
  const { wav, seconds } = toWav(Buffer.alloc(48000), 'audio/L16;codec=pcm;rate=24000');
  expect([wav.toString('latin1', 0, 4), wav.readUInt32LE(24), seconds, wav.length]).toEqual(['RIFF', 24000, 1, 48044]);
  expect(toWav(wav, 'audio/wav').seconds).toBe(1);
});
test('marks are not read aloud', () => expect(spoken('ده **مهم** و==للحفظ==')).toBe('ده مهم وللحفظ'));
test('both speakers are sent with their own voices', async () => {
  let body: any;
  const server = createServer((q, s) => { let t = ''; q.on('data', (d: Buffer) => (t += d.toString())); q.on('end', () => { body = JSON.parse(t); s.end(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: Buffer.alloc(4800).toString('base64') } }] } }] })); }); }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const clips = [];
  for await (const c of geminiVoice('k', `http://127.0.0.1:${(server.address() as AddressInfo).port}`).speak([turn(5, 'explainer'), turn(5)])) clips.push(c);
  server.close();
  expect(clips.map((c) => [c.from, c.to, c.seconds])).toEqual([[0, 1, 0.1]]);
  const voices = body.generationConfig.speechConfig.multiSpeakerVoiceConfig.speakerVoiceConfigs;
  expect(new Set(voices.map((v: any) => v.voiceConfig.prebuiltVoiceConfig.voiceName)).size).toBe(2);
  expect(body.contents[0].parts.map((p: any) => p.speechMetadata.speaker)).toEqual([voices[0].speaker, voices[1].speaker]);
});
