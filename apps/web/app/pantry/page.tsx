'use client';
import { useEffect, useMemo, useState } from 'react';
import { api, fmtQty, hhq, inr, unitLabel } from '@/lib/api';
import { Badge, Button, Card, Empty, Input, PageHeader, Spinner, cx, expiryLabel, expiryTone } from '@/components/ui';
import * as I from '@/components/icons';
import AddStock from '@/components/AddStock';

type Lot = { id: string; qty: number; unit: string; remaining: number; expiryAt: string | null; daysLeft: number | null; boughtAt: string; notes: string | null };
type Item = { id: string; name: string; category: string | null; defaultUnit: string; minQty: number; stock: number; low: boolean; dailyUsage: number; daysOfStock: number | null; daysToExpiry: number | null; lastPrice: number | null; priceTrend: string | null; preferredStore: string | null; lots: Lot[] };
type Over = { lotId: string; itemId: string; itemName: string; category: string | null; qty: number; unit: string; daysLeft: number | null };

export default function Pantry() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [over, setOver] = useState<Over[]>([]);
  const [view, setView] = useState<'heat' | 'items'>('heat');
  const [cat, setCat] = useState<string>('All');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);

  const load = () => Promise.all([api<Item[]>(`/inventory/items?${hhq()}`).then(setItems), api<Over[]>(`/inventory/overview?${hhq()}`).then(setOver)]);
  useEffect(() => { load(); }, []);

  const cats = useMemo(() => ['All', ...Array.from(new Set((items ?? []).map((i) => i.category ?? 'Other')))], [items]);
  const match = (name: string, c: string | null) => (cat === 'All' || (c ?? 'Other') === cat) && name.toLowerCase().includes(q.toLowerCase());

  async function consume(it: Item, qty: number) {
    await api('/inventory/consume-item', { method: 'POST', json: { itemId: it.id, qty } }); load();
  }

  if (!items) return <div className="flex h-64 items-center justify-center"><Spinner /></div>;
  const lots = over.filter((o) => match(o.itemName, o.category));
  const heat = { expired: lots.filter((l) => l.daysLeft !== null && l.daysLeft < 0).length, soon: lots.filter((l) => l.daysLeft !== null && l.daysLeft >= 0 && l.daysLeft <= 3).length };

  return (
    <div className="rise">
      <PageHeader eyebrow={`${items.length} items · ${over.length} lots`} title="Pantry">
        <div className="inline-flex rounded-full bg-cream p-1 text-sm font-semibold">
          {(['heat', 'items'] as const).map((v) => <button key={v} onClick={() => setView(v)} className={cx('rounded-full px-3.5 py-1.5', view === v ? 'bg-white shadow-card' : 'text-ink-mute')}>{v === 'heat' ? 'Expiry heat' : 'By item'}</button>)}
        </div>
        <Button size="sm" onClick={() => setAdding(true)}><I.Plus size={15} />Add stock</Button>
      </PageHeader>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative w-full md:w-64">
          <I.Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute" />
          <Input placeholder="Search pantry" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        <div className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
          {cats.map((c) => <button key={c} onClick={() => setCat(c)} className={cx('whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold ring-1 ring-inset transition', cat === c ? 'bg-leaf-700 text-white ring-leaf-700' : 'bg-white text-ink-soft ring-line hover:ring-leaf-200')}>{c}</button>)}
        </div>
      </div>

      {view === 'heat' ? (
        <>
          <div className="mb-4 flex flex-wrap gap-2 text-xs font-semibold">
            <Badge tone="tomato">● {heat.expired} expired</Badge><Badge tone="turmeric">● {heat.soon} within 3 days</Badge>
            <Badge tone="leaf">● {lots.length - heat.expired - heat.soon - lots.filter((l) => l.daysLeft === null).length} fresh</Badge><Badge>● no expiry</Badge>
          </div>
          {lots.length === 0 ? <Empty title="Nothing here" hint="Try another category or add some stock." /> : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
              {lots.map((x) => {
                const t = expiryTone(x.daysLeft);
                return (
                  <Card key={x.lotId} className={cx('relative overflow-hidden p-4', t === 'tomato' && 'ring-1 ring-tomato-500/40')}>
                    <span className={cx('absolute inset-y-0 left-0 w-1.5', t === 'tomato' ? 'bg-tomato-500' : t === 'turmeric' ? 'bg-turmeric-500' : t === 'leaf' ? 'bg-leaf-500' : 'bg-line')} />
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-mute">{x.category}</div>
                    <div className="mt-0.5 truncate font-semibold">{x.itemName}</div>
                    <div className="text-sm text-ink-soft">{fmtQty(x.qty)} {unitLabel(x.unit)}</div>
                    <Badge tone={t} className="mt-3">{expiryLabel(x.daysLeft)}</Badge>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.filter((i) => match(i.name, i.category)).map((it) => {
            const pct = Math.min(100, (it.stock / Math.max(it.minQty * 2, 0.0001)) * 100);
            return (
              <Card key={it.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{it.name}</div>
                    <div className="text-xs text-ink-mute">{it.category} · {it.preferredStore ?? 'any store'}</div>
                  </div>
                  <Badge tone={expiryTone(it.daysToExpiry)}>{expiryLabel(it.daysToExpiry)}</Badge>
                </div>
                <div className="mt-3 flex items-baseline justify-between text-sm">
                  <span><b className="font-display text-2xl">{fmtQty(it.stock)}</b> <span className="text-ink-mute">{unitLabel(it.defaultUnit)}</span></span>
                  <span className="text-xs text-ink-mute">min {fmtQty(it.minQty)}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-cream"><div className={cx('h-full rounded-full', it.low ? 'bg-tomato-500' : pct < 70 ? 'bg-turmeric-500' : 'bg-leaf-600')} style={{ width: `${pct}%` }} /></div>
                <div className="mt-3 flex items-center justify-between text-xs text-ink-mute">
                  <span>{it.daysOfStock === null ? 'No usage yet' : it.daysOfStock <= 0 ? 'Runs out today at current pace' : `~${it.daysOfStock} day${it.daysOfStock === 1 ? '' : 's'} at current pace`}</span>
                  <span className="flex items-center gap-1 font-semibold text-ink-soft">{inr(it.lastPrice)}{it.priceTrend === 'up' ? <I.ArrowUp size={12} className="text-tomato-500" /> : it.priceTrend === 'down' ? <I.ArrowDown size={12} className="text-leaf-600" /> : null}</span>
                </div>
                <div className="mt-3 flex gap-2">
                  {[it.defaultUnit === 'G' || it.defaultUnit === 'ML' ? 50 : it.defaultUnit === 'KG' || it.defaultUnit === 'L' ? 0.25 : 1].map((n) => (
                    <Button key={n} size="sm" variant="soft" disabled={it.stock <= 0} onClick={() => consume(it, n)}><I.Minus size={13} />Use {fmtQty(n)} {unitLabel(it.defaultUnit)}</Button>
                  ))}
                  <span className="ml-auto self-center text-xs text-ink-mute">{it.lots.length} lot{it.lots.length === 1 ? '' : 's'}</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <AddStock open={adding} onClose={() => setAdding(false)} items={items} onDone={() => { setAdding(false); load(); }} />
    </div>
  );
}

