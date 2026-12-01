'use client';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { HH_KEY, TOKEN_KEY, USER_KEY, api } from '@/lib/api';
import { Logo } from '@/components/Shell';
import { Button, Input, cx } from '@/components/ui';
import * as I from '@/components/icons';

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await api(`/auth/${mode}`, { method: 'POST', json: mode === 'login' ? { email, password } : { email, password, name } });
      localStorage.setItem(TOKEN_KEY, r.token);
      localStorage.setItem(USER_KEY, JSON.stringify(r.user));
      if (r.householdId) localStorage.setItem(HH_KEY, r.householdId);
      router.replace('/');
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-leaf-800 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-turmeric-500/20 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-leaf-500/30 blur-3xl" />
        <div className="relative flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-turmeric-500 text-leaf-800"><I.Leaf size={22} strokeWidth={2.2} /></span>
          <span className="font-display text-2xl font-semibold">Pantry Pilot</span>
        </div>
        <div className="relative mt-auto max-w-lg">
          <h1 className="font-display text-5xl font-semibold leading-[1.05] tracking-tight">Know what&rsquo;s in your kitchen <em className="text-turmeric-400">before</em> it goes off.</h1>
          <p className="mt-5 text-lg text-leaf-100/80">Track every pack and its expiry, let the app predict what runs out next, and share one live list with the whole family.</p>
          <ul className="mt-8 grid grid-cols-2 gap-3 text-sm">
            {[['Expiry heat-map', I.Clock], ['Restock predictions', I.Sparkle], ['Barcode & receipt scan', I.Scan], ['Shared, offline list', I.Users]].map(([t, Icon]: any) => (
              <li key={t} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2.5 ring-1 ring-white/10"><Icon size={17} className="text-turmeric-400" />{t}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <Logo className="mb-10 lg:hidden" />
          <h2 className="font-display text-3xl font-semibold text-ink">{mode === 'login' ? 'Welcome back' : 'Create your pantry'}</h2>
          <p className="mt-1 text-sm text-ink-mute">{mode === 'login' ? 'Sign in to your household.' : 'You get a household and a shared list instantly.'}</p>
          <div className="mt-6 grid grid-cols-2 rounded-full bg-cream p-1 text-sm font-semibold">
            {(['login', 'register'] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)} className={cx('rounded-full py-2 transition', mode === m ? 'bg-white text-ink shadow-card' : 'text-ink-mute')}>{m === 'login' ? 'Sign in' : 'Sign up'}</button>
            ))}
          </div>
          <form onSubmit={submit} className="mt-6 space-y-3">
            {mode === 'register' && <Input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />}
            <Input type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <Input type="password" required placeholder="Password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            {err && <div className="rounded-xl bg-tomato-100 px-3 py-2 text-sm text-tomato-600">{err}</div>}
            <Button className="w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</Button>
          </form>
          <div className="mt-6 rounded-xl border border-dashed border-line p-3 text-xs text-ink-mute">
            Demo: run <code className="rounded bg-cream px-1">npm run db:seed</code>, then sign in as <b>priya@demo.pantrypilot.app</b> (password in the README).
          </div>
        </div>
      </section>
    </div>
  );
}
