import { Lecture, MAX_FILE_BYTES, MAX_PHOTOS, PHOTO_TYPES, Subject, UPLOAD_TYPES } from '@fahim/contracts';
import { Button, cx, Field, Notice, ProgressBar } from '@fahim/ui';
import { FileUp } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { ApiError, uploadLecture, useApi } from '../../api/client.ts';
import { useTitle } from '../../app/useTitle.ts';
import { countOf, problemOf } from '../reader/words.ts';

const Subjects = z.array(Subject);
const typeOf = (file: File) => file.name.match(/\.[^.]+$/)?.[0].toLowerCase() ?? '';
const isPhoto = (file: File) => PHOTO_TYPES.includes(typeOf(file));

/** The same rules as the server, checked first so a mistake shows before anything is sent. */
function mistakeIn(files: File[]): string {
  const wrong = files.find((f) => !UPLOAD_TYPES.includes(typeOf(f)));
  if (wrong && /^\.(ppt|doc)$/.test(typeOf(wrong))) return `«${wrong.name}» صيغة قديمة. افتحه واحفظه PDF، وارفعه.`;
  if (wrong) return `«${wrong.name}» نوعه مش مدعوم. ارفع PDF أو PowerPoint أو Word أو صور.`;
  if (files.length > 1 && !files.every(isPhoto)) return 'ارفع ملف واحد في كل مرة، أو كذا صورة مع بعض.';
  if (files.length > MAX_PHOTOS) return `أقصى عدد ${MAX_PHOTOS} صورة في المحاضرة.`;
  const large = files.find((f) => f.size > MAX_FILE_BYTES);
  return large ? `«${large.name}» أكبر من ${MAX_FILE_BYTES / 1024 / 1024} ميجا.` : '';
}

export function UploadPage() {
  useTitle('محاضرة جديدة');
  const navigate = useNavigate();
  const { loaded: subjects } = useApi('/subjects', Subjects);
  const [subject, setSubject] = useState('');
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const [sending, setSending] = useState<{ name: string; part: number } | null>(null);
  const [lectureId, setLectureId] = useState('');
  const cancel = useRef<AbortController>(null);

  const choose = async (files: File[]) => {
    const [first] = files;
    if (!first) return;
    const mistake = mistakeIn(files);
    setError(mistake);
    if (mistake) return;
    // Phones name photos by number, so sorting puts them back in the order they were taken.
    const ordered = files.length > 1 ? files.toSorted((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })) : files;
    const name = files.length > 1 ? countOf(files.length, 'photo') : first.name;
    cancel.current = new AbortController();
    setSending({ name, part: 0 });
    try {
      const { lecture, existing } = await uploadLecture(ordered, subject.trim(), (part) => setSending({ name, part }), cancel.current.signal);
      if (existing) void navigate(`/lectures/${lecture.id}`, { state: { existing: true } });
      else setLectureId(lecture.id);
    } catch (failure) {
      if (failure instanceof ApiError) setError(failure.message);
      else if (!(failure instanceof DOMException)) setError('حصلت مشكلة عندنا. جرّب تاني.');
    } finally {
      setSending(null);
    }
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void choose([...e.dataTransfer.files]);
  };

  if (lectureId) return <ReadingProgress id={lectureId} onAgain={() => setLectureId('')} />;
  if (sending)
    return (
      <Page title="بنرفع الملف">
        <p className="mt-2 mb-7 text-muted"><bdi>{sending.name}</bdi></p>
        <ProgressBar value={sending.part} label="تقدم الرفع" />
        <Button look="quiet" className="mt-8" onClick={() => cancel.current?.abort()}>إلغاء</Button>
      </Page>
    );
  return (
    <Page title="محاضرة جديدة">
      <p className="mt-2 text-muted">الملف بيتحفظ على جهازك إنت بس.</p>
      <Field label="المادة" hint="اختياري. اكتب مادة جديدة أو اختار من اللي عندك." className="mt-7">
        <input value={subject} onChange={(e) => setSubject(e.target.value)} list="subjects" maxLength={80} dir="auto" autoComplete="off" />
      </Field>
      <datalist id="subjects">{subjects.state === 'ready' && subjects.data.map((s) => <option key={s.id} value={s.name} />)}</datalist>
      <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} className={cx('mt-6 flex flex-col items-center gap-2 rounded-panel border-2 border-dashed px-5 py-14 text-center focus-within:outline-3 focus-within:outline-marker-strong hover:bg-panel', over ? 'border-link bg-panel' : 'border-line')}>
        <FileUp aria-hidden className="size-10 text-link" />
        <strong className="text-lg">اختار ملف أو اسحبه هنا</strong>
        <span className="text-muted">PDF أو PowerPoint أو Word أو صور</span>
        <input type="file" multiple accept={UPLOAD_TYPES.join()} onChange={(e) => { void choose([...(e.target.files ?? [])]); e.target.value = ''; }} className="sr-only" />
      </label>
      {error && <p role="alert" className="mt-4 font-semibold text-bad">{error}</p>}
    </Page>
  );
}

const Page = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="mx-auto max-w-2xl px-4 py-9 sm:px-8">
    <h1 className="text-3xl sm:text-4xl">{title}</h1>
    {children}
  </div>
);

function ReadingProgress({ id, onAgain }: { id: string; onAgain: () => void }) {
  const { loaded, reload } = useApi(`/lectures/${id}/status`, Lecture, (l) => l.status === 'reading');
  if (loaded.state === 'loading') return <Page title="بنقرا المحاضرة"><p className="mt-2 text-muted">بيفتح الملف…</p></Page>;
  if (loaded.state === 'error') return <Notice tone="error" title="مقدرناش نتابع القراية" action={<Button onClick={reload}>جرّب تاني</Button>}>{loaded.error.message}</Notice>;
  const lecture = loaded.data;
  if (lecture.status === 'failed') {
    const { why, fix } = problemOf(lecture);
    return <Notice tone="error" title={why} action={<Button onClick={onAgain}>ارفع ملف تاني</Button>}>{fix}</Notice>;
  }
  const done = lecture.status === 'ready';
  return (
    <Page title={done ? 'المحاضرة جاهزة' : 'بنقرا المحاضرة'}>
      <p className="mt-2 mb-7 text-muted"><bdi>{lecture.title}</bdi></p>
      <ProgressBar value={lecture.unitCount ? lecture.unitsDone / lecture.unitCount : 0} label="تقدم القراية" />
      <p aria-live="polite" className="mt-3">{done ? `خلصت: ${countOf(lecture.unitCount)}` : lecture.unitCount ? `${lecture.unitsDone} من ${countOf(lecture.unitCount)}` : 'بيفتح الملف…'}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        {done && <Button asChild><Link to={`/lectures/${id}`}>افتح المحاضرة</Link></Button>}
        {done && <Button look="quiet" onClick={onAgain}>ارفع واحدة تانية</Button>}
      </div>
      {!done && <p className="text-muted">تقدر تسيب الصفحة، والقراية هتكمّل.</p>}
    </Page>
  );
}
