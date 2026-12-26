import { Estimate, Settings, type Lecture, type Run } from '@fahim/contracts';
import { Button, ProgressBar } from '@fahim/ui';
import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { ApiError, send, useApi } from '../../api/client.ts';
import { countOf } from '../reader/words.ts';
import { money, problemOfRun } from './logic.ts';

/** Shows a running job, or what stopped it. Nothing when all is well. */
export function RunStatus({ run, lectureId, onAgain, onChange }: { run?: Run; lectureId: string; onAgain: () => void; onChange: () => void }) {
  if (run?.status === 'running')
    return (
      <div role="status" className="rounded-panel bg-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-semibold">{run.step || 'بيبدأ'}</p>
          <button onClick={() => void send('DELETE', `/lectures/${lectureId}/runs`, z.unknown()).finally(onChange)} className="min-h-11 px-2 text-link underline">وقّف</button>
        </div>
        <ProgressBar value={run.done / run.total} label={run.step || 'التقدم'} />
        {run.cost !== null && run.cost > 0 && <p className="mt-2 text-sm text-muted">اتصرف لحد دلوقتي {money(run.cost)}</p>}
      </div>
    );
  if (run?.status === 'failed' || run?.status === 'stopped') {
    const { why, fix, settings } = run.status === 'stopped' ? { why: 'الشغل واقف.', fix: 'اللي خلص محفوظ، ومش هتدفع عليه تاني.', settings: false } : problemOfRun(run);
    return (
      <div role="alert" className="rounded-panel bg-panel p-5">
        <p className={run.status === 'failed' ? 'font-semibold text-bad' : 'font-semibold'}>{why}</p>
        <p className="text-muted">{fix}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button onClick={onAgain}>كمّل</Button>
          {settings && <Button asChild look="quiet"><Link to="/settings">الإعدادات</Link></Button>}
        </div>
      </div>
    );
  }
  return null;
}

/** Starts a job and turns a refusal into words. */
export function useStart(onChange: () => void) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const start = async (path: string, body: object = {}) => {
    setBusy(true);
    setError('');
    try {
      await send('POST', path, z.unknown(), body);
      onChange();
      return true;
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'حصلت مشكلة عندنا. جرّب تاني.');
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { start, error, busy };
}

/** What the analysis will take, in the words that matter for the chosen AI. */
function expected({ cost, minutes }: Estimate) {
  if (minutes !== null) return `على جهازك، ببلاش ومن غير نت. هياخد حوالي ${minutes < 3 ? 'دقيقتين' : `${minutes} ${minutes <= 10 ? 'دقايق' : 'دقيقة'}`}، وأول جزء هيظهر قبلها بكتير.`;
  if (cost === null) return 'على Gemini. ببلاش لو حسابك على الخطة المجانية، وممكن ياخد وقت أطول.';
  return `التكلفة المتوقعة حوالي ${money(cost)}، وممكن تطلع النص أو الضعف. بتدفعها مرة واحدة، والمذاكرة بعدها ببلاش.`;
}

/** What a lecture shows before it is analysed: what will happen, what it costs, and one button. */
export function Analyse({ lecture, run, onChange }: { lecture: Lecture; run?: Run; onChange: () => void }) {
  const { loaded: settings } = useApi('/settings', Settings);
  const { loaded: estimate } = useApi(`/lectures/${lecture.id}/analysis/estimate`, Estimate);
  const { start, error, busy } = useStart(onChange);
  const go = () => void start(`/lectures/${lecture.id}/analysis`);
  if (run && run.status !== 'done') return <div className="mx-auto max-w-2xl"><RunStatus run={run} lectureId={lecture.id} onAgain={go} onChange={onChange} />{run.status === 'running' && <p className="mt-4 text-muted">أول جزء هيظهر أول ما يخلص. تقدر تسيب الصفحة، بس سيب «فاهم» مفتوح.</p>}{error && <p role="alert" className="mt-4 font-semibold text-bad">{error}</p>}</div>;
  const ready = settings.state === 'ready' && settings.data.ready;
  return (
    <section className="rounded-panel bg-brand p-6 text-white sm:p-10">
      <h2 className="text-2xl sm:text-3xl">يلا نفهمها</h2>
      <ul className="mt-4 flex max-w-[60ch] list-disc flex-col gap-1.5 ps-5 text-white/90">
        <li>هيبص على {countOf(lecture.unitCount)}، بالكلام والرسومات والجداول.</li>
        <li>هيقسمها لأجزاء، ويشرح كل سطر بالمصري: يعني إيه، وليه، وإزاي.</li>
        <li>هيتأكد إن كل سطر اتشرح، ويقولك لو حاجة فاتته.</li>
        <li>وبعدها تعمل حوار بالصوت وامتحان على أي جزء.</li>
      </ul>
      {ready ? (
        <>
          <Button look="accent" className="mt-7" disabled={busy} onClick={go}><Sparkles aria-hidden />حلّل واشرح المحاضرة</Button>
          {estimate.state === 'ready' && <p className="mt-3 text-sm text-white/80">{expected(estimate.data)}</p>}
        </>
      ) : settings.state === 'ready' ? (
        <>
          <Button asChild look="accent" className="mt-7"><Link to="/settings">نزّل الموديل</Link></Button>
          <p className="mt-3 text-sm text-white/80">مرة واحدة بس. بعدها التحليل بيشتغل على جهازك من غير نت.</p>
        </>
      ) : null}
      {error && <p role="alert" className="mt-4 font-semibold">{error}</p>}
    </section>
  );
}
