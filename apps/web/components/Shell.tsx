'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';
import { HH_KEY, TOKEN_KEY, USER_KEY } from '@/lib/api';
import { flush, pending } from '@/lib/offline';
import { cx } from './ui';
import * as I from './icons';

const NAV = [
  { href: '/', label: 'Home', icon: I.Home },
  { href: '/list', label: 'List', icon: I.ListIcon },
  { href: '/pantry', label: 'Pantry', icon: I.Jar },
  { href: '/scan', label: 'Scan', icon: I.Scan },
  { href: '/recipes', label: 'Recipes', icon: I.Chef },
  { href: '/prices', label: 'Prices', icon: I.Rupee },
  { href: '/household', label: 'Family', icon: I.Users },
];

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cx('flex items-center gap-2.5', className)}>
      <span className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl bg-leaf-700 text-turmeric-400 shadow-lift">
        <I.Leaf size={20} strokeWidth={2.2} />
      </span>
      <span className="font-display text-[1.35rem] font-semibold leading-none tracking-tight text-ink">Pantry<span className="text-leaf-600">Pilot</span></span>
    </div>
  );
}

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<{ name?: string; email: string } | null>(null);
  const [queued, setQueued] = useState(0);
  const online = useOnline();
  const isAuthPage = path === '/login';

  useEffect(() => {
    if (isAuthPage) { setReady(true); return; }
    if (!localStorage.getItem(TOKEN_KEY)) { router.replace('/login'); return; }
    try { setUser(JSON.parse(localStorage.getItem(USER_KEY) || 'null')); } catch {}
    setReady(true);
  }, [isAuthPage, router]);

  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  useEffect(() => {
    pending().then(setQueued);
    if (online) flush().then(() => pending().then(setQueued));
  }, [online, path]);

  if (isAuthPage) return <>{children}</>;
  if (!ready) return <div className="min-h-screen" />;

  const logout = () => { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(HH_KEY); localStorage.removeItem(USER_KEY); router.replace('/login'); };

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-cream/60 px-4 py-6 md:flex">
        <Logo className="px-2" />
        <nav className="mt-9 flex flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === '/' ? path === '/' : path.startsWith(href);
            return (
              <Link key={href} href={href} className={cx('group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition',
                active ? 'bg-leaf-700 text-white shadow-lift' : 'text-ink-soft hover:bg-white hover:text-ink')}>
                <Icon size={19} className={active ? 'text-turmeric-400' : 'text-ink-mute group-hover:text-leaf-600'} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto space-y-3">
          <div className={cx('flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium', online ? 'bg-leaf-50 text-leaf-700' : 'bg-turmeric-100 text-turmeric-600')}>
            {online ? <I.Wifi size={15} /> : <I.WifiOff size={15} />}
            {online ? 'Online · live sync' : `Offline${queued ? ` · ${queued} queued` : ''}`}
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-line">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-turmeric-500 font-bold text-ink">{(user?.name ?? user?.email ?? '?').slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-ink">{user?.name ?? 'You'}</div>
              <div className="truncate text-xs text-ink-mute">{user?.email}</div>
            </div>
            <button onClick={logout} title="Sign out" className="text-ink-mute hover:text-tomato-500"><I.Logout size={18} /></button>
          </div>
        </div>
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-paper/90 px-4 py-3 backdrop-blur md:hidden">
        <Logo />
        <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold', online ? 'bg-leaf-50 text-leaf-700' : 'bg-turmeric-100 text-turmeric-600')}>
          {online ? <I.Wifi size={13} /> : <I.WifiOff size={13} />}{online ? 'Synced' : 'Offline'}
        </span>
      </header>

      <main className="min-w-0 flex-1 px-4 pb-28 pt-5 md:px-10 md:pb-12 md:pt-9">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>

      {/* Mobile tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-paper/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur md:hidden">
        {NAV.filter((n) => ['/', '/list', '/scan', '/pantry', '/recipes'].includes(n.href)).map(({ href, label, icon: Icon }) => {
          const active = href === '/' ? path === '/' : path.startsWith(href);
          if (href === '/scan') return (
            <Link key={href} href={href} className="-mt-6 flex flex-col items-center">
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-leaf-700 text-turmeric-400 shadow-lift ring-4 ring-paper"><Icon size={24} /></span>
              <span className="mt-1 text-[10px] font-semibold text-ink-soft">{label}</span>
            </Link>
          );
          return (
            <Link key={href} href={href} className={cx('flex flex-col items-center gap-1 py-1 text-[10px] font-semibold', active ? 'text-leaf-700' : 'text-ink-mute')}>
              <Icon size={22} />{label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
