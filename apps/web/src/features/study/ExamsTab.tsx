import type { ExamOrder, Lecture, Study } from '@fahim/contracts';
import { Button, Field } from '@fahim/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { RunStatus, useStart } from './Analyse.tsx';

const LEVELS = { easy: 'سهل', mixed: 'زي امتحان آخر الترم', hard: 'صعب' };
export function ExamsTab({ lecture, study, onChange }: { lecture: Lecture; study: Study; onChange: () => void }) {
  const [order, setOrder] = useState<ExamOrder>({ sectionId: null, mcq: 10, essay: 2, level: 'mixed' });
  const { start, error, busy } = useStart(onChange);
  const run = study.runs.find((r) => r.job === 'exam');
  const make = () => void start(`/lectures/${lecture.id}/exams`, order);
  const number = (value: string, most: number) => Math.min(most, Math.max(0, Math.round(Number(value) || 0)));
  const select = 'mt-1.5 block min-h-12 w-full rounded-control border border-line bg-page px-4 font-normal';
  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
      <form onSubmit={(e) => { e.preventDefault(); make(); }} className="flex flex-col gap-5">
        <h2 className="text-2xl">امتحان جديد</h2>
        <label className="font-semibold">على إيه؟<select value={order.sectionId ?? ''} onChange={(e) => setOrder({ ...order, sectionId: e.target.value || null })} className={select}><option value="">المحاضرة كلها</option>{study.sections.map((s) => <option key={s.id} value={s.id}>{s.number}. {s.title}</option>)}</select></label>
        <div className="grid grid-cols-2 gap-4">
          <Field label="اختيارات (MCQ)"><input type="number" min={0} max={40} value={order.mcq} onChange={(e) => setOrder({ ...order, mcq: number(e.target.value, 40) })} /></Field>
          <Field label="مقالي"><input type="number" min={0} max={10} value={order.essay} onChange={(e) => setOrder({ ...order, essay: number(e.target.value, 10) })} /></Field>
        </div>
        <label className="font-semibold">المستوى<select value={order.level} onChange={(e) => setOrder({ ...order, level: e.target.value as ExamOrder['level'] })} className={select}>{Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <Button type="submit" disabled={busy || run?.status === 'running' || order.mcq + order.essay === 0} className="self-start">اكتب الامتحان</Button>
        {error && <p role="alert" className="font-semibold text-bad">{error}</p>}
        {run && run.status !== 'done' && <RunStatus run={run} lectureId={lecture.id} onAgain={make} onChange={onChange} />}
      </form>
      <section>
        <h2 className="text-2xl">امتحاناتك</h2>
        {study.exams.length === 0 && <p className="mt-3 text-muted">لسه مفيش. أول امتحان هيظهر هنا، وتقدر تعيده أي وقت.</p>}
        <ul className="mt-2">
          {study.exams.map((e, i) => (
            <li key={e.id} className="border-b border-line">
              <Link to={`/exams/${e.id}`} className="flex items-center justify-between gap-4 py-4 hover:bg-panel">
                <span><span className="block font-semibold"><bdi>{e.title}</bdi></span><span className="text-sm text-muted">{e.questions} سؤال{i === 0 && e.best === null && '، جديد'}</span></span>
                <span className="text-end text-sm text-muted">{e.best === null ? 'ابدأ' : <><b className="block font-display text-2xl leading-tight font-semibold text-ink">{Math.round(e.best * 100)}%</b>أحسن نتيجة</>}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
