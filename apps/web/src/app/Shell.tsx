import { cx } from '@fahim/ui';
import { ClipboardCheck, House, Plus } from 'lucide-react';
import { useEffect } from 'react';
import { NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';

const LINKS = [
  { to: '/', label: 'الرئيسية', icon: House },
  { to: '/upload', label: 'محاضرة جديدة', icon: Plus },
  { to: '/exam', label: 'امتحان', icon: ClipboardCheck },
];

/** Side rail on a computer, bottom bar on a phone. */
export function Shell() {
  const { pathname } = useLocation();
  useEffect(() => document.getElementById('main')?.focus({ preventScroll: true }), [pathname]);
  return (
    <div className="md:grid md:min-h-dvh md:grid-cols-[212px_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-page focus:p-3">روح للمحتوى</a>
      <nav aria-label="القايمة الرئيسية" className="fixed inset-x-0 bottom-0 z-30 flex bg-brand px-2 pb-[env(safe-area-inset-bottom)] text-white md:sticky md:top-0 md:h-dvh md:flex-col md:gap-1 md:px-3 md:py-6">
        <span className="mb-5 hidden px-3 font-display text-3xl font-bold md:block">فاهم</span>
        {LINKS.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cx('flex min-h-14 flex-1 flex-col items-center justify-center rounded-control text-[13px] outline-offset-[-3px] hover:bg-white/10 md:min-h-11 md:flex-none md:flex-row md:justify-start md:gap-3 md:px-3 md:text-base', isActive && 'font-semibold md:bg-white/15')}>
            {({ isActive }) => (
              <>
                <Icon aria-hidden className={cx('size-6 md:size-5', isActive && 'text-marker-strong')} />
                {label}
              </>
            )}
          </NavLink>
        ))}
        <div className="mt-auto hidden flex-col gap-1 px-3 text-sm text-white/75 md:flex">
          <NavLink to="/design" className="py-1 hover:text-white">دليل التصميم</NavLink>
          {import.meta.env.MODE !== 'preview' && <NavLink to="/status" className="py-1 hover:text-white">حالة النظام</NavLink>}
        </div>
      </nav>
      <div className="flex min-w-0 flex-col pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-0">
        {/^\/(lectures\/sample|exam)/.test(pathname) && <p className="bg-marker px-4 py-1 text-center text-sm">نموذج للتصميم ببيانات تجريبية، مش للمذاكرة</p>}
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          <Outlet />
        </main>
      </div>
      <ScrollRestoration />
    </div>
  );
}

/** The gutters every screen shares. */
export const PAGE = 'mx-auto w-full max-w-[1240px] px-4 sm:px-8 lg:px-12';
