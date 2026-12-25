import type { ReactNode } from 'react';
import { cx } from './cx.ts';

/** One look for the empty and error states of every screen: what happened, and the next step. */
export function Notice({ title, children, action, tone = 'plain' }: { title: string; children?: ReactNode; action?: ReactNode; tone?: 'plain' | 'error' }) {
  return (
    <div role={tone === 'error' ? 'alert' : undefined} className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-14 text-center">
      <h2 className={cx('text-2xl', tone === 'error' && 'text-bad')}>{title}</h2>
      {children && <p className="text-muted">{children}</p>}
      {action && <div className="mt-2 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}

/** Grey lines in the shape of the coming text. */
export function LoadingLines({ lines = 4, label = 'بيحمّل' }: { lines?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="flex animate-pulse flex-col gap-4 py-2">
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="h-4 rounded bg-line" style={{ width: `${[92, 78, 86, 54][i % 4]}%` }} />
      ))}
    </div>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-2.5 w-full overflow-hidden rounded-full bg-line">
      <div className="h-full bg-marker-strong transition-[width]" style={{ width: `${percent}%` }} />
    </div>
  );
}

const TAG = { plain: 'bg-panel text-muted', marker: 'bg-marker text-ink', outline: 'border border-dashed border-muted text-muted' };
export const Tag = ({ look = 'plain', children }: { look?: keyof typeof TAG; children: ReactNode }) => <span className={cx('inline-block rounded-md px-2.5 py-0.5 text-sm', TAG[look])}>{children}</span>;
