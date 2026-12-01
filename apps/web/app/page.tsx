'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, fmtQty, hhq, inr, unitLabel } from '@/lib/api';
import { Avatar, Badge, Button, Card, Spinner, cx } from '@/components/ui';
import * as I from '@/components/icons';

type Dash = {
  household: { id: string; name: string; members: { name: string; role: string }[] };
  kpis: Record<string, number>;
  suggestions: { itemId: string; itemName: string; reason: string; qty?: number; unit?: string; message: string; severity: string; daysLeft?: number; onList?: boolean }[];
  spend: { month: string; total: number }[];
  categories: { name: string; count: number }[];
  notifications: { id: string; title: string; body: string; createdAt: string }[];
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  const [d, setD] = useState<Dash | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [user, setUser] = useState<string>('');
  const load = () => api<Dash>(`/dashboard?${hhq()}`).then(setD);
  useEffect(() => { load(); try { setUser(JSON.parse(localStorage.getItem('pp_user') || '{}').name ?? ''); } catch {} }, []);

  async function addOne(s: Dash['suggestions'][number]) {
    setBusy(s.itemId);
    const list = await api(`/list/current?${hhq()}`);
    await api(`/list/${list.id}/add`, { method: 'POST', json: { itemId: s.itemId, qty: s.qty, unit: s.unit, source: s.reason === 'expiry' ? 'expiry' : s.reason } });
    await load(); setBusy(null);
  }
  async function smartFill() {
    setBusy('all');
    await api('/suggestions/apply', { method: 'POST', json: { householdId: d!.household.id } });
    await load(); setBusy(null);
  }

  if (!d) return <div className="flex h-64 items-center justify-center"><Spinner /></div>;
  const k = d.kpis;
  const maxSpend = Math.max(...d.spend.map((s) => s.total), 1);
  const hi = d.spend.map((s) => s.total > 0).lastIndexOf(true);
  const maxCat = Math.max(...d.categories.map((c) => c.count), 1);

  const stats = [
    { label: 'In stock', value: k.inStock, sub: `${k.lots} lots tracked`, icon: I.Jar, tone: 'leaf' },
    { label: 'Expiring ≤ 3 days', value: k.expiringSoon, sub: `${k.expired} already expired`, icon: I.Clock, tone: 'turmeric' },
    { label: 'To restock', value: k.lowStock + k.runningOut, sub: `${k.runningOut} predicted to run out`, icon: I.Sparkle, tone: 'tomato' },
    { label: 'Spend · 30 days', value: inr(k.spendThisMonth), sub: `${k.spendChangePct > 0 ? '▲' : '▼'} ${Math.abs(k.spendChangePct)}% vs prior 30d`, icon: I.Rupee, tone: 'ink' },
  ] as const;

  return (
    <div className="rise space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-leaf-600">{d.household.name}</div>
          <h1 className="font-display text-3xl font-semibold tracking-tight md:text-[2.6rem]">{greeting()}{user ? `, ${user}` : ''}.</h1>
          <p className="mt-1 text-ink-soft">{k.expiringSoon} things to use up soon and {k.listOpen} items on the family list.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex -space-x-2">{d.household.members.map((m, i) => <Avatar key={m.name} name={m.name} i={i} />)}</div>
          <Link href="/list"><Button><I.Cart size={17} />Open list · {k.listOpen}</Button></Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:min-w-0">
        {stats.map(({ label, value, sub, icon: Icon, tone }) => (
          <Card key={label} className="p-4 md:p-5">
            <div className="flex items-start justify-between">
              <span className="text-[13px] font-medium text-ink-soft">{label}</span>
              <span className={cx('inline-flex h-8 w-8 items-center justify-center rounded-lg',
                tone === 'leaf' && 'bg-leaf-50 text-leaf-600', tone === 'turmeric' && 'bg-turmeric-100 text-turmeric-600',
                tone === 'tomato' && 'bg-tomato-100 text-tomato-500', tone === 'ink' && 'bg-ink text-turmeric-400')}><Icon size={17} /></span>
            </div>
            <div className="mt-2 font-display text-3xl font-semibold tracking-tight md:text-4xl">{value}</div>
            <div className="mt-1 text-xs text-ink-mute">{sub}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr] [&>*]:min-w-0">
        <Card className="p-5 md:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold">Needs attention</h2>
              <p className="text-sm text-ink-mute">Expiry, low-stock and usage-based predictions</p>
            </div>
            <Button variant="accent" size="sm" onClick={smartFill} disabled={busy === 'all'}><I.Sparkle size={15} />Smart-fill list</Button>
          </div>
          <ul className="divide-y divide-line">
            {d.suggestions.map((s, i) => (
              <li key={s.itemId + s.reason + i} className="flex items-center gap-3 py-3">
                <span className={cx('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                  s.reason === 'expiry' ? (s.daysLeft! < 0 ? 'bg-tomato-100 text-tomato-500' : 'bg-turmeric-100 text-turmeric-600') : s.reason === 'usage' ? 'bg-leaf-50 text-leaf-600' : 'bg-tomato-100 text-tomato-500')}>
                  {s.reason === 'expiry' ? <I.Clock size={17} /> : s.reason === 'usage' ? <I.Sparkle size={17} /> : <I.Alert size={17} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="truncate font-semibold">{s.itemName}</span>
                    <Badge tone={s.reason === 'expiry' ? 'turmeric' : s.reason === 'usage' ? 'leaf' : 'tomato'}>{s.reason === 'lowstock' ? 'low stock' : s.reason === 'usage' ? 'predicted' : 'expiry'}</Badge></div>
                  <div className="truncate text-sm text-ink-mute">{s.message}</div>
                </div>
                {s.reason === 'expiry' ? <Link href="/recipes"><Button size="sm" variant="ghost">Cook it</Button></Link>
                  : s.onList ? <Badge tone="leaf"><I.Check size={12} />On list</Badge>
                  : <Button size="sm" variant="soft" disabled={busy === s.itemId} onClick={() => addOne(s)}><I.Plus size={14} />{fmtQty(s.qty)} {unitLabel(s.unit)}</Button>}
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-6">
          <Card className="p-5 md:p-6">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="font-display text-xl font-semibold">Grocery spend</h2>
              <span className="text-xs text-ink-mute">last 6 months</span>
            </div>
            <div className="flex items-end gap-3">
              {d.spend.map((s, i) => (
                <div key={s.month} className="flex flex-1 flex-col items-center gap-2">
                  <div className="text-[11px] font-semibold text-ink-soft">{s.total ? `₹${(s.total / 1000).toFixed(1)}k` : ''}</div>
                  <div className="flex h-28 w-full items-end"><div className={cx('w-full rounded-t-lg', i === hi ? 'bg-leaf-700' : 'bg-leaf-200')} style={{ height: `${Math.max(4, (s.total / maxSpend) * 100)}%` }} /></div>
                  <div className="text-[11px] text-ink-mute">{new Date(s.month + '-01').toLocaleString('en', { month: 'short' })}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 md:p-6">
            <h2 className="mb-3 font-display text-xl font-semibold">Pantry mix</h2>
            <div className="space-y-2">
              {d.categories.slice(0, 6).map((c) => (
                <div key={c.name} className="flex items-center gap-3 text-sm">
                  <span className="w-24 shrink-0 text-ink-soft">{c.name}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-cream"><div className="h-full rounded-full bg-turmeric-500" style={{ width: `${(c.count / maxCat) * 100}%` }} /></div>
                  <span className="w-6 text-right font-semibold">{c.count}</span>
                </div>
              ))}
            </div>
          </Card>

          {d.notifications[0] && (
            <Card className="bg-leaf-800 p-5 text-white">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-turmeric-400"><I.Bell size={14} />7 AM digest</div>
              <div className="mt-2 font-semibold">{d.notifications[0].title}</div>
              <div className="mt-1 whitespace-pre-line text-sm text-leaf-100/80">{d.notifications[0].body}</div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
