import { Button, LectureSheet, ProgressBar } from '@fahim/ui';
import { Headphones } from 'lucide-react';
import { Link } from 'react-router';
import { PAGE } from '../../app/Shell.tsx';
import { useTitle } from '../../app/useTitle.ts';
import { sampleLecture as lecture, sampleSubjects } from '../../samples/lecture.ts';

const SHEET = [88, 64, 92, 70, 84, 56, 90, 48].map((width, i) => ({ width, done: i < 4 }));

export function HomePage() {
  useTitle('الرئيسية');
  return (
    <>
      <section className="bg-brand text-white">
        <div className={`${PAGE} flex items-center gap-8 py-10 sm:py-14 lg:gap-16`}>
          <div className="flex-1">
            <p className="text-white/80">كمّل من حيث وقفت</p>
            <h1 dir="ltr" className="mt-1 text-end text-3xl sm:text-4xl lg:text-5xl">{lecture.title}</h1>
            <p className="mt-3">فهمت جزء من 3. اللي جاي: {lecture.sections[1]?.title}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild look="accent"><Link to={`/lectures/${lecture.id}`}>كمّل المذاكرة</Link></Button>
              <Button asChild look="onBrand"><Link to={`/lectures/${lecture.id}/listen`}><Headphones aria-hidden />اسمع الحوار</Link></Button>
            </div>
          </div>
          <LectureSheet lines={SHEET} className="hidden w-44 shrink-0 shadow-[12px_12px_0_#06383a] sm:block lg:w-56" />
        </div>
      </section>
      <section className={`${PAGE} py-10`}>
        <h2 className="text-2xl">المواد</h2>
        <ul className="mt-3">
          {sampleSubjects.map((s) => (
            <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-8 gap-y-3 border-b border-line py-5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_auto]">
              <h3 className="text-lg"><bdi>{s.name}</bdi></h3>
              <div className="order-last col-span-2 sm:order-none sm:col-span-1">
                <ProgressBar value={s.understood / s.lectures} label={`التقدم في ${s.name}`} />
                <p className="mt-1.5 text-sm text-muted">{s.understood ? `فهمت ${s.understood} من ${s.lectures} محاضرة` : `${s.lectures} محاضرات، ولسه مبدأتش`}</p>
              </div>
              <p className="text-end text-sm text-muted"><b className="block font-display text-2xl leading-tight font-semibold text-ink">{s.daysToExam}</b>يوم للامتحان</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
