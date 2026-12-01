import type { ButtonHTMLAttributes, ReactNode } from 'react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl2 border border-line bg-white/80 shadow-card backdrop-blur-sm', className)}>{children}</div>;
}

export function Button({ variant = 'primary', size = 'md', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'soft' | 'danger' | 'accent'; size?: 'sm' | 'md' }) {
  const v = {
    primary: 'bg-leaf-700 text-white hover:bg-leaf-800 shadow-lift',
    accent: 'bg-turmeric-500 text-ink hover:bg-turmeric-400',
    soft: 'bg-leaf-50 text-leaf-700 hover:bg-leaf-100 border border-leaf-100',
    ghost: 'text-ink-soft hover:bg-cream',
    danger: 'bg-tomato-100 text-tomato-600 hover:bg-tomato-500 hover:text-white',
  }[variant];
  const s = size === 'sm' ? 'h-8 px-3 text-[13px]' : 'h-10 px-4 text-sm';
  return <button {...p} className={cx('inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed', v, s, className)} />;
}

export type Tone = 'leaf' | 'turmeric' | 'tomato' | 'gray' | 'ink';
export function Badge({ tone = 'gray', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  const t = {
    leaf: 'bg-leaf-50 text-leaf-700 ring-leaf-100',
    turmeric: 'bg-turmeric-100 text-turmeric-600 ring-turmeric-100',
    tomato: 'bg-tomato-100 text-tomato-600 ring-tomato-100',
    gray: 'bg-cream text-ink-soft ring-line',
    ink: 'bg-ink text-white ring-ink',
  }[tone];
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-sans text-[11px] font-semibold ring-1 ring-inset', t, className)}>{children}</span>;
}

/** Expiry heat: red = expired, amber = ≤3 days, green = fine, grey = no expiry. */
export function expiryTone(days: number | null | undefined): Tone {
  if (days == null) return 'gray';
  if (days < 0) return 'tomato';
  if (days <= 3) return 'turmeric';
  return 'leaf';
}
export function expiryLabel(days: number | null | undefined) {
  if (days == null) return 'No expiry';
  if (days < 0) return `Expired ${-days}d ago`;
  if (days === 0) return 'Expires today';
  if (days === 1) return '1 day left';
  return `${days}d left`;
}

export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <div className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-leaf-600">{eyebrow}</div>}
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink md:text-[2.4rem]">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Empty({ title, hint, icon }: { title: string; hint?: string; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl2 border border-dashed border-line bg-white/50 px-6 py-12 text-center">
      {icon && <div className="mb-3 text-leaf-500">{icon}</div>}
      <div className="font-display text-lg text-ink">{title}</div>
      {hint && <div className="mt-1 max-w-sm text-sm text-ink-mute">{hint}</div>}
    </div>
  );
}

export function Spinner() {
  return <div className="h-5 w-5 animate-spin rounded-full border-2 border-leaf-200 border-t-leaf-600" />;
}

export function Input(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(/(^|\s)w-/.test(p.className ?? '') ? '' : 'w-full', 'h-10 rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none transition placeholder:text-ink-mute focus:border-leaf-500 focus:ring-4 focus:ring-leaf-100', p.className)} />;
}
export function Select(p: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cx('h-10 rounded-xl border border-line bg-white px-2 text-sm text-ink outline-none focus:border-leaf-500 focus:ring-4 focus:ring-leaf-100', p.className)} />;
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-sm md:items-center md:p-6" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-auto rounded-t-3xl bg-paper p-6 shadow-2xl md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-2xl text-ink">{title}</h2>
          <button onClick={onClose} className="rounded-full px-2 text-2xl leading-none text-ink-mute hover:text-ink" aria-label="Close">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Avatar({ name, i = 0 }: { name: string; i?: number }) {
  const bg = ['bg-leaf-600', 'bg-turmeric-500', 'bg-tomato-500', 'bg-ink'][i % 4];
  return <span title={name} className={cx('inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white ring-2 ring-paper', bg)}>{name.slice(0, 1).toUpperCase()}</span>;
}
