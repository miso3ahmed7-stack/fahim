import { z } from 'zod';
import type { Ai, Part, Usage } from '@fahim/ai';
import { lectureText, PERSONA, realLines, showLines, type Concept, type Relation, type Slide } from './common.ts';

const Seen = z.object({
  slides: z.array(z.object({ number: z.number(), figure_text: z.array(z.string()), figure_meaning: z.string().nullable() })),
  concepts: z.array(z.object({ name: z.string(), arabic: z.string(), meaning: z.string(), learn: z.enum(['memorise', 'understand']), lines: z.array(z.string()) })),
});
export interface SeenSlides { figures: { number: number; lines: string[] }[]; concepts: Concept[] }

/** Looks at a few slides as pictures and text together, so tables, arrows and labels count as much as sentences. */
export async function seeSlides(ai: Ai, slides: (Slide & { picture: Buffer | null })[], signal?: AbortSignal): Promise<{ data: SeenSlides; usage: Usage }> {
  const prompt: Part[] = slides.flatMap((s): Part[] => [{ text: `سلايد ${s.number}\nالسطور اللي اتقرت منه:\n${showLines(s.lines) || '(مفيش)'}` }, ...(s.picture ? [{ image: s.picture }] : [])]);
  prompt.push({
    text: `افهم السلايدات دي، وطلّع:
slides: لكل سلايد فيه صورة أو رسمة أو جدول:
- figure_text: كل كلام مكتوب في الصورة ومش موجود في السطور اللي فوق، زي أسماء الأجزاء على الرسمة، وصفوف الجدول (كل صف في عنصر واحد، والخانات بينها |)، والأرقام. انقله زي ما هو. لو كل الكلام موجود فوق سيبها فاضية.
- figure_meaning: الرسمة بتوضح إيه علميًا في جملة أو اتنين، بما فيها الأسهم والاتجاهات. لو شعار أو زينة أو مفيش رسمة اكتب null.
- لو كلمة مش واضحة اكتب [مش واضح] مكانها ومتخمنش.
concepts: المفاهيم اللي السلايدات بتشرحها فعلًا، من غير تكرار:
- name بالإنجليزي زي المحاضرة، arabic المعنى في كلمتين تلاتة، meaning الفكرة وليه بتحصل في جملة أو اتنين.
- learn: memorise للتعريفات والأرقام والتصنيفات والقوايم، وunderstand للآليات والأسباب.
- lines: أرقام السطور اللي بتثبت المفهوم.`,
  });
  const { data, usage } = await ai.ask({ system: PERSONA, prompt, schema: Seen }, signal);
  const known = new Set(slides.flatMap((s) => s.lines.map((l) => l.id)));
  const linesOf = new Map(slides.map((s) => [s.number, s.lines]));
  return {
    data: {
      figures: data.slides.filter((s) => linesOf.has(s.number)).map((s) => ({ number: s.number, lines: [...onlyNew(s.figure_text, linesOf.get(s.number) ?? []), ...(s.figure_meaning ? [s.figure_meaning] : [])].map((t) => t.trim()).filter(Boolean) })).filter((s) => s.lines.length),
      concepts: data.concepts.map((c) => ({ ...c, lines: realLines(c.lines, known) })),
    },
    usage,
  };
}

/** Models like to copy out what they were already given, sometimes with its table cells in the wrong place. Only words that are really new count. */
export function onlyNew(found: string[], lines: { text: string }[]): string[] {
  const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const known = new Set(lines.flatMap((l) => words(l.text)));
  return [...new Set(found)].filter((text) => {
    const all = words(text);
    return all.filter((w) => !known.has(w)).length > all.length * 0.25;
  });
}

const Plan = z.object({
  sections: z.array(z.object({ title: z.string(), goal: z.string(), slides: z.array(z.number()) })),
  relations: z.array(z.object({ from: z.string(), verb: z.string(), to: z.string(), why: z.string(), origin: z.enum(['lecture', 'inferred']), line: z.string().nullable() })),
  comparisons: z.array(z.object({ title: z.string(), compared_things: z.array(z.string()), rows: z.array(z.object({ aspect: z.string(), values: z.array(z.string()) })), key: z.string() })),
  summary: z.array(z.string()),
});
export interface Comparison { title: string; items: string[]; rows: { point: string; values: string[] }[]; key: string }
export interface LecturePlan { sections: { title: string; goal: string; slides: number[] }[]; relations: Relation[]; comparisons: Comparison[]; summary: string[] }

/** Reads the lecture as one story: its parts, what causes what, what gets mixed up, and what to remember. */
export async function planLecture(ai: Ai, title: string, slides: Slide[], concepts: Concept[], signal?: AbortSignal): Promise<{ data: LecturePlan; usage: Usage }> {
  const { data, usage } = await ai.ask(
    {
      system: PERSONA,
      context: lectureText(title, slides),
      effort: 'high',
      schema: Plan,
      prompt: [{
        text: `دي المفاهيم اللي طلعت من المحاضرة:
${concepts.map((c) => `- ${c.name} (${c.arabic}): ${c.meaning}`).join('\n')}

اربط المحاضرة كلها ببعضها:
- sections: قسّم السلايدات لأجزاء مذاكرة، كل جزء فكرة واحدة، من 2 لـ 7 سلايدات. كل سلايد يظهر في جزء واحد بس، ومتسيبش أي سلايد. title قصير، وgoal الطالب هيبقى قادر على إيه بعد الجزء ده.
- relations: أهم 5 لـ 15 علاقة بين المفاهيم: سبب ونتيجة، نوع من، عكس، علاج لـ، وربط Anatomy بـPhysiology بـPathology بـPhysiotherapy. from وto أسماء مفاهيم، verb كلمة أو كلمتين زي «بيسبب» أو «بيعالج»، why السبب العلمي. لو العلاقة مكتوبة في المحاضرة origin تبقى lecture ومعاها رقم السطر في line، ولو إنت استنتجتها تبقى inferred وline تبقى null.
- comparisons: جدول لكل حاجتين أو أكتر في المحاضرة ممكن يتلخبطوا أو ييجي عليهم سؤال «قارن»، لحد 5 جداول. compared_things الحاجات نفسها، زي ["SUI", "UUI"]، ومش أوجه المقارنة. كل صف aspect فيه وجه مقارنة واحد زي Trigger، وvalues قيمة لكل حاجة بنفس ترتيب compared_things. القيمة اللي المحاضرة مقالتهاش وإنت متأكد منها اكتب بعدها (*)، ولو مش متأكد اكتب —. key الفرق الأساسي في جملة. لو مفيش حاجة تستاهل سيبها فاضية.
- summary: الخلاصة اللي يراجع منها ليلة الامتحان، من 8 لـ 20 نقطة بالترتيب. كل تعريف ورقم وقايمة مهمة لازم تكون فيها. حط **نجمتين** حوالين المهم. من غير أي معلومة من بره المحاضرة.`,
      }],
    },
    signal,
  );
  const known = new Set(slides.flatMap((s) => s.lines.map((l) => l.id)));
  return {
    data: {
      sections: everySlideOnce(data.sections.length ? data.sections : [{ title, goal: '', slides: [] }], slides.map((s) => s.number)),
      relations: data.relations.map((r) => { const line = r.line ? (realLines([r.line], known)[0] ?? null) : null; return { ...r, line, origin: line ? r.origin : 'inferred' }; }),
      comparisons: data.comparisons.flatMap(tidyComparison),
      summary: data.summary,
    },
    usage,
  };
}

/** A table is only shown when every row has one value for each compared thing. Column names that do not fit are taken from a title such as "SUI vs UUI". */
export function tidyComparison(c: z.infer<typeof Plan>['comparisons'][number]): Comparison[] {
  const width = c.rows[0]?.values.length ?? 0;
  if (width < 2 || c.rows.some((r) => r.values.length !== width)) return [];
  const fromTitle = c.title.split(/\s+(?:vs\.?|versus|مقابل)\s+/i).map((t) => t.trim());
  const items = c.compared_things.length === width ? c.compared_things : fromTitle;
  return items.length === width ? [{ title: c.title, items, rows: c.rows.map((r) => ({ point: r.aspect, values: r.values })), key: c.key }] : [];
}

/** The promise is that nothing is skipped, so a slide the plan forgot joins the part before it, and a repeated one stays once. */
export function everySlideOnce<S extends { slides: number[] }>(sections: S[], numbers: number[]): S[] {
  const left = new Set(numbers);
  const all = sections.map((s) => ({ ...s, slides: s.slides.filter((n) => left.delete(n)) }));
  const out = all.some((s) => s.slides.length) ? all.filter((s) => s.slides.length) : all.slice(0, 1);
  for (const n of left) (out.findLast((s) => Math.min(...s.slides) < n) ?? out[0])?.slides.push(n);
  for (const s of out) s.slides.sort((a, b) => a - b);
  return out;
}
