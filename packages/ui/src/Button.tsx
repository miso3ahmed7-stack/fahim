import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cx } from './cx.ts';

const LOOK = {
  primary: 'bg-brand text-white hover:bg-brand-strong',
  accent: 'bg-marker-strong text-marker-ink hover:brightness-95',
  quiet: 'border border-line text-ink hover:bg-panel',
  onBrand: 'border border-white/45 text-white hover:bg-white/10',
};

type Props = ComponentProps<'button'> & { look?: keyof typeof LOOK; /** Styles the child instead, for links that look like buttons. */ asChild?: boolean };

export function Button({ look = 'primary', asChild, className, type, ...rest }: Props) {
  const Tag = asChild ? Slot.Root : 'button';
  return (
    <Tag
      {...(asChild ? {} : { type: type ?? 'button' })}
      className={cx('inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-5 py-2 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0', LOOK[look], className)}
      {...rest}
    />
  );
}

/** A square button that shows only an icon, so `label` is required for screen readers. */
export function IconButton({ label, className, ...rest }: ComponentProps<'button'> & { label: string }) {
  return <button type="button" aria-label={label} className={cx('grid size-11 shrink-0 place-items-center rounded-control text-muted transition-colors hover:bg-panel hover:text-ink disabled:opacity-40 aria-pressed:bg-marker aria-pressed:text-ink [&_svg]:size-5', className)} {...rest} />;
}
