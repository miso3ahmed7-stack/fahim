import { cx } from './cx.ts';

/** The product's signature: a lecture drawn as a page whose lines get highlighted as they are understood. */
export function LectureSheet({ lines, className }: { lines: { width: number; done: boolean }[]; className?: string }) {
  return (
    <div aria-hidden className={cx('relative aspect-[3/4] rounded-[4px] bg-white', className)}>
      <div className="absolute inset-[12%] flex flex-col justify-between">
        {lines.map((l, i) => (
          <span key={i} className={cx('h-[6%]', l.done ? 'bg-marker-strong' : 'bg-[#d5e0de]')} style={{ width: `${l.width}%` }} />
        ))}
      </div>
    </div>
  );
}
