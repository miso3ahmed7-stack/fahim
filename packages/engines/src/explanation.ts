import { z } from 'zod';
import type { Ai, Usage } from '@fahim/ai';
import { PERSONA, realLines, showLines, type Line } from './common.ts';

export interface Point { title: string; body: string[]; kind: 'memorise' | 'understand'; lines: string[]; extra: { origin: 'inferred' | 'outside'; text: string } | null }
const PointShape = z.object({
  title: z.string(),
  lines: z.array(z.string()),
  kind: z.enum(['memorise', 'understand']),
  body: z.array(z.string()),
  extra: z.object({ origin: z.enum(['inferred', 'outside']), text: z.string() }).nullable(),
});
const Points = z.object({ points: z.array(PointShape) });
const Review = z.object({ checks: z.array(z.object({ sentence: z.number(), weakest: z.string(), doubt: z.string(), correct: z.boolean(), rewritten: z.string().nullable() })) });

const RULES = `- lines: أرقام السطور اللي النقطة بتشرحها. متكتبش رقم سطر إلا لو شرحته فعلًا. اجمع السطور المرتبطة ببعض، لحد 4 في النقطة.
- body: فقرات قصيرة. ابدأ بالمعنى ببساطة، وبعده **ليه** و**إزاي** بيحصل خطوة خطوة. ترجمة السطر لوحدها مش شرح.
- فسّر كل مصطلح واختصار ورقم أول ما يظهر. لو فيه رسمة، قول للطالب يبص على إيه فيها.
- كل كلمة علمية لازم تكون في مكانها: متزوّدش وصف زي «كيميائيًا» أو «هرمونيًا» غير لو ده اللي بيحصل فعلًا.
- مثال من عيادة أو تشبيه من الحياة لما يسهّل فعلًا، مش في كل نقطة.
- طول الشرح على قد صعوبة السطر: عنوان بسيط ياخد جملة، وآلية معقدة تاخد خطوات.
- حط ==علامتين== حوالين التعريفات والأرقام اللي تتحفظ بالنص، و**نجمتين** حوالين المهم.
- kind: memorise لو المطلوب حفظه بالنص، وunderstand لو المطلوب فهمه.
- extra: معلومة مش مكتوبة في المحاضرة بس بتكمّل الفهم. origin تبقى inferred لو استنتاج من المحاضرة، وoutside لو من بره. لو مفيش اكتب null. أي حاجة من بره المحاضرة مكانها هنا بس، ومتدخلش في body.`;

export interface Explained { points: Point[]; /** Lines that still have no explanation. The screen shows them instead of hiding them. */ missed: string[] }

/** Explains one part of the lecture and checks, in code, that no line was left out. A model that is able to then reviews the result. */
export async function explainSection(ai: Ai, input: { context: string; number: number; total: number; title: string; goal: string; lines: Line[] }, spend: (u: Usage) => void, signal?: AbortSignal): Promise<Explained> {
  const { context, lines } = input;
  const order = lines.map((l) => l.id);
  const known = new Set(order);
  const missing = (points: Point[]) => { const done = new Set(points.flatMap((p) => p.lines)); return lines.filter((l) => !done.has(l.id)); };
  const write = async (text: string) => {
    const { data, usage } = await ai.ask({ system: PERSONA, context, schema: Points, prompt: [{ text }] }, signal);
    spend(usage);
    return data.points.map((p) => ({ ...p, lines: realLines(p.lines, known), body: p.body.map((b) => b.trim()).filter(Boolean) })).filter((p) => p.lines.length && p.body.length);
  };

  let points = await write(`اشرح الجزء ${input.number} من ${input.total}: «${input.title}». الهدف: ${input.goal}

السطور المطلوبة:
${showLines(lines)}

اشرح كل سطر فيهم، لأن أي سطر يعدي من غير شرح ممكن يبقى سؤال يضيع. points بترتيب الفهم المنطقي:
${RULES}`);
  const left = missing(points);
  if (left.length) {
    const more = await write(`السطور دي من جزء «${input.title}» لسه من غير شرح:\n${showLines(left)}\n\nاشرحها كلها:\n${RULES}`);
    points = inOrder([...points, ...more], order);
  }

  const explained = () => ({ points, missed: missing(points).map((l) => l.id) });
  if (!ai.canReview) return explained();

  const sentences = sentencesOf(points);
  const { data, usage } = await ai.ask(
    {
      system: PERSONA,
      context,
      schema: Review,
      prompt: [{
        text: `إنت دلوقتي دكتور تاني بيراجع شرح مكتبوش، ومهمته يمسك الغلط قبل ما الطالب يحفظه. دي جمل الشرح:
${sentences.map((t, n) => `(${n + 1}) ${t.text}`).join('\n')}

checks: حكم على كل جملة برقمها، من غير ما تسيب ولا واحدة:
- weakest: أكتر كلمة أو كلمتين في الجملة ممكن يبقوا غلط علميًا، منسوخين بالنص. لازم تختار حتى لو الجملة شكلها سليم.
- doubt: اسأل عنها: هل العملية دي بتحصل كده فعلًا؟ هل الكلمة دي زيادة أو مش في مكانها؟ هل الاتجاه مقلوب؟ وجاوب في جملة قصيرة. مثال: «هرمونيًا» في «العضلة بتنقبض عصبيًا وهرمونيًا» غلط، لأن الانقباض ده بإشارة عصبية بس.
- correct: false لو طلعت غلط أو زيادة ملهاش أساس، وtrue لو سليمة. الأسلوب مش غلطة.
- rewritten: الجملة كاملة بعد التصليح وبنفس الأسلوب لو correct تبقى false، وغير كده null.`,
      }],
    },
    signal,
  );
  spend(usage);
  points = corrected(points, sentences, data.checks);
  return explained();
}

export interface Sentence { point: number; paragraph: number; text: string }
/** The explanation sentence by sentence, because a reviewer who reads a whole page nods, and one who judges each sentence does not. */
export const sentencesOf = (points: Point[]): Sentence[] =>
  points.flatMap((p, point) => p.body.flatMap((body, paragraph) => body.split(/(?<=[.!؟?؛])\s+(?=\S)/).filter((t) => t.trim().length > 12).map((text) => ({ point, paragraph, text }))));

/** Replaces only the sentences found wrong. Everything else stays exactly as it was written. */
export function corrected(points: Point[], sentences: Sentence[], checks: { sentence: number; correct: boolean; rewritten: string | null }[]): Point[] {
  const out = points.map((p) => ({ ...p, body: [...p.body] }));
  for (const check of checks) {
    const sentence = sentences[check.sentence - 1];
    const better = check.rewritten?.trim();
    if (check.correct || !sentence || !better) continue;
    const body = out[sentence.point]?.body;
    const paragraph = body?.[sentence.paragraph];
    if (body && paragraph) body[sentence.paragraph] = paragraph.replace(sentence.text, () => better);
  }
  return out;
}

/** Puts added points where their lines come in the lecture. */
export const inOrder = (points: Point[], order: string[]) => {
  const place = (p: Point) => Math.min(...p.lines.map((l) => order.indexOf(l)));
  return points.toSorted((a, b) => place(a) - place(b));
};

const Again = z.object({ body: z.array(z.string()) });
/** The same point from another angle, for a student who read the first explanation and is still stuck. */
export const explainAgain = (ai: Ai, input: { context: string; title: string; old: string[]; lines: Line[]; note: string }, signal?: AbortSignal) =>
  ai.ask(
    {
      system: PERSONA,
      context: input.context,
      schema: Again,
      prompt: [{
        text: `الطالب قرا الشرح ده للنقطة «${input.title}» ولسه مش فاهم:
<old>
${input.old.join('\n')}
</old>
السطور:
${showLines(input.lines)}
${input.note ? `اللي واقف معاه: <student>${input.note}</student>\n` : ''}
اشرحها بطريقة مختلفة تمامًا: ابدأ من الأساس اللي الشرح القديم افترض إنه معروف، واستخدم تشبيه من الحياة اليومية، وخطوات أصغر. body فقرات قصيرة، من غير مقدمة.`,
      }],
    },
    signal,
  );
