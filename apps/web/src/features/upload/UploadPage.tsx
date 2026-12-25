import { Button, cx } from '@fahim/ui';
import { Check, FileUp } from 'lucide-react';
import { useEffect, useState, type DragEvent } from 'react';
import { Link } from 'react-router';
import { useTitle } from '../../app/useTitle.ts';
import { sampleLecture } from '../../samples/lecture.ts';

const STEPS = ['بيقرا السلايدات والرسومات', 'بيفهم المفاهيم وعلاقاتها', 'بيشرح نقطة بنقطة', 'المراجع بيدوّر على الغلط'];
const ACCEPT = ['pdf', 'pptx', 'docx', 'jpg', 'jpeg', 'png'];

/** Prototype: the chosen file is only named on screen. Nothing is read or sent until phase 4. */
export function UploadPage() {
  useTitle('محاضرة جديدة');
  const [file, setFile] = useState('');
  const [error, setError] = useState('');
  const [step, setStep] = useState(0);
  const [over, setOver] = useState(false);
  const done = step >= STEPS.length;

  useEffect(() => {
    if (!file || done) return;
    const timer = setTimeout(() => setStep(step + 1), 1400);
    return () => clearTimeout(timer);
  }, [file, step, done]);

  const choose = (picked?: File) => {
    if (!picked) return;
    const good = ACCEPT.includes(picked.name.split('.').pop()?.toLowerCase() ?? '');
    setError(good ? '' : `«${picked.name}» نوعه مش مدعوم. ارفع PDF أو PowerPoint أو Word أو صورة.`);
    setFile(good ? picked.name : '');
    setStep(0);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    choose(e.dataTransfer.files[0]);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-9 sm:px-8">
      <h1 className="text-3xl sm:text-4xl">{file ? (done ? 'المحاضرة جاهزة' : 'بنفهم المحاضرة') : 'محاضرة جديدة'}</h1>
      {!file ? (
        <>
          <p className="mt-2 text-muted">ارفع الملف، والباقي بيمشي لوحده.</p>
          <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} className={cx('mt-7 flex flex-col items-center gap-2 rounded-panel border-2 border-dashed px-5 py-16 text-center focus-within:outline-3 focus-within:outline-marker-strong hover:bg-panel', over ? 'border-link bg-panel' : 'border-line')}>
            <FileUp aria-hidden className="size-10 text-link" />
            <strong className="text-lg">اختار ملف أو اسحبه هنا</strong>
            <span className="text-muted">PDF، PowerPoint، Word، أو صورة</span>
            <input type="file" accept={ACCEPT.map((e) => `.${e}`).join()} onChange={(e) => choose(e.target.files?.[0])} className="sr-only" />
          </label>
          {error && <p role="alert" className="mt-4 font-semibold text-bad">{error}</p>}
        </>
      ) : (
        <>
          <p className="mt-2 text-muted"><bdi>{file}</bdi></p>
          <ol className="mt-7" aria-live="polite">
            {STEPS.map((s, i) => (
              <li key={s} aria-current={i === step ? 'step' : undefined} className={cx('flex items-center gap-4 border-b border-line py-4 text-lg', i > step && 'text-muted')}>
                <span aria-hidden className={cx('grid size-8 place-items-center rounded-full', i < step ? 'bg-marker-strong text-marker-ink' : 'border-2 border-line', i === step && 'animate-pulse border-link')}>{i < step && <Check className="size-5" />}</span>
                {s}
                {i < step && <span className="sr-only">خلصت</span>}
              </li>
            ))}
          </ol>
          <div className="mt-8 flex flex-wrap gap-3">
            {done && <Button asChild><Link to={`/lectures/${sampleLecture.id}`}>افتح المحاضرة التجريبية</Link></Button>}
            <Button look="quiet" onClick={() => setFile('')}>{done ? 'ارفع واحدة تانية' : 'إلغاء'}</Button>
          </div>
          {!done && <p className="mt-5 text-muted">تقدر تقفل الصفحة، والشغل هيكمّل.</p>}
        </>
      )}
    </div>
  );
}
