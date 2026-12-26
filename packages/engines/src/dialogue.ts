import { z } from 'zod';
import type { Ai, Usage } from '@fahim/ai';
import { PERSONA, showLines, type Line } from './common.ts';

const Dialogue = z.object({ turns: z.array(z.object({ speaker: z.enum(['explainer', 'student']), text: z.string(), lines: z.array(z.string()) })) });
export interface Turn { speaker: 'explainer' | 'student'; text: string }

/** Writes a talk between a tutor and a student that teaches one part of the lecture. */
export async function writeDialogue(ai: Ai, input: { context: string; title: string; goal: string; lines: Line[] }, spend: (u: Usage) => void, signal?: AbortSignal): Promise<Turn[]> {
  const ask = async (extra = '') => {
    const { data, usage } = await ai.ask(
      {
        system: PERSONA,
        context: input.context,
        schema: Dialogue,
        prompt: [{
          text: `اكتب حلقة بودكاست قصيرة بين شريف (explainer، معيد) ومنى (student، طالبة) عن جزء «${input.title}». الهدف: ${input.goal}

السطور اللي لازم تتغطى كلها:
${showLines(input.lines)}

- كلام مصري طبيعي بيتسمع مش بيتقري: جمل قصيرة، ردود فعل، «طب استنى»، «يعني إيه»، «آه فهمت». من غير فصحى ومن غير مبالغة في الهزار.
- منى بتسأل الأسئلة اللي أي طالب هيسألها: ليه؟ إزاي؟ إيه الفرق؟ وساعات تفهم غلط، وشريف يقولها إن ده غلط ويصلحلها في الجملة اللي بعدها على طول. ومرة أو اتنين تعيد الفكرة بكلامها.
- شريف بيشرح السبب والآلية، ويدي مثال من العيادة أو الحياة، ويقول اللي الدكتور ممكن يسأل فيه من المحاضرة.
- المصطلحات بالإنجليزي، ومعناها بالعربي أول مرة. الأرقام والرموز اكتبها زي ما بتتقال، زي «أكبر من 30» مش «> 30». من غير تنسيق ولا نجوم ولا وصف حركات.
- كل المعلومات من المحاضرة. لو قال حاجة من بره، يقول إنها من بره المحاضرة.
- ابدأ بموقف أو سؤال يشد، مش «أهلا بيكم». واقفل بمنى بتلخص الجزء في جملتين.
- الجملة الواحدة لحد 60 كلمة. وlines أرقام السطور اللي الجملة دي بتغطيها.${extra}`,
        }],
      },
      signal,
    );
    spend(usage);
    const covered = new Set(data.turns.flatMap((t) => t.lines));
    return { turns: data.turns.map(({ speaker, text }) => ({ speaker, text: text.trim() })).filter((t) => t.text), missed: input.lines.filter((l) => !covered.has(l.id)) };
  };
  const first = await ask();
  // A heading that nobody says is fine. Real content that nobody mentions is worth writing it again.
  if (first.missed.length <= Math.max(1, input.lines.length * 0.15)) return first.turns;
  const second = await ask(`\n- المحاولة اللي فاتت سابت السطور دي، فاتأكد إنها تتقال: ${first.missed.map((l) => l.id).join(', ')}`);
  return second.missed.length < first.missed.length ? second.turns : first.turns;
}
