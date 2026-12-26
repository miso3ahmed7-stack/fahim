import { LocalAi, Settings, type SettingsChange } from '@fahim/contracts';
import { Button, Dialog, Field, LoadingLines, Notice, ProgressBar } from '@fahim/ui';
import { useState } from 'react';
import { z } from 'zod';
import { ApiError, send, useApi } from '../../api/client.ts';
import { useTitle } from '../../app/useTitle.ts';

const Out = ({ to, children }: { to: string; children: string }) => <a href={to} target="_blank" rel="noreferrer" className="text-link underline"><bdi>{children}</bdi></a>;

/** Where the student chooses the AI and adds the keys. A key goes to the server on this computer, and only its last letters come back. */
export function SettingsPage() {
  useTitle('الإعدادات');
  const { loaded, reload } = useApi('/settings', Settings);
  const [error, setError] = useState('');
  if (loaded.state === 'loading') return <div className="mx-auto max-w-2xl px-4 py-10"><LoadingLines /></div>;
  if (loaded.state === 'error') return <Notice tone="error" title="الإعدادات مفتحتش" action={<Button onClick={reload}>جرّب تاني</Button>}>{loaded.error.message}</Notice>;
  const settings = loaded.data;
  const change = async (next: SettingsChange) => {
    setError('');
    try {
      await send('PATCH', '/settings', Settings, next);
      reload();
      return true;
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'حصلت مشكلة عندنا. جرّب تاني.');
      return false;
    }
  };
  const others = [
    { id: 'gemini', name: 'Gemini', key: settings.geminiKey, note: 'محتاج نت. Google ممكن تستخدم اللي بترفعه على الخطة المجانية.' },
    { id: 'claude', name: 'Claude', key: settings.claudeKey, note: 'محتاج نت، ومدفوع على قد الاستخدام.' },
  ] as const;
  return (
    <div className="mx-auto max-w-2xl px-4 py-9 sm:px-8">
      <h1 className="text-3xl sm:text-4xl">الإعدادات</h1>
      <LocalModel used={settings.provider === 'local'} onUse={() => void change({ provider: 'local' })} onChange={reload} />
      {error && <p role="alert" className="mt-5 font-semibold text-bad">{error}</p>}

      <h2 className="mt-14 text-2xl">خدمات من بره (اختياري)</h2>
      <p className="mt-1 text-muted">فاهم مش محتاجهم. لو ضفت مفتاح، كلام المحاضرة وصورها بيتبعتوا للشركة دي بس لما تختارها.</p>
      {others.map((o) => (
        <details key={o.id} className="mt-4 rounded-panel border border-line px-5 py-3">
          <summary className="min-h-11 cursor-pointer py-2 text-lg font-semibold">{o.name}{settings.provider === o.id && <span className="ms-2 text-sm text-good">مستخدم دلوقتي</span>}</summary>
          <p className="text-muted">{o.note}</p>
          {o.key && settings.provider !== o.id && <Button look="quiet" className="mt-3" onClick={() => void change({ provider: o.id })}>استخدم {o.name}</Button>}
          {o.id === 'claude' && o.key && (
            <fieldset className="mt-3 flex flex-col">
              <legend className="font-semibold">الموديل</legend>
              {([['claude-opus-5-6', 'Opus 5.6: الأقوى'], ['claude-sonnet-5-6', 'Sonnet 5.6: نص السعر']] as const).map(([model, label]) => (
                <label key={model} className="flex min-h-11 items-center gap-3"><input type="radio" name="model" checked={settings.claudeModel === model} onChange={() => void change({ claudeModel: model })} className="size-5 accent-brand" />{label}</label>
              ))}
            </fieldset>
          )}
          {o.id === 'gemini' ? (
            <KeyForm name="Gemini" saved={o.key} onSave={(geminiKey) => change({ geminiKey })}>
              <li>افتح <Out to="https://aistudio.google.com/apikey">aistudio.google.com/apikey</Out> وادخل بحساب Google.</li>
              <li>دوس <bdi>Create API key</bdi>، وانسخ المفتاح.</li>
            </KeyForm>
          ) : (
            <KeyForm name="Claude" saved={o.key} onSave={(claudeKey) => change({ claudeKey })}>
              <li>افتح <Out to="https://platform.claude.com/settings/keys">platform.claude.com/settings/keys</Out> واعمل حساب. ده غير اشتراك claude.ai.</li>
              <li>اشحن رصيد من <bdi>Billing</bdi>، ودوس <bdi>Create Key</bdi>، وانسخ المفتاح.</li>
            </KeyForm>
          )}
        </details>
      ))}
    </div>
  );
}

const gb = (bytes: number) => `${(bytes / 1e9).toFixed(1)} جيجا`;
const PROBLEMS = {
  offline: 'التحميل وقف لأن النت قطع. دوس كمّل، وهيكمّل من نفس المكان.',
  space: 'مفيش مساحة كفاية على الهارد. فضّي مساحة وكمّل.',
  damaged: 'جزء من الملف نزل غلط واتمسح. دوس كمّل عشان ينزل تاني.',
  driver: 'تعريف كارت الشاشة قديم. حدّثه من موقع NVIDIA وجرّب تاني.',
  internal: 'حصلت مشكلة عندنا. جرّب تكمّل.',
};
/** The AI on this computer: what it needs, one button to get it, and how it is doing. */
function LocalModel({ used, onUse, onChange }: { used: boolean; onUse: () => void; onChange: () => void }) {
  const { loaded, reload } = useApi('/local-ai', LocalAi, (s) => s.state === 'downloading');
  const [removing, setRemoving] = useState(false);
  if (loaded.state !== 'ready') return loaded.state === 'loading' ? <LoadingLines /> : <p role="alert" className="mt-6 text-bad">{loaded.error.message}</p>;
  const ai = loaded.data;
  const act = async (method: 'POST' | 'DELETE', path: string) => {
    await send(method, path, z.unknown()).catch(() => {});
    reload();
    onChange();
  };
  const left = ai.total - ai.done;
  const { gpu, ramGb, freeBytes } = ai.computer;
  const slow = !gpu ? 'مفيش كارت NVIDIA ظاهر، فالشرح هيبقى بطيء جدًا.' : ramGb < 24 ? `الرام ${ramGb} جيجا، والموديل محتاج حوالي 24 عشان يشتغل مرتاح.` : gpu.vramGb < 7 ? `كارت الشاشة ${gpu.vramGb} جيجا، فالشرح هيبقى بطيء.` : '';
  return (
    <section className="mt-8 rounded-panel bg-panel p-5 sm:p-7">
      <h2 className="text-2xl">الـAI اللي على جهازك</h2>
      <p className="mt-1"><bdi>{ai.model}</bdi>. ببلاش، ومحاضراتك مبتخرجش من الجهاز، وبعد التحميل بيشتغل من غير نت.</p>
      <p className="mt-3 text-sm text-muted">جهازك: {gpu ? <><bdi>{gpu.name}</bdi> بـ{gpu.vramGb} جيجا</> : 'من غير كارت NVIDIA'}، والرام {ramGb} جيجا، وفاضي على الهارد {gb(freeBytes)}.</p>
      {slow && <p className="mt-2 text-bad">{slow}</p>}
      {ai.problem && <p role="alert" className="mt-4 font-semibold text-bad">{PROBLEMS[ai.problem]}</p>}
      {ai.state === 'downloading' ? (
        <div className="mt-5">
          <ProgressBar value={ai.done / ai.total} label="تقدم التحميل" />
          <p className="mt-2" role="status">{left > 0 ? `نزل ${gb(ai.done)} من ${gb(ai.total)}` : 'بيتأكد إن الملفات سليمة. دقيقة أو اتنين.'}</p>
          <p className="text-sm text-muted">سيب «فاهم» مفتوح. لو اتقفل، هيكمّل من نفس المكان لما تدوس كمّل.</p>
          <Button look="quiet" className="mt-3" onClick={() => void act('DELETE', '/local-ai/download')}>وقّف التحميل</Button>
        </div>
      ) : ai.state === 'missing' ? (
        <Button className="mt-5" onClick={() => void act('POST', '/local-ai/download')}>{ai.done > 0 || ai.problem ? 'كمّل التحميل' : `نزّل الموديل (${gb(ai.total)})`}</Button>
      ) : (
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <p className="font-semibold text-good">{used ? 'جاهز وشغال' : 'جاهز'}{ai.speed > 0 && <span className="font-normal text-muted">، بيكتب {Math.round(ai.speed)} كلمة جزئية في الثانية</span>}</p>
          {!used && <Button onClick={onUse}>استخدمه</Button>}
          <button onClick={() => setRemoving(true)} className="ms-auto min-h-11 text-bad underline">امسح الموديل</button>
        </div>
      )}
      <Dialog open={removing} onClose={() => setRemoving(false)} title="تمسح الموديل؟" actions={<><Button className="bg-[#b01c34] hover:bg-[#8f1529]" onClick={() => { setRemoving(false); void act('DELETE', '/local-ai'); }}>امسحه</Button><Button look="quiet" onClick={() => setRemoving(false)}>سيبه</Button></>}>
        <p>هيفضّي {gb(ai.total)}. محاضراتك وشرحها مش هيتأثروا، بس مش هتقدر تحلل محاضرات جديدة غير لما تنزّله تاني.</p>
      </Dialog>
    </section>
  );
}

function KeyForm({ name, saved, children, onSave }: { name: string; saved: string | null; children: React.ReactNode; onSave: (key: string) => Promise<boolean> }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (value: string) => {
    setBusy(true);
    if (await onSave(value)) setKey('');
    setBusy(false);
  };
  return (
    <div className="mt-3 pb-3">
      {saved ? (
        <p className="mt-3 flex flex-wrap items-center gap-4"><span className="font-semibold text-good">متضاف <bdi dir="ltr">{saved}</bdi></span><button disabled={busy} onClick={() => void save('')} className="min-h-11 text-bad underline">شيله</button></p>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void save(key.trim()); }}>
          <ol className="my-3 list-decimal ps-6">{children}<li>الصقه هنا:</li></ol>
          <div className="flex flex-wrap items-end gap-3">
            <Field label={`مفتاح ${name}`} className="min-w-0 flex-1 basis-60"><input type="password" value={key} onChange={(e) => setKey(e.target.value)} dir="ltr" autoComplete="off" spellCheck={false} maxLength={300} /></Field>
            <Button type="submit" disabled={busy || key.trim().length < 10} className="min-h-12">{busy ? 'بيتأكد…' : 'احفظ'}</Button>
          </div>
        </form>
      )}
    </div>
  );
}
