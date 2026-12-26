// A stand-in for the AI, used by the tests and by `AI_PROVIDER=mock`. It costs nothing, needs no internet, and says it is not real.
import type { Ai, AiRequest } from '@fahim/ai';
import { toWav, type Voice } from '@fahim/voice';

const linesIn = (text: string) => [...text.matchAll(/^\[(\d+\.\d+)\](?: \([^)]*\))? (.*)$/gm)].map((m) => ({ id: m[1] ?? '', text: m[2] ?? '' }));
function answer(request: AiRequest<unknown>): unknown {
  const text = request.prompt.map((p) => ('text' in p ? p.text : '')).join('\n');
  const lines = linesIn(text);
  if (text.includes('figure_text')) {
    const slides = [...text.matchAll(/^سلايد (\d+)$/gm)].map((m) => Number(m[1]));
    return { slides: slides.map((number) => ({ number, figure_text: number === slides[0] ? ['كلام من الرسمة (تجريبي)'] : [], figure_meaning: null })), concepts: lines.slice(0, 2).map((l) => ({ name: l.text.slice(0, 40), arabic: 'مفهوم تجريبي', meaning: `معنى تجريبي لـ${l.text.slice(0, 30)}`, learn: 'understand', lines: [l.id] })) };
  }
  if (text.includes('comparisons:')) {
    const all = linesIn(request.context ?? '');
    const slides = [...(request.context ?? '').matchAll(/^## سلايد (\d+)$/gm)].map((m) => Number(m[1]));
    const sections = Array.from({ length: Math.ceil(slides.length / 3) }, (_, i) => ({ title: `جزء تجريبي ${i + 1}`, goal: 'يفهم الجزء ده', slides: slides.slice(i * 3, i * 3 + 3) }));
    return { sections, relations: [{ from: 'Weak pelvic floor', verb: 'بيسبب', to: 'Leakage', why: 'سبب تجريبي', origin: 'lecture', line: all[0]?.id ?? null }], comparisons: [{ title: 'SUI و UUI', items: ['SUI', 'UUI'], rows: [{ point: 'Trigger', values: ['Cough', 'Urgency'] }], key: 'الفرق في السبب' }], summary: ['**خلاصة تجريبية** مش للمذاكرة'] };
  }
  if (text.includes('fixes:')) return { fixes: [] };
  if (text.includes('بودكاست')) return { turns: lines.flatMap((l, i) => [{ speaker: 'student', text: `طب يعني إيه ${l.text.slice(0, 60)}؟`, lines: [] }, { speaker: 'explainer', text: `ده كلام تجريبي بيشرح السطر رقم ${i + 1}: ${l.text}`, lines: [l.id] }]) };
  if (text.includes('اكتب امتحان')) {
    const [, mcq = '0', essay = '0'] = text.match(/بالظبط: (\d+) سؤال mcq و(\d+) سؤال essay/) ?? [];
    const pick = (i: number) => lines[i % lines.length] ?? { id: '1.1', text: '' };
    return { questions: [
      ...Array.from({ length: Number(mcq) }, (_, i) => ({ kind: 'mcq', skill: 'فهم', topic: `موضوع ${1 + (i % 2)}`, text: `Trial question ${i + 1} about: ${pick(i).text}`, options: ['Right', 'Wrong 1', 'Wrong 2', 'Wrong 3'].map((t, n) => ({ text: `${t} (${i + 1})`, correct: n === 0, why: 'سبب تجريبي' })), answer: '', marks: [], why: 'شرح تجريبي', line: pick(i).id })),
      ...Array.from({ length: Number(essay) }, (_, i) => ({ kind: 'essay', skill: 'تطبيق', topic: 'مقالي', text: `Trial essay ${i + 1}`, options: [], answer: 'Model answer', marks: ['one', 'two'], why: 'شرح تجريبي', line: pick(i).id })),
    ] };
  }
  if (text.includes('صحح الإجابات')) return { grades: [...text.matchAll(/<item number="(\d+)">/g)].map((m) => ({ number: Number(m[1]), score: 0.5, feedback: 'تصحيح تجريبي' })) };
  if (text.includes('<old>')) return { body: ['شرح تجريبي بطريقة تانية.'] };
  return { points: lines.map((l) => ({ title: l.text.slice(0, 50), lines: [l.id], kind: 'understand', body: [`**شرح تجريبي** للسطر: ${l.text}`, 'النص ده مش من AI حقيقي، ومش للمذاكرة.'], extra: null })) };
}

export const fakeAi: Ai = {
  parallel: 2,
  async ask(request, signal) {
    await new Promise((resolve) => setTimeout(resolve, Number(process.env.FAKE_AI_DELAY ?? 5)));
    signal?.throwIfAborted();
    return { data: request.schema.parse(answer(request)), usage: { model: 'fake', input: 1000, cached: 0, output: 1000, cost: 0.01 } };
  },
};
export const fakeVoice: Voice = {
  async *speak(turns) {
    for (let from = 0; from < turns.length; from += 4) {
      const to = Math.min(turns.length - 1, from + 3);
      const seconds = to - from + 1;
      const tone = Buffer.alloc(seconds * 24000 * 2);
      for (let i = 0; i < seconds * 24000; i++) tone.writeInt16LE(Math.round(2500 * Math.sin((i * 2 * Math.PI * (i / 24000) % 2 < 1 ? 220 : 330) / 24000)), i * 2);
      yield { from, to, ...toWav(tone, 'audio/L16;rate=24000') };
    }
  },
};
