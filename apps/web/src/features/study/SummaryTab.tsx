import type { Study } from '@fahim/contracts';
import { Tag } from '@fahim/ui';
import { Link } from 'react-router';
import { Rich } from '../../app/Text.tsx';
import { slideOf } from './logic.ts';

export function SummaryTab({ study }: { study: Study }) {
  return (
    <div className="flex flex-col gap-12">
      <ol className="flex max-w-[72ch] list-decimal flex-col gap-3 ps-7 text-lg marker:text-muted">{study.summary.map((s, i) => <li key={i}><Rich>{s}</Rich></li>)}</ol>
      {study.comparisons.map((c) => (
        <section key={c.title}>
          <h2 className="text-2xl"><bdi>{c.title}</bdi></h2>
          <p className="mt-1 mb-4 max-w-[68ch]">{c.key}</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-md border-collapse text-start">
              <thead><tr className="bg-brand text-white"><th className="p-3 text-start font-semibold">وجه المقارنة</th>{c.items.map((i) => <th key={i} dir="auto" className="p-3 text-start font-semibold">{i}</th>)}</tr></thead>
              <tbody>{c.rows.map((r) => <tr key={r.point} className="border-b border-line align-top"><th className="p-3 text-start font-semibold"><bdi>{r.point}</bdi></th>{r.values.map((v, i) => <td key={i} dir="auto" className="p-3 text-start">{v}</td>)}</tr>)}</tbody>
            </table>
          </div>
          {c.rows.some((r) => r.values.some((v) => v.includes('(*)'))) && <p className="mt-2 text-sm text-muted">(*) من بره المحاضرة</p>}
        </section>
      ))}
    </div>
  );
}

/** What the understanding engine stored: how the lecture's ideas connect, and where each link came from. */
export function KnowledgeTab({ study, lectureId }: { study: Study; lectureId: string }) {
  const source = (line: string) => <Link to={`/lectures/${lectureId}/pages?p=${slideOf(line)}`} className="text-link underline">سلايد {slideOf(line)}</Link>;
  return (
    <>
      <p className="mb-6 max-w-[68ch] text-muted">ده اللي النظام فهمه من المحاضرة، ومنه بتطلع الأسئلة. لو لقيت علاقة غلط هنا، راجعها على السلايد.</p>
      <ul className="grid gap-4 lg:grid-cols-2">
        {study.relations.map((r, i) => (
          <li key={i} className="rounded-panel bg-panel p-5">
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 text-center">
              <strong className="rounded-control bg-page px-3 py-3 break-words"><bdi>{r.from}</bdi></strong>
              <span className="flex flex-col items-center text-sm font-semibold text-link">{r.verb}<span aria-hidden className="text-xl leading-none">←</span></span>
              <strong className="rounded-control bg-page px-3 py-3 break-words"><bdi>{r.to}</bdi></strong>
            </div>
            <p className="mt-4"><strong>ليه؟</strong> {r.why}</p>
            <p className="mt-3 text-sm">{r.line && source(r.line)}{r.origin === 'inferred' && <Tag look="outline">استنتاج</Tag>}</p>
          </li>
        ))}
      </ul>
      <h2 className="mt-12 mb-3 text-2xl">المفاهيم</h2>
      <dl className="grid gap-x-10 lg:grid-cols-2">
        {study.concepts.map((c, i) => (
          <div key={i} className="border-b border-line py-4">
            <dt className="flex flex-wrap items-center gap-x-3 font-semibold"><bdi>{c.name}</bdi><span className="font-normal text-muted">{c.arabic}</span>{c.learn === 'memorise' && <Tag look="marker">للحفظ</Tag>}</dt>
            <dd className="mt-1">{c.meaning} {c.lines[0] && <span className="text-sm">{source(c.lines[0])}</span>}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
