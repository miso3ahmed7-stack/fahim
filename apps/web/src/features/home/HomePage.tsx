import { Subject, type Lecture } from '@fahim/contracts';
import { Button, Dialog, Field, IconButton, LectureSheet, LoadingLines, Notice, ProgressBar } from '@fahim/ui';
import { CalendarDays, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { ApiError, Lectures, pictureUrl, send, useApi } from '../../api/client.ts';
import { PAGE } from '../../app/Shell.tsx';
import { useTitle } from '../../app/useTitle.ts';
import { sampleLecture } from '../../samples/lecture.ts';
import { countOf, daysUntil, problemOf } from '../reader/words.ts';

const Subjects = z.array(Subject);
const SHEET = [88, 64, 92, 70, 84, 56, 90, 48].map((width, i) => ({ width, done: i < 4 }));

export function HomePage() {
  useTitle('الرئيسية');
  const lectures = useApi('/lectures', Lectures, (all) => all.some((l) => l.status === 'reading'));
  const subjects = useApi('/subjects', Subjects);
  const [editing, setEditing] = useState<Subject | null>(null);

  if (lectures.loaded.state === 'loading' || subjects.loaded.state === 'loading') return <div className={`${PAGE} py-10`}><LoadingLines lines={6} /></div>;
  if (lectures.loaded.state === 'error' || subjects.loaded.state === 'error')
    return <Notice tone="error" title="المحاضرات مفتحتش" action={<Button onClick={() => { lectures.reload(); subjects.reload(); }}>جرّب تاني</Button>}>السيرفر مش بيرد. لو اتكررت، اقفل فاهم وافتحه تاني.</Notice>;

  const all = lectures.loaded.data;
  const last = all.find((l) => l.status === 'ready');
  // The nearest exam comes first, then subjects without a date.
  const groups = subjects.loaded.data
    .map((subject) => ({ subject, lectures: all.filter((l) => l.subjectId === subject.id), days: subject.examOn ? daysUntil(subject.examOn) : null }))
    .filter((g) => g.lectures.length)
    .sort((a, b) => rank(a.days) - rank(b.days));
  const loose = all.filter((l) => !l.subjectId);
  return (
    <>
      {last ? <Continue lecture={last} /> : <Welcome />}
      <div className={`${PAGE} flex flex-col gap-10 py-10`}>
        {groups.map(({ subject, lectures: list, days }) => (
          <section key={subject.id}>
            <header className="flex items-center gap-4 border-b-2 border-line pb-2">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-4">
                <h2 className="text-2xl"><bdi>{subject.name}</bdi></h2>
                {days !== null && <p className="text-muted">{examText(days)}</p>}
              </div>
              <IconButton label={`اسم وميعاد امتحان ${subject.name}`} className="ms-auto" onClick={() => setEditing(subject)}><CalendarDays /></IconButton>
            </header>
            <LectureList lectures={list} />
          </section>
        ))}
        {loose.length > 0 && (
          <section>
            <h2 className="border-b-2 border-line pb-2 text-2xl">{groups.length ? 'من غير مادة' : 'المحاضرات'}</h2>
            <LectureList lectures={loose} />
          </section>
        )}
        <p className="text-muted">عايز تشوف شكل الشرح والحوار اللي جايين؟ <Link to={`/lectures/${sampleLecture.id}`} className="text-link underline">افتح النموذج التجريبي</Link></p>
      </div>
      {editing && <EditSubject subject={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); subjects.reload(); }} />}
    </>
  );
}

const rank = (days: number | null) => (days === null ? 1e6 : days < 0 ? 1e5 - days : days);
const examText = (days: number) => (days < 0 ? 'الامتحان عدّى' : days === 0 ? 'الامتحان النهارده' : days === 1 ? 'الامتحان بكرة' : days === 2 ? 'باقي يومين على الامتحان' : `باقي ${days} ${days <= 10 ? 'أيام' : 'يوم'} على الامتحان`);

function Continue({ lecture }: { lecture: Lecture }) {
  return (
    <section className="bg-brand text-white">
      <div className={`${PAGE} flex items-center gap-8 py-10 sm:py-14 lg:gap-16`}>
        <div className="min-w-0 flex-1">
          <p className="text-white/80">كمّل من حيث وقفت</p>
          <h1 className="mt-1 text-3xl break-words sm:text-4xl"><bdi>{lecture.title}</bdi></h1>
          <p className="mt-3">وقفت عند {lecture.lastUnit} من {lecture.unitCount}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild look="accent"><Link to={`/lectures/${lecture.id}`}>افتح المحاضرة</Link></Button>
            <Button asChild look="onBrand"><Link to="/upload"><Plus aria-hidden />محاضرة جديدة</Link></Button>
          </div>
        </div>
        {lecture.coverUnit !== null && <img src={pictureUrl(lecture.id, lecture.coverUnit)} alt="" className="hidden max-h-64 w-auto max-w-[42%] rounded-[4px] bg-white shadow-[12px_12px_0_#06383a] sm:block" />}
      </div>
    </section>
  );
}
function Welcome() {
  return (
    <section className="bg-brand text-white">
      <div className={`${PAGE} flex items-center gap-8 py-10 sm:py-14 lg:gap-16`}>
        <div className="flex-1">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl">ارفع أول محاضرة</h1>
          <p className="mt-3 max-w-[46ch] text-white/85">PDF أو PowerPoint أو Word أو صور. هتشوف كل صفحة وجنبها كل سطر اتقرا منها.</p>
          <Button asChild look="accent" className="mt-7"><Link to="/upload"><Plus aria-hidden />محاضرة جديدة</Link></Button>
        </div>
        <LectureSheet lines={SHEET} className="hidden w-44 shrink-0 shadow-[12px_12px_0_#06383a] sm:block lg:w-56" />
      </div>
    </section>
  );
}

function LectureList({ lectures }: { lectures: Lecture[] }) {
  return (
    <ul>
      {lectures.map((l) => (
        <li key={l.id} className="border-b border-line">
          <Link to={`/lectures/${l.id}`} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-5 py-4 hover:bg-panel">
            <span className="grid h-16 place-items-center overflow-hidden rounded-[4px] border border-line bg-white">
              {l.coverUnit !== null && <img loading="lazy" src={pictureUrl(l.id, l.coverUnit, 'small')} alt="" className="max-h-16 w-auto" />}
            </span>
            <span>
              <span className="block font-semibold break-words"><bdi>{l.title}</bdi></span>
              {l.status === 'failed' && <span className="text-sm text-bad">{problemOf(l).why}</span>}
              {l.status === 'ready' && <span className="text-sm text-muted">{countOf(l.unitCount)}</span>}
              {l.status === 'reading' && <span className="mt-1 block max-w-60"><ProgressBar value={l.unitCount ? l.unitsDone / l.unitCount : 0} label={`قراية ${l.title}`} /></span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function EditSubject({ subject, onClose, onSaved }: { subject: Subject; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(subject.name);
  const [examOn, setExamOn] = useState(subject.examOn ?? '');
  const [error, setError] = useState('');
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await send('PATCH', `/subjects/${subject.id}`, Subject, { name, examOn: examOn || null });
      onSaved();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'حصلت مشكلة عندنا. جرّب تاني.');
    }
  };
  return (
    <Dialog open onClose={onClose} title="تعديل المادة">
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-5">
        <Field label="الاسم"><input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} dir="auto" /></Field>
        <Field label="ميعاد الامتحان"><input type="date" value={examOn} onChange={(e) => setExamOn(e.target.value)} /></Field>
        {error && <p role="alert" className="font-semibold text-bad">{error}</p>}
        <Button type="submit" disabled={!name.trim()} className="self-start">احفظ</Button>
      </form>
    </Dialog>
  );
}
