import { LectureDetails, type LectureUnit } from '@fahim/contracts';
import { Button, cx, IconButton, LoadingLines, Notice, ProgressBar, Tag } from '@fahim/ui';
import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { z } from 'zod';
import { pictureUrl, send, useApi } from '../../api/client.ts';
import { PAGE } from '../../app/Shell.tsx';
import { useTitle } from '../../app/useTitle.ts';
import { EditLecture } from './EditLecture.tsx';
import { countOf, problemOf, unitName } from './words.ts';

/** A real lecture: each page as the doctor drew it, beside every line that was read from it. */
export function ReaderPage() {
  const { id = '' } = useParams();
  const { loaded, reload } = useApi(`/lectures/${id}`, LectureDetails, (l) => l.status === 'reading');
  useTitle(loaded.state === 'ready' ? loaded.data.title : 'محاضرة');
  const home = <Button asChild look="quiet"><Link to="/">الرئيسية</Link></Button>;

  if (loaded.state === 'loading') return <div className={`${PAGE} py-10`}><LoadingLines lines={8} /></div>;
  if (loaded.state === 'error') {
    const missing = loaded.error.status === 404 || loaded.error.status === 400;
    return <Notice tone={missing ? 'plain' : 'error'} title={missing ? 'المحاضرة دي مش موجودة' : 'المحاضرة مفتحتش'} action={<>{!missing && <Button onClick={reload}>جرّب تاني</Button>}{home}</>}>{missing ? 'ممكن تكون اتمسحت.' : loaded.error.message}</Notice>;
  }
  const lecture = loaded.data;
  if (lecture.status === 'failed') {
    const { why, fix } = problemOf(lecture);
    const again = () => send('POST', `/lectures/${id}/reading`, z.unknown()).finally(reload);
    return <><Notice tone="error" title={why} action={<><Button onClick={() => void again()}>جرّب تاني</Button><Button asChild look="quiet"><Link to="/upload">ارفع ملف تاني</Link></Button></>}>{fix}</Notice><EditLecture lecture={lecture} onSaved={reload} onlyDelete /></>;
  }
  if (lecture.status === 'reading')
    return (
      <div className="mx-auto max-w-lg px-4 py-14">
        <h1 className="text-2xl"><bdi>{lecture.title}</bdi></h1>
        <p className="mt-2 mb-6 text-muted">بنقراها دلوقتي{lecture.unitCount > 0 && `: ${lecture.unitsDone} من ${countOf(lecture.unitCount)}`}</p>
        <ProgressBar value={lecture.unitCount ? lecture.unitsDone / lecture.unitCount : 0} label="تقدم القراية" />
      </div>
    );
  return <Reader key={lecture.id} lecture={lecture} onSaved={reload} />;
}

function Reader({ lecture, onSaved }: { lecture: LectureDetails; onSaved: () => void }) {
  const total = lecture.units.length;
  const [number, setNumber] = useState(Math.min(Math.max(lecture.lastUnit, 1), total));
  const [editing, setEditing] = useState(false);
  const existing = (useLocation().state as { existing?: boolean } | null)?.existing;
  const unit = lecture.units[number - 1];
  const strip = useRef<HTMLOListElement>(null);
  const go = useCallback((to: number) => setNumber(Math.min(Math.max(to, 1), total)), [total]);

  useEffect(() => {
    // Remembered on the server, so the web and desktop apps open at the same page.
    const timer = setTimeout(() => void send('PATCH', `/lectures/${lecture.id}`, z.unknown(), { lastUnit: number }).catch(() => {}), 600);
    const current = strip.current?.querySelector<HTMLElement>('[aria-current]');
    if (current && strip.current) strip.current.scrollTo({ left: current.offsetLeft - strip.current.clientWidth / 2 + current.clientWidth / 2 });
    return () => clearTimeout(timer);
  }, [lecture.id, number]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || document.querySelector('[role=dialog]')) return;
      if (e.key === 'ArrowLeft' || e.key === 'PageDown') go(number + 1);
      else if (e.key === 'ArrowRight' || e.key === 'PageUp') go(number - 1);
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [go, number]);

  if (!unit) return null;
  const name = unitName(unit.kind);
  const garbled = lecture.units.filter((u) => u.quality === 'garbled');
  return (
    <div className={`${PAGE} pt-7 pb-10`}>
      {existing && <p role="status" className="mb-5 rounded-control bg-panel px-4 py-3">الملف ده مرفوع قبل كده، فدي نفس المحاضرة.</p>}
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl"><bdi>{lecture.title}</bdi></h1>
          <p className="mt-1 text-muted">المحاضرة زي ما اتقرت. الشرح لسه مجاش.</p>
        </div>
        <IconButton label="تعديل المحاضرة" onClick={() => setEditing(true)}><Pencil /></IconButton>
      </header>
      {garbled.length > 0 && (
        <p className="mt-4 text-bad">
          الكلام اتقرا غلط في {countOf(garbled.length, unit.kind)}:{' '}
          {garbled.slice(0, 12).map((u) => <button key={u.number} onClick={() => go(u.number)} className="min-h-8 px-2 font-semibold underline">{u.number}</button>)}
        </p>
      )}

      <nav aria-label="التنقل بين الصفحات" className="sticky top-0 z-10 mt-4 flex items-center gap-2 border-b border-line bg-page py-2">
        <IconButton label="السابقة" disabled={number === 1} onClick={() => go(number - 1)}><ChevronRight /></IconButton>
        <label className="flex items-center gap-2">
          {name}
          <input key={number} type="number" min={1} max={total} defaultValue={number} onBlur={(e) => go(Number(e.target.value) || number)} onKeyDown={(e) => e.key === 'Enter' && go(Number(e.currentTarget.value) || number)} className="h-11 w-18 rounded-control border border-line bg-page text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
          <span className="text-muted">من {total}</span>
        </label>
        <IconButton label="التالية" disabled={number === total} onClick={() => go(number + 1)}><ChevronLeft /></IconButton>
      </nav>

      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-12">
        <div className="lg:sticky lg:top-20">
          {unit.picture ? (
            <img key={unit.number} src={pictureUrl(lecture.id, unit.number)} width={unit.picture.width} height={unit.picture.height} alt={`${name} ${unit.number} من الملف الأصلي`} className="mx-auto h-auto max-h-[72dvh] w-auto max-w-full rounded-[4px] border border-line bg-white" />
          ) : (
            <NoPicture kind={unit.kind} />
          )}
        </div>
        <Lines unit={unit} />
      </div>

      {lecture.coverUnit !== null && total > 1 && (
        <ol ref={strip} aria-label="كل الصفحات" className="relative mt-8 flex gap-3 overflow-x-auto border-t border-line px-1 pt-4 pb-3">
          {lecture.units.map((u) => (
            <li key={u.number} className="shrink-0">
              <button onClick={() => go(u.number)} aria-label={`${unitName(u.kind)} ${u.number}`} aria-current={u.number === number ? 'page' : undefined} className="block text-center text-sm text-muted aria-[current]:font-semibold aria-[current]:text-ink">
                <span className={cx('grid h-20 min-w-15 place-items-center overflow-hidden rounded-[4px] border bg-white', u.number === number ? 'border-link outline-2 outline-link' : 'border-line')}>
                  {u.picture && <img loading="lazy" src={pictureUrl(lecture.id, u.number, 'small')} width={u.picture.width} height={u.picture.height} alt="" className="h-20 w-auto" />}
                </span>
                {u.number}
              </button>
            </li>
          ))}
        </ol>
      )}
      <EditLecture lecture={lecture} open={editing} onClose={() => setEditing(false)} onSaved={onSaved} />
    </div>
  );
}

function NoPicture({ kind }: { kind: LectureUnit['kind'] }) {
  return (
    <div className="rounded-panel bg-panel px-5 py-10 text-center text-muted">
      {kind === 'photo' ? 'الصورة دي مفتحتش. ارفعها JPG أو PNG.' : 'مفيش صورة هنا، بس الكلام اتقرا. لو عايز تشوف الشكل الأصلي، احفظ الملف PDF وارفعه.'}
    </div>
  );
}

function Lines({ unit }: { unit: LectureUnit }) {
  const groups = [
    { title: 'السطور', lines: unit.lines.map((l, i) => ({ ...l, id: `${unit.number}.${i + 1}` })).filter((l) => l.origin === 'page') },
    { title: 'ملاحظات الدكتور', lines: unit.lines.map((l, i) => ({ ...l, id: `${unit.number}.${i + 1}` })).filter((l) => l.origin === 'notes') },
  ];
  return (
    <section aria-label="الكلام اللي اتقرا" aria-live="polite">
      {unit.quality === 'garbled' && <p className="mb-4 text-bad">الحروف هنا طلعت غلط من الملف نفسه. اعتمد على الصورة.</p>}
      {unit.quality === 'picture' && <p className="mb-4 rounded-control bg-panel px-4 py-3">{unit.lines.length ? 'أغلب اللي هنا رسمة، والكلام اللي جواها لسه متقراش.' : 'اللي هنا صورة، والكلام اللي جواها لسه متقراش.'}</p>}
      {groups.map(({ title, lines }) =>
        lines.length ? (
          <div key={title} className="mb-6">
            <h2 className="mb-2 flex items-center gap-3 text-lg">{title}{title === 'السطور' && <Tag>{lines.length}</Tag>}</h2>
            <ol>
              {lines.map((l) => (
                <li key={l.id} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-2 border-b border-line py-2.5">
                  <span className="text-sm text-muted tabular-nums">{l.id}</span>
                  <p dir="auto" className="break-words">{l.text}</p>
                </li>
              ))}
            </ol>
          </div>
        ) : null,
      )}
    </section>
  );
}
