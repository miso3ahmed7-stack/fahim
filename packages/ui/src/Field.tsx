import type { ReactNode } from 'react';
import { cx } from './cx.ts';

/** A label and a hint around one input. */
export const Field = ({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) => (
  <label className={cx('block [&_input]:mt-1.5 [&_input]:min-h-12 [&_input]:w-full [&_input]:rounded-control [&_input]:border [&_input]:border-line [&_input]:bg-page [&_input]:px-4', className)}>
    <span className="font-semibold">{label}</span>
    {children}
    {hint && <small className="mt-1.5 block text-sm text-muted">{hint}</small>}
  </label>
);
