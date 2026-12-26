import type { LectureDetails, Point, Study } from '@fahim/contracts';
import { Button, cx, IconButton, LoadingLines, Tag } from '@fahim/ui';
import { Check, ChevronLeft, ChevronRight, Headphones, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { ApiError, pictureUrl, send } from '../../api/client.ts';
import { Rich } from '../../app/Text.tsx';
import { nextSection, slideOf } from './logic.ts';

const EXTRA = { inferred: 'استنتاج', outside: 'من بره المحاضرة' };

/** The explanation beside the doctor's own slide. Choosing a line or a point shows where the other one is. */
export function ExplainTab({ lecture, study, onChange }: { lecture: LectureDetails; study: Study; onChange: () => void }) {
  const [index, setIndex] = useState(() => nextSection(study.sections));
  const [active, setActive] = useState<string[]>([]);
  const [slide, setSlide] = useState<number | null>(null);
  const section = study.sections[index];
  if (!section) return null;
  const isLast = index === study.sections.length - 1;
  const total = section.slides.reduce((n, s) => n + (lecture.units[s - 1]?.lines.length ?? 0), 0);
  const go = (to: number) => {
    setIndex(to);
    setActive([]);
    setSlide(null);
    document.getElementById('section')?.scrollIntoView({ block: 'start' });
  };
  const finish = async () => {
    await send('PATCH', `/sections/${section.id}`, z.unknown(), { understood: !section.understood }).catch(() => {});
    onChange();
    if (!section.understood && !isLast) go(index + 1);
  };
  const showPoint = (line: string) => {
    setActive([line]);
    const point = section.points.find((p) => p.lines.includes(line));
    if (point) document.getElementById(point.id)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  return (
    <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.62fr)]">
      <header id="section" className="scroll-mt-16">
        <ol aria-label="أجزاء المحاضرة" className="mb-6 flex gap-1.5">
          {study.sections.map((s, i) => (
            <li key={s.id} className="min-w-2 flex-1">
              <button onClick={() => go(i)} aria-current={i === index ? 'step' : undefined} aria-label={`جزء ${i + 1}: ${s.title}${s.understood ? '، فهمته' : ''}`} title={s.title} className="flex min-h-11 w-full items-center">
                <span className={cx('h-2.5 w-full', s.understood ? 'bg-marker-strong' : 'bg-line', i === index && 'outline-2 outline-offset-3 outline-ink', !s.explained && 'animate-pulse')} />
              </button>
            </li>
          ))}
        </ol>
        <p className="text-muted">جزء {index + 1} من {study.sections.length}</p>
        <h2 className="text-2xl sm:text-3xl"><bdi>{section.title}</bdi></h2>
        <p className="mt-1">{section.goal}</p>
        {section.explained && total > 0 && <p className={cx('mt-1 font-semibold', section.missed.length ? 'text-bad' : 'text-good')}>اتشرح {total - section.missed.length} من {total} سطر{section.missed.length > 0 && `. اللي فات: ${section.missed.join('، ')}`}</p>}
      </header>
      <aside aria-label="السلايد الأصلي" className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <SlidePane key={section.id} lecture={lecture} slides={section.slides} current={slide ?? section.slides[0] ?? 1} onSlide={setSlide} active={active} onLine={showPoint} />
      </aside>
      <div>
        {section.explained ? (
          <div className="flex max-w-[68ch] flex-col">
            {section.points.map((p) => (
              <PointView key={p.id} point={p} active={p.lines.some((l) => active.includes(l))} onChange={onChange} onSource={() => { setActive(p.lines); setSlide(slideOf(p.lines[0] ?? '')); }} />
            ))}
          </div>
        ) : (
          <><p className="mb-4 text-muted">الجزء ده لسه بيتشرح.</p><LoadingLines lines={8} /></>
        )}
        {section.explained && <p className="mt-6 max-w-[68ch] text-sm text-muted">الشرح ده كاتبه AI، وممكن يغلط في كلمة أو تفصيلة. لو حاجة شكلها غريب، السلايد وكلام الدكتور هما المرجع.</p>}
        <div className="mt-7 flex flex-wrap gap-3">
          {section.explained && <Button onClick={() => void finish()}><Check aria-hidden />{section.understood ? 'رجّعه لسه' : isLast ? 'فهمته' : 'فهمته، اللي بعده'}</Button>}
          {index > 0 && <Button look="quiet" onClick={() => go(index - 1)}><ChevronRight aria-hidden />السابق</Button>}
          {!isLast && <Button look="quiet" onClick={() => go(index + 1)}>التالي<ChevronLeft aria-hidden /></Button>}
          <Button asChild look="quiet"><Link to={`/lectures/${lecture.id}/listen?part=${section.number}`}><Headphones aria-hidden />اسمعه حوار</Link></Button>
        </div>
      </div>
    </div>
  );
}

function SlidePane({ lecture, slides, current, onSlide, active, onLine }: { lecture: LectureDetails; slides: number[]; current: number; onSlide: (n: number) => void; active: string[]; onLine: (line: string) => void }) {
  const [open, setOpen] = useState(false); // phones only: the slide starts folded
  const unit = lecture.units[current - 1];
  const at = slides.indexOf(current);
  if (!unit) return null;
  return (
    <div className="lg:sticky lg:top-16 lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto">
      <Button look="quiet" aria-expanded={open} onClick={() => setOpen(!open)} className="w-full lg:hidden">{open ? 'اخفي السلايد' : 'وريني السلايد الأصلي'}</Button>
      <div className={cx('mt-4 lg:mt-0 lg:block', !open && 'hidden')}>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-muted">سلايد {current}</p>
          {slides.length > 1 && (
            <div className="flex">
              <IconButton label="السلايد السابق" disabled={at <= 0} onClick={() => onSlide(slides[at - 1] ?? current)}><ChevronRight /></IconButton>
              <IconButton label="السلايد التالي" disabled={at === slides.length - 1} onClick={() => onSlide(slides[at + 1] ?? current)}><ChevronLeft /></IconButton>
            </div>
          )}
        </div>
        {unit.picture && <img src={pictureUrl(lecture.id, current)} width={unit.picture.width} height={unit.picture.height} alt={`سلايد ${current}`} className="mb-3 h-auto w-full rounded-[4px] border border-line bg-white" />}
        <ul className="flex flex-col gap-1.5">
          {unit.lines.map((l, i) => {
            const id = `${current}.${i + 1}`;
            return <li key={id}><button onClick={() => onLine(id)} dir="auto" className={cx('w-full rounded-[3px] px-2.5 py-1.5 text-start text-sm', active.includes(id) ? 'bg-marker outline-2 outline-ink' : 'bg-panel hover:bg-marker')}>{l.text}</button></li>;
          })}
        </ul>
        <p className="mt-3 hidden text-sm text-muted lg:block">دوس على أي سطر يوديك لشرحه.</p>
      </div>
    </div>
  );
}

function PointView({ point, active, onSource, onChange }: { point: Point; active: boolean; onSource: () => void; onChange: () => void }) {
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | string>('idle');
  const again = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('busy');
    try {
      await send('POST', `/points/${point.id}/again`, z.unknown(), { note });
      setAsking(false);
      setNote('');
      setState('idle');
      onChange();
    } catch (failure) {
      setState(failure instanceof ApiError ? failure.message : 'حصلت مشكلة عندنا. جرّب تاني.');
    }
  };
  return (
    <article id={point.id} className="border-b border-line py-6 first:pt-0">
      <h3 className={cx('text-xl', active && 'bg-marker')}><bdi>{point.title}</bdi></h3>
      <div className="mt-2 mb-3 flex flex-wrap items-center gap-2">
        <Tag look={point.kind === 'memorise' ? 'marker' : 'plain'}>{point.kind === 'memorise' ? 'للحفظ' : 'للفهم'}</Tag>
        <button onClick={onSource} className="min-h-8 px-1 text-sm text-link underline underline-offset-4">من سلايد {slideOf(point.lines[0] ?? '')}</button>
      </div>
      <div className="flex flex-col gap-3">{point.body.map((b, i) => <Rich key={i}>{b}</Rich>)}</div>
      {point.extra && (
        <div className="mt-4 rounded-control border border-dashed border-muted px-4 py-3">
          <p className="text-sm font-semibold text-muted">{EXTRA[point.extra.origin]}</p>
          <Rich>{point.extra.text}</Rich>
        </div>
      )}
      {point.again.map((body, i) => (
        <div key={i} className="mt-4 flex flex-col gap-3 rounded-control bg-panel px-4 py-4">
          <p className="text-sm font-semibold text-muted">بطريقة تانية</p>
          {body.map((b, n) => <Rich key={n}>{b}</Rich>)}
        </div>
      ))}
      {asking ? (
        <form onSubmit={(e) => void again(e)} className="mt-4">
          <label className="font-semibold">إيه اللي واقف معاك؟ (اختياري)<textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} dir="auto" className="mt-1.5 w-full rounded-control border border-line bg-page px-4 py-2 font-normal" /></label>
          <div className="mt-2 flex gap-3"><Button type="submit" disabled={state === 'busy'}>{state === 'busy' ? 'بيشرح…' : 'اشرحها تاني'}</Button><Button look="quiet" onClick={() => setAsking(false)}>إلغاء</Button></div>
          {state !== 'idle' && state !== 'busy' && <p role="alert" className="mt-2 font-semibold text-bad">{state}</p>}
        </form>
      ) : (
        <button onClick={() => setAsking(true)} className="mt-3 inline-flex min-h-11 items-center gap-2 text-link"><RotateCcw aria-hidden className="size-4" />مش فاهمها، اشرحها بطريقة تانية</button>
      )}
    </article>
  );
}
