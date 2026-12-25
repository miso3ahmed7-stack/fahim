import { Button, cx } from '@fahim/ui';
import { HealthResponse } from '@fahim/contracts';
import { useCallback, useEffect, useState } from 'react';
import { useTitle } from '../../app/useTitle.ts';

type Check = { state: 'loading' } | { state: 'offline' } | { state: 'ready'; health: HealthResponse };

async function checkHealth(): Promise<Check> {
  try {
    const response = await fetch('/api/v1/health');
    const health = HealthResponse.safeParse(await response.json()); // 503 also carries a health report
    return health.success ? { state: 'ready', health: health.data } : { state: 'offline' };
  } catch {
    return { state: 'offline' };
  }
}

/** Shows whether the parts of the project can talk to each other. */
export function StatusPage() {
  useTitle('حالة النظام');
  const [check, setCheck] = useState<Check>({ state: 'loading' });
  const refresh = useCallback(() => checkHealth().then(setCheck), []);
  useEffect(() => void refresh(), [refresh]);

  const api = check.state === 'loading' ? 'wait' : check.state === 'ready' ? 'ok' : 'bad';
  const database = check.state === 'ready' ? (check.health.database === 'up' ? 'ok' : 'bad') : api;
  const allGood = api === 'ok' && database === 'ok';
  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <h1 aria-live="polite" className="text-3xl">{api === 'wait' ? 'بنفحص…' : allGood ? 'كل حاجة شغالة' : 'فيه جزء مش شغال'}</h1>
      <ul className="my-6">
        <Row name="الواجهة" status="ok" />
        <Row name="السيرفر" status={api} help="اقفل فاهم وافتحه تاني." />
        <Row name="الداتابيز" status={database} help="اقفل فاهم وافتحه تاني. بياناتك محفوظة." />
      </ul>
      {!allGood && api !== 'wait' && <Button onClick={() => void refresh()}>افحص تاني</Button>}
    </div>
  );
}

const LABEL = { ok: 'شغال', bad: 'مش شغال', wait: 'بنفحص…' };
function Row({ name, status, help }: { name: string; status: keyof typeof LABEL; help?: string }) {
  return (
    <li className="grid grid-cols-[1fr_auto] border-t border-line py-4">
      <strong>{name}</strong>
      <span className={cx(status === 'ok' && 'text-good', status === 'bad' && 'text-bad')}>{LABEL[status]}</span>
      {status === 'bad' && help && <small className="col-span-2 text-muted">{help}</small>}
    </li>
  );
}
