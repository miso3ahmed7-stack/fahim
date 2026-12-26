import { Exam, ExamResult, type ExamAnswers } from '@fahim/contracts';
import { Button, cx, Dialog, LoadingLines, Notice, Tag } from '@fahim/ui';
import { Check, Minus, X } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError, send, useApi } from '../../api/client.ts';
import { PAGE } from '../../app/Shell.tsx';
import { useTitle } from '../../app/useTitle.ts';
import { slideOf } from '../study/logic.ts';

type Answer = ExamAnswers['answers'][number];
const EMPTY: Answer = { choice: null, written: '' };
const isDone = (a?: Answer) => Boolean(a && (a.choice !== null || a.written.trim()));

export function ExamPage() {
  const { id = '' } = useParams();
  const { loaded, reload } = useApi(`/exams/${id}`, Exam);
  useTitle('امتحان');
  if (loaded.state === 'loading') return <div className="mx-auto max-w-3xl px-4 py-10"><LoadingLines /></div>;
  if (loaded.state === 'error') return <Notice tone="error" title="الامتحان مفتحش" action={<Button onClick={reload}>جرّب تاني</Button>}>{loaded.error.message}</Notice>;
  return <Paper key={id} exam={loaded.data} />;
}

function Paper({ exam }: { exam: Exam }) {
  const [answers, setAnswers] = useState<Answer[]>(() => exam.questions.map(() => EMPTY));
  const [index, setIndex] = useState(0);
  const [asking, setAsking] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ExamResult | null>(null);
  const question = exam.questions[index];
  const answer = answers[index] ?? EMPTY;
  const left = answers.filter((a) => !isDone(a)).length;
  const isLast = index === exam.questions.length - 1;
  const set = (next: Partial<Answer>) => setAnswers(answers.map((a, i) => (i === index ? { ...a, ...next } : a)));
  const hand = async () => {
    setSending(true);
    setError('');
    try {
      setResult(await send('POST', `/exams/${exam.id}/attempts`, ExamResult, { answers }));
      setAsking(false);
      window.scrollTo(0, 0);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'حصلت مشكلة عندنا. جرّب تاني.');
    } finally {
      setSending(false);
    }
  };
  if (result) return <Result exam={exam} result={result} onAgain={() => { setAnswers(exam.questions.map(() => EMPTY)); setIndex(0); setResult(null); }} />;
  if (!question) return null;

  return (
    <div className="mx-auto flex max-w-3xl flex-col px-4 py-8 sm:px-8">
      <header className="flex items-center justify-between gap-4">
        <p className="text-muted">سؤال {index + 1} من {exam.questions.length}</p>
        <Button look="quiet" onClick={() => setAsking(true)}>سلّم</Button>
      </header>
      <ol aria-label="الأسئلة" className="my-5 flex flex-wrap gap-2">
        {exam.questions.map((_, i) => (
          <li key={i}><button onClick={() => setIndex(i)} aria-label={`سؤال ${i + 1}${isDone(answers[i]) ? '، جاوبته' : ''}`} aria-current={i === index ? 'step' : undefined} className={cx('size-11 rounded-control border border-line tabular-nums', isDone(answers[i]) && 'bg-marker', i === index && 'outline-2 outline-ink')}>{i + 1}</button></li>
        ))}
      </ol>
      <p><Tag>{question.skill}</Tag></p>
      <h1 id="question" dir="auto" className="mt-3 text-start text-xl leading-relaxed font-medium sm:text-2xl">{question.text}</h1>
      {question.kind === 'mcq' ? (
        <RadioGroup.Root key={index} dir="ltr" aria-labelledby="question" value={String(answer.choice ?? '')} onValueChange={(v) => set({ choice: Number(v) })} className="mt-6 flex flex-col gap-3">
          {question.options.map((o, i) => (
            <RadioGroup.Item key={i} value={String(i)} className="flex min-h-14 items-center gap-4 rounded-control border border-line px-4 py-3 text-start hover:bg-panel data-[state=checked]:border-ink data-[state=checked]:bg-marker">
              <span aria-hidden className="font-display font-semibold text-muted">{'ABCD'[i]}</span>
              {o}
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
      ) : (
        <textarea key={index} aria-labelledby="question" value={answer.written} onChange={(e) => set({ written: e.target.value })} maxLength={5000} rows={8} dir="auto" className="mt-6 w-full rounded-control border border-line bg-page px-4 py-3" />
      )}
      <div className="mt-8 flex justify-between gap-3">
        <Button look="quiet" disabled={index === 0} onClick={() => setIndex(index - 1)}>السابق</Button>
        <Button onClick={() => (isLast ? setAsking(true) : setIndex(index + 1))}>{isLast ? 'سلّم الامتحان' : 'التالي'}</Button>
      </div>
      <Dialog open={asking} onClose={() => setAsking(false)} title="تسلّم الامتحان؟" actions={<><Button disabled={sending} onClick={() => void hand()}>{sending ? 'بيصحح…' : 'سلّم'}</Button><Button look="quiet" onClick={() => setAsking(false)}>ارجع للحل</Button></>}>
        <p>{left ? `فاضل ${left === 1 ? 'سؤال واحد' : left === 2 ? 'سؤالين' : `${left} ${left <= 10 ? 'أسئلة' : 'سؤال'}`} من غير إجابة.` : 'جاوبت على كل الأسئلة.'}</p>
        {error && <p role="alert" className="mt-3 font-semibold text-bad">{error}</p>}
      </Dialog>
    </div>
  );
}

function Result({ exam, result, onAgain }: { exam: Exam; result: ExamResult; onAgain: () => void }) {
  const share = result.score / result.total;
  const topics = [...Map.groupBy(result.questions, (q) => q.topic)].map(([topic, all]) => ({ topic, share: all.reduce((n, q) => n + q.score, 0) / all.length, count: all.length })).sort((a, b) => a.share - b.share);
  return (
    <>
      <section className="bg-brand text-white">
        <div className={`${PAGE} flex flex-wrap items-center justify-between gap-6 py-10`}>
          <div>
            <h1 className="text-3xl sm:text-4xl">{share === 1 ? 'كله صح' : share >= 0.7 ? 'كويس، وفيه نقط ترجعلها' : 'المحاضرة محتاجة مراجعة'}</h1>
            <p className="mt-2 text-white/85">كل إجابة تحتها السبب، والسلايد اللي جت منه.</p>
            <div className="mt-5 flex flex-wrap gap-3"><Button look="accent" onClick={onAgain}>عيد الامتحان</Button><Button asChild look="onBrand"><Link to={`/lectures/${exam.lectureId}/exams`}>امتحان جديد</Link></Button></div>
          </div>
          <p dir="ltr" className="font-display text-6xl font-bold text-marker-strong tabular-nums sm:text-8xl">{Number(result.score.toFixed(1))}/{result.total}</p>
        </div>
      </section>
      <div className={`${PAGE} py-8`}>
        {topics.length > 1 && (
          <section className="mb-6">
            <h2 className="text-2xl">نقط قوتك وضعفك</h2>
            <ul className="mt-3 max-w-2xl">
              {topics.map((t) => (
                <li key={t.topic} className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-x-4 border-b border-line py-3">
                  <span><bdi>{t.topic}</bdi></span><span className="text-end tabular-nums">{Math.round(t.share * 100)}%</span>
                  <span className="col-span-2 mt-1.5 h-2 bg-line"><span className={cx('block h-full', t.share >= 0.7 ? 'bg-good' : 'bg-bad')} style={{ width: `${Math.max(2, t.share * 100)}%` }} /></span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <ol>
          {result.questions.map((q, i) => {
            const [icon, word, colour] = q.score >= 1 ? [<Check key="i" aria-hidden />, 'صح', 'text-good'] : q.score > 0 ? [<Minus key="i" aria-hidden />, `أخدت ${Math.round(q.score * 100)}%`, 'text-ink'] : [<X key="i" aria-hidden />, q.choice === null && !q.written.trim() ? 'من غير إجابة' : 'غلط', 'text-bad'];
            return (
              <li key={i} className="border-b border-line py-7">
                <p className={cx('flex items-center gap-2 font-semibold', colour)}>{icon}{word}</p>
                <h2 dir="auto" className="mt-2 text-lg">{q.text}</h2>
                {q.correct !== null ? (
                  <ul className="mt-3 flex max-w-[76ch] flex-col gap-2">
                    {q.options.map((o, n) => (
                      <li key={n} className={cx('rounded-control border px-4 py-2.5', n === q.correct ? 'border-good' : n === q.choice ? 'border-bad' : 'border-line')}>
                        <p className="font-semibold"><bdi>{o.text}</bdi>{n === q.correct && <span className="text-good"> ✓ الصح</span>}{n === q.choice && n !== q.correct && <span className="text-bad"> إجابتك</span>}</p>
                        <p className="text-sm text-muted">{o.why}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-3 flex max-w-[76ch] flex-col gap-3">
                    {q.written.trim() && <p dir="auto" className="rounded-control bg-panel px-4 py-3 whitespace-pre-wrap">{q.written}</p>}
                    {q.feedback && <p><strong>التصحيح:</strong> {q.feedback}</p>}
                    <p dir="auto"><strong>النموذج:</strong> {q.answer}</p>
                  </div>
                )}
                <p className="mt-3 max-w-[72ch]">{q.why}</p>
                <Link to={`/lectures/${exam.lectureId}/pages?p=${slideOf(q.line)}`} className="mt-1 inline-block py-2 text-link underline underline-offset-4">من سلايد {slideOf(q.line)}</Link>
              </li>
            );
          })}
        </ol>
      </div>
    </>
  );
}
