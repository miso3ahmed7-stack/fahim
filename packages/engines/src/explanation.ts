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
const Review = z.object({ fixes: z.array(z.object({ point: z.number(), problem: z.string(), body: z.array(z.string()) })) });

const RULES = `- lines: أرقام السطور اللي النقطة بتشرحها. متكتبش رقم سطر إلا لو شرحته فعلًا. اجمع السطور المرتبطة ببعض، لحد 4 في النقطة.
- body: فقرات قصيرة. ابدأ بالمعنى ببساطة، وبعده **ليه** و**إزاي** بيحصل خطوة خطوة. ترجمة السطر لوحدها مش شرح.
- فسّر كل مصطلح واختصار ورقم أول ما يظهر. لو فيه رسمة، قول للطالب يبص على إيه فيها.
- مثال من عيادة أو تشبيه من الحياة لما يسهّل فعلًا، مش في كل نقطة.
- طول الشرح على قد صعوبة السطر: عنوان بسيط ياخد جملة، وآلية معقدة تاخد خطوات.
- حط ==علامتين== حوالين التعريفات والأرقام اللي تتحفظ بالنص، و**نجمتين** حوالين المهم.
- kind: memorise لو المطلوب حفظه بالنص، وunderstand لو المطلوب فهمه.
- extra: معلومة مش مكتوبة في المحاضرة بس بتكمّل الفهم. origin تبقى inferred لو استنتاج من المحاضرة، وoutside لو من بره. لو مفيش اكتب null. أي حاجة من بره المحاضرة مكانها هنا بس، ومتدخلش في body.`;

export interface Explained { points: Point[]; /** Lines that still have no explanation. The screen shows them instead of hiding them. */ missed: string[] }

/** Explains one part of the lecture, checks that no line was left out, and has the result reviewed. */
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

  const { data, usage } = await ai.ask(
    {
      system: PERSONA,
      context,
      schema: Review,
      prompt: [{
        text: `راجع الشرح ده كأنك دكتور تاني مكتبوش، على سطور المحاضرة:
${points.map((p, i) => `<point number="${i + 1}" lines="${p.lines.join(', ')}">\n${p.title}\n${p.body.join('\n')}\n</point>`).join('\n')}

fixes: النقط اللي فيها غلطة علمية، أو بتعارض المحاضرة، أو سابت مضمون سطر من سطورها، أو فيها معلومة من بره المحاضرة من غير ما تتقال. لكل واحدة: point رقمها، problem المشكلة في جملة، وbody النص كامل بعد التصليح بنفس الأسلوب. متغيّرش حاجة سليمة، ولو كله سليم سيبها فاضية.`,
      }],
    },
    signal,
  );
  spend(usage);
  for (const fix of data.fixes) {
    const point = points[fix.point - 1];
    const body = fix.body.map((b) => b.trim()).filter(Boolean);
    if (point && body.length) point.body = body;
  }
  return { points, missed: missing(points).map((l) => l.id) };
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
