import { X } from 'lucide-react';
import { Dialog as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import { IconButton } from './Button.tsx';

export function Dialog({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <Radix.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-40 bg-[#04191a]/70" />
        <Radix.Content aria-describedby={undefined} dir="rtl" className="fixed inset-x-3 top-1/2 z-50 mx-auto max-h-[86dvh] max-w-lg -translate-y-1/2 overflow-y-auto rounded-panel bg-page p-5 shadow-2xl">
          <div className="mb-2 flex items-center justify-between gap-3">
            <Radix.Title className="text-xl">{title}</Radix.Title>
            <Radix.Close asChild>
              <IconButton label="اقفل"><X /></IconButton>
            </Radix.Close>
          </div>
          {children}
          {actions && <div className="mt-6 flex flex-wrap gap-3">{actions}</div>}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
