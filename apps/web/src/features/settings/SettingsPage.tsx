import { Settings, type SettingsChange } from '@fahim/contracts';
import { Button, cx, Field, LoadingLines, Notice } from '@fahim/ui';
import { useState } from 'react';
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
  const choice = (on: boolean) => cx('flex-1 basis-60 rounded-panel border-2 px-5 py-4 text-start', on ? 'border-link bg-panel' : 'border-line hover:bg-panel');
  return (
    <div className="mx-auto max-w-2xl px-4 py-9 sm:px-8">
      <h1 className="text-3xl sm:text-4xl">الإعدادات</h1>
      <h2 className="mt-8 text-2xl">مين يشرحلك؟</h2>
      <div className="mt-3 flex flex-wrap gap-3">
        <button aria-pressed={settings.provider === 'gemini'} onClick={() => void change({ provider: 'gemini' })} className={choice(settings.provider === 'gemini')}><strong className="block text-lg">Gemini</strong>فيه خطة مجانية بحد يومي. Google ممكن تستخدم اللي بترفعه عليها لتحسين منتجاتها.</button>
        <button aria-pressed={settings.provider === 'claude'} onClick={() => void change({ provider: 'claude' })} className={choice(settings.provider === 'claude')}><strong className="block text-lg">Claude</strong>مدفوع على قد الاستخدام. التكلفة بتظهرلك قبل كل محاضرة.</button>
      </div>
      {settings.provider === 'claude' && (
        <fieldset className="mt-4 flex flex-col">
          <legend className="font-semibold">الموديل</legend>
          {([['claude-opus-5-6', 'Opus 5.6: الأقوى'], ['claude-sonnet-5-6', 'Sonnet 5.6: نص السعر']] as const).map(([model, label]) => (
            <label key={model} className="flex min-h-11 items-center gap-3"><input type="radio" name="model" checked={settings.claudeModel === model} onChange={() => void change({ claudeModel: model })} className="size-5 accent-brand" />{label}</label>
          ))}
        </fieldset>
      )}
      {error && <p role="alert" className="mt-5 font-semibold text-bad">{error}</p>}

      <KeyForm name="Gemini" saved={settings.geminiKey} note="للصوت الطبيعي في الحوار، وللشرح لو اخترت Gemini." onSave={(geminiKey) => change({ geminiKey })}>
        <li>افتح <Out to="https://aistudio.google.com/apikey">aistudio.google.com/apikey</Out> وادخل بحساب Google.</li>
        <li>دوس <bdi>Create API key</bdi>، وانسخ المفتاح.</li>
      </KeyForm>
      <KeyForm name="Claude" saved={settings.claudeKey} note="للشرح والحوار والامتحانات لو اخترت Claude." onSave={(claudeKey) => change({ claudeKey })}>
        <li>افتح <Out to="https://platform.claude.com/settings/keys">platform.claude.com/settings/keys</Out> واعمل حساب. ده غير اشتراك claude.ai.</li>
        <li>اشحن رصيد من <bdi>Billing</bdi>. أقل شحن 5$.</li>
        <li>دوس <bdi>Create Key</bdi>، وانسخ المفتاح. بيظهر مرة واحدة بس.</li>
      </KeyForm>
      <p className="mt-8 text-sm text-muted">المفاتيح بتتحفظ على جهازك إنت بس. وكلام المحاضرة وصورها بيتبعتوا للشركة اللي اخترتها عشان تشرحها. متبعتش المفتاح لأي حد، ولا في المحادثات.</p>
    </div>
  );
}

function KeyForm({ name, saved, note, children, onSave }: { name: string; saved: string | null; note: string; children: React.ReactNode; onSave: (key: string) => Promise<boolean> }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (value: string) => {
    setBusy(true);
    if (await onSave(value)) setKey('');
    setBusy(false);
  };
  return (
    <section className="mt-10">
      <h2 className="text-2xl">مفتاح {name}</h2>
      <p className="text-muted">{note}</p>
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
    </section>
  );
}
