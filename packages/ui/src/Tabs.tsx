import { Tabs as Radix } from 'radix-ui';
import type { ReactNode } from 'react';

export interface TabItem { id: string; label: string; content: ReactNode }

/** Tabs that work with the arrow keys and scroll sideways on a phone. */
export function Tabs({ items, value, onChange, label }: { items: TabItem[]; value: string; onChange: (id: string) => void; label: string }) {
  return (
    <Radix.Root value={value} onValueChange={onChange} dir="rtl">
      <Radix.List aria-label={label} className="sticky top-0 z-10 flex gap-1 overflow-x-auto border-b-2 border-line bg-page [scrollbar-width:none]">
        {items.map((t) => (
          <Radix.Trigger key={t.id} value={t.id} className="-mb-0.5 min-h-12 shrink-0 border-b-[3px] border-transparent px-4 text-muted hover:text-ink data-[state=active]:border-marker-strong data-[state=active]:font-semibold data-[state=active]:text-ink">
            {t.label}
          </Radix.Trigger>
        ))}
      </Radix.List>
      {items.map((t) => (
        <Radix.Content key={t.id} value={t.id} className="pt-7 outline-none">
          {t.content}
        </Radix.Content>
      ))}
    </Radix.Root>
  );
}
