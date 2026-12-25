import { Button, LoadingLines, Notice, ProgressBar, Tag } from '@fahim/ui';
import type { ReactNode } from 'react';
import { PAGE } from '../../app/Shell.tsx';
import { useTitle } from '../../app/useTitle.ts';

const COLOURS = [
  ['bg-brand', 'الأساسي', 'القايمة والأزرار'],
  ['bg-marker-strong', 'الهايلايتر', 'اللي اتفهم، والزرار الأهم'],
  ['bg-marker', 'علامة', 'السطور والمهم للحفظ'],
  ['bg-panel', 'سطح', 'السلايدات والصناديق'],
  ['bg-good', 'صح', 'الإجابة الصح'],
  ['bg-bad', 'غلط', 'الأخطاء بس'],
];

/** Every shared piece in one place, so a change can be judged once instead of screen by screen. */
export function DesignPage() {
  useTitle('دليل التصميم');
  return (
    <div className={`${PAGE} py-9`}>
      <h1 className="text-3xl sm:text-4xl">دليل التصميم</h1>
      <Part title="الألوان">
        <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">
          {COLOURS.map(([look, name, use]) => <li key={name}><span className={`block h-20 rounded-control border border-line ${look}`} /><strong className="mt-2 block">{name}</strong><span className="text-sm text-muted">{use}</span></li>)}
        </ul>
      </Part>
      <Part title="الخطوط">
        <p className="font-display text-4xl font-semibold">العنوان بخط Alexandria</p>
        <p className="mt-2 max-w-[60ch]">النص بخط IBM Plex. مريح في القراية الطويلة، والمصطلح الإنجليزي زي <bdi>pelvic floor</bdi> شكله طبيعي جوه الجملة.</p>
      </Part>
      <Part title="الأزرار والعلامات">
        <div className="flex flex-wrap items-center gap-3"><Button>أساسي</Button><Button look="accent">مميز</Button><Button look="quiet">هادي</Button><Button disabled>مقفول</Button><Tag>للفهم</Tag><Tag look="marker">للحفظ</Tag><Tag look="outline">من بره المحاضرة</Tag></div>
        <div className="mt-5 max-w-md"><ProgressBar value={0.4} label="مثال للتقدم" /></div>
      </Part>
      <Part title="حالات الشاشة">
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-panel border border-line p-6"><LoadingLines /></div>
          <div className="rounded-panel border border-line"><Notice title="لسه مفيش محاضرات" action={<Button>ارفع أول محاضرة</Button>}>ارفع ملف وهتلاقيه هنا.</Notice></div>
          <div className="rounded-panel border border-line"><Notice tone="error" title="التحليل وقف" action={<Button>كمّل</Button>}>النت قطع عند جزء 3. اللي قبله محفوظ.</Notice></div>
        </div>
      </Part>
    </div>
  );
}
const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="border-t border-line py-8 first-of-type:mt-6"><h2 className="mb-5 text-xl">{title}</h2>{children}</section>;
