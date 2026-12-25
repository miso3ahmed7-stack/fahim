import { Tag } from '@fahim/ui';
import { slideOfLine } from '../../samples/logic.ts';
import type { Lecture } from '../../samples/types.ts';

/** What the understanding engine stored: concepts, how they connect, and where each link came from. */
export function KnowledgeTab({ lecture }: { lecture: Lecture }) {
  return (
    <>
      <p className="mb-6 max-w-[68ch] text-muted">دي العلاقات اللي النظام فهمها من المحاضرة، ومنها بيطلع الشرح والحوار والأسئلة. لو لقيت علاقة غلط هنا، كل اللي بعدها هيتأثر.</p>
      <ul className="grid gap-4 lg:grid-cols-2">
        {lecture.relations.map((r) => (
          <li key={r.from + r.to} className="rounded-panel bg-panel p-5">
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 text-center">
              <strong className="rounded-control bg-page px-3 py-3"><bdi>{r.from}</bdi></strong>
              <span className="flex flex-col items-center text-sm font-semibold text-link">{r.verb}<span aria-hidden className="text-xl leading-none">←</span></span>
              <strong className="rounded-control bg-page px-3 py-3"><bdi>{r.to}</bdi></strong>
            </div>
            <p className="mt-4"><strong>ليه؟</strong> {r.why}</p>
            <p className="mt-3 flex flex-wrap gap-2"><Tag>سلايد {slideOfLine(r.line)}</Tag>{r.origin === 'inferred' && <Tag look="outline">استنتاج</Tag>}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
