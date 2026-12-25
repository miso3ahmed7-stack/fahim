import { Button, cx, Tag } from '@fahim/ui';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Rich } from '../../app/Text.tsx';
import { slideOfLine, slidesOf } from '../../samples/logic.ts';
import type { Lecture, Point } from '../../samples/types.ts';

const ORIGIN = { inferred: 'استنتاج', outside: 'من بره المحاضرة' };

/** The explanation beside the lecture's own lines. Choosing either one points at the other. */
export function ExplainTab({ lecture }: { lecture: Lecture }) {
  const [index, setIndex] = useState(1);
  const [understood, setUnderstood] = useState(new Set([lecture.sections[0]?.id]));
  const [active, setActive] = useState<string[]>([]);
  const [slidesOpen, setSlidesOpen] = useState(false); // phones only: the slide starts folded
  const section = lecture.sections[index];
  if (!section) return null;
  const slides = slidesOf(lecture, section);
  const total = slides.flatMap((s) => s.lines).length;
  const isLast = index === lecture.sections.length - 1;
  const go = (to: number) => {
    setIndex(to);
    setActive([]);
    document.getElementById('section')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  const finish = () => {
    setUnderstood(new Set([...understood, section.id]));
    if (!isLast) go(index + 1);
  };
  const showSource = (lines: string[]) => {
    setActive(lines);
    setSlidesOpen(true);
    requestAnimationFrame(() => document.getElementById(`line-${lines[0]}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  };
  const showPoint = (line: string) => {
    setActive([line]);
    const point = section.points.find((p) => p.lines.includes(line));
    if (point) document.getElementById(point.id)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  return (
    <div className="grid gap-x-14 gap-y-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <header id="section" className="scroll-mt-16">
        <ol aria-label="أجزاء المحاضرة" className="mb-6 flex gap-2">
          {lecture.sections.map((s, i) => (
            <li key={s.id} className="flex-1">
              <button onClick={() => go(i)} aria-current={i === index ? 'step' : undefined} aria-label={`جزء ${i + 1}: ${s.title}${understood.has(s.id) ? '، فهمته' : ''}`} className="flex min-h-11 w-full items-center">
                <span className={cx('h-2.5 w-full', understood.has(s.id) ? 'bg-marker-strong' : 'bg-line', i === index && 'outline-2 outline-offset-3 outline-ink')} />
              </button>
            </li>
          ))}
        </ol>
        <p className="text-muted">جزء {index + 1} من {lecture.sections.length}</p>
        <h2 className="text-2xl sm:text-3xl">{section.title}</h2>
        <p className="mt-1 font-semibold text-good">اتشرح {total} من {total} سطور</p>
      </header>
      <aside aria-label="السلايد الأصلي" className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <Button look="quiet" aria-expanded={slidesOpen} onClick={() => setSlidesOpen(!slidesOpen)} className="w-full lg:hidden">{slidesOpen ? 'اخفي السلايد' : 'وريني السلايد الأصلي'}</Button>
        <div className={cx('mt-4 flex-col gap-5 lg:sticky lg:top-20 lg:mt-0 lg:flex', slidesOpen ? 'flex' : 'hidden')}>
          {slides.map((s) => (
            <section key={s.number} dir="ltr" className="rounded-[4px] border border-line bg-panel p-4 sm:p-5">
              <p className="text-sm text-muted">Slide {s.number}</p>
              <h3 className="mb-3 text-lg">{s.title}</h3>
              <ul className="flex flex-col gap-1.5">
                {s.lines.map((l) => (
                  <li key={l.id}>
                    <button id={`line-${l.id}`} onClick={() => showPoint(l.id)} className={cx('w-full rounded-[3px] bg-marker px-2.5 py-1.5 text-start text-sm', active.includes(l.id) && 'outline-2 outline-ink')}>{l.text}</button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="hidden text-sm text-muted lg:block">دوس على أي سطر يوديك لشرحه.</p>
        </div>
      </aside>
      <div>
        <div className="flex max-w-[68ch] flex-col">
          {section.points.map((p) => (
            <PointView key={p.id} point={p} active={p.lines.some((l) => active.includes(l))} onSource={() => showSource(p.lines)} />
          ))}
        </div>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button onClick={finish}><Check aria-hidden />{isLast ? 'فهمته' : 'فهمته، اللي بعده'}</Button>
          {index > 0 && <Button look="quiet" onClick={() => go(index - 1)}><ChevronRight aria-hidden />السابق</Button>}
          {!isLast && <Button look="quiet" onClick={() => go(index + 1)}>التالي<ChevronLeft aria-hidden /></Button>}
        </div>
      </div>
    </div>
  );
}

function PointView({ point, active, onSource }: { point: Point; active: boolean; onSource: () => void }) {
  return (
    <article id={point.id} className="border-b border-line py-6 first:pt-0">
      <h3 className={cx('text-xl', active && 'bg-marker')}>{point.title}</h3>
      <div className="mt-2 mb-3 flex flex-wrap items-center gap-2">
        <Tag look={point.kind === 'memorise' ? 'marker' : 'plain'}>{point.kind === 'memorise' ? 'للحفظ' : 'للفهم'}</Tag>
        <button onClick={onSource} className="min-h-8 px-1 text-sm text-link underline underline-offset-4">من سلايد {slideOfLine(point.lines[0] ?? '')}</button>
      </div>
      <div className="flex flex-col gap-3">{point.body.map((b) => <Rich key={b}>{b}</Rich>)}</div>
      {point.extra && (
        <div className="mt-4 rounded-control border border-dashed border-muted px-4 py-3">
          <p className="text-sm font-semibold text-muted">{ORIGIN[point.extra.origin]}</p>
          <Rich>{point.extra.text}</Rich>
        </div>
      )}
    </article>
  );
}
