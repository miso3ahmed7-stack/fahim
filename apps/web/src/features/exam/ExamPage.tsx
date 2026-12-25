import { Button, cx, Dialog, Tag } from '@fahim/ui';
import { Check, X } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { PAGE } from '../../app/Shell.tsx';
import { useTitle } from '../../app/useTitle.ts';
import { sampleLecture as lecture } from '../../samples/lecture.ts';
import { score, slideOfLine } from '../../samples/logic.ts';

export function ExamPage() {
  useTitle('امتحان');
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [index, setIndex] = useState(0);
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(false);
  const questions = lecture.questions;
  const question = questions[index];
  const left = questions.length - Object.keys(answers).length;
  if (done) return <Result answers={answers} onAgain={() => { setAnswers({}); setIndex(0); setDone(false); }} />;
  if (!question) return null;
  const isLast = index === questions.length - 1;

  return (
    <div className="mx-auto flex max-w-3xl flex-col px-4 py-8 sm:px-8">
      <header className="flex items-center justify-between gap-4">
        <p className="text-muted">سؤال {index + 1} من {questions.length}</p>
        <Button look="quiet" onClick={() => setAsking(true)}>سلّم</Button>
      </header>
      <ol aria-label="الأسئلة" className="my-5 flex gap-2">
        {questions.map((q, i) => (
          <li key={q.id}><button onClick={() => setIndex(i)} aria-label={`سؤال ${i + 1}${q.id in answers ? '، جاوبته' : ''}`} aria-current={i === index ? 'step' : undefined} className={cx('size-11 rounded-control border border-line tabular-nums', q.id in answers && 'bg-marker', i === index && 'outline-2 outline-ink')}>{i + 1}</button></li>
        ))}
      </ol>
      <p><Tag>{question.skill}</Tag></p>
      <h1 id="question" dir="ltr" className="mt-3 text-start text-xl leading-relaxed font-medium sm:text-2xl">{question.text}</h1>
      <RadioGroup.Root key={question.id} dir="ltr" aria-labelledby="question" value={String(answers[question.id] ?? '')} onValueChange={(v) => setAnswers({ ...answers, [question.id]: Number(v) })} className="mt-6 flex flex-col gap-3">
        {question.options.map((o, i) => (
          <RadioGroup.Item key={o} value={String(i)} className="flex min-h-14 items-center gap-4 rounded-control border border-line px-4 py-3 text-start hover:bg-panel data-[state=checked]:border-ink data-[state=checked]:bg-marker">
            <span aria-hidden className="font-display font-semibold text-muted">{'ABCD'[i]}</span>
            {o}
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
      <div className="mt-8 flex justify-between gap-3">
        <Button look="quiet" disabled={index === 0} onClick={() => setIndex(index - 1)}>السابق</Button>
        <Button onClick={() => (isLast ? setAsking(true) : setIndex(index + 1))}>{isLast ? 'سلّم الامتحان' : 'التالي'}</Button>
      </div>
      <Dialog open={asking} onClose={() => setAsking(false)} title="تسلّم الامتحان؟" actions={<><Button onClick={() => { setAsking(false); setDone(true); window.scrollTo(0, 0); }}>سلّم</Button><Button look="quiet" onClick={() => setAsking(false)}>ارجع للحل</Button></>}>
        <p>{left ? `فاضل ${left === 1 ? 'سؤال واحد' : left === 2 ? 'سؤالين' : `${left} أسئلة`} من غير إجابة.` : 'جاوبت على كل الأسئلة.'}</p>
      </Dialog>
    </div>
  );
}

function Result({ answers, onAgain }: { answers: Record<string, number>; onAgain: () => void }) {
  const questions = lecture.questions;
  const right = score(questions, answers);
  return (
    <>
      <section className="bg-brand text-white">
        <div className={`${PAGE} flex flex-wrap items-center justify-between gap-6 py-10`}>
          <div>
            <h1 className="text-3xl sm:text-4xl">{right === questions.length ? 'كله صح' : 'فيه نقط ترجعلها'}</h1>
            <p className="mt-2 text-white/85">كل إجابة تحتها السبب، والسلايد اللي جت منه.</p>
            <Button look="accent" className="mt-5" onClick={onAgain}>عيد الامتحان</Button>
          </div>
          <p dir="ltr" className="font-display text-6xl font-bold text-marker-strong tabular-nums sm:text-8xl">{right}/{questions.length}</p>
        </div>
      </section>
      <ol className={`${PAGE} py-6`}>
        {questions.map((q) => {
          const mine = answers[q.id];
          const ok = mine === q.answer;
          return (
            <li key={q.id} className="border-b border-line py-7">
              <p className={cx('flex items-center gap-2 font-semibold', ok ? 'text-good' : 'text-bad')}>{ok ? <Check aria-hidden /> : <X aria-hidden />}{ok ? 'صح' : mine === undefined ? 'من غير إجابة' : 'غلط'}</p>
              <h2 dir="ltr" className="mt-2 text-lg">{q.text}</h2>
              {!ok && mine !== undefined && <p className="mt-2">إجابتك: <bdi>{q.options[mine]}</bdi></p>}
              <p className="mt-1">الصح: <strong>{q.options[q.answer]}</strong></p>
              <p className="mt-3 max-w-[72ch] text-muted">{q.why}</p>
              <Link to={`/lectures/${lecture.id}`} className="mt-2 inline-block py-2 text-link underline underline-offset-4">من سلايد {slideOfLine(q.line)}</Link>
            </li>
          );
        })}
      </ol>
    </>
  );
}
