'use client';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { api, fmtQty, hhq, inr, unitLabel, UNITS } from '@/lib/api';
import { idbGet, idbSet, mutate } from '@/lib/offline';
import { useOnline } from '@/components/Shell';
import { Badge, Button, Card, Empty, Input, PageHeader, Select, Spinner, cx } from '@/components/ui';
import * as I from '@/components/icons';

type Entry = { id: string; itemId: string | null; customText: string | null; qty: number | null; unit: string | null; checked: boolean; source: string | null; addedBy: string | null; aisle: string; estCost: number | null; item: { name: string; preferredStore: string | null } | null };
type List = { id: string; title: string; version: string; entries: Entry[]; aisles: { aisle: string; entries: Entry[] }[]; totals: { open: number; done: number; estCost: number } };

const SOURCE: Record<string, { label: string; tone: 'leaf' | 'turmeric' | 'tomato' | 'gray' }> = {
  lowstock: { label: 'low stock', tone: 'tomato' }, usage: { label: 'predicted', tone: 'leaf' }, recipe: { label: 'recipe', tone: 'turmeric' },
  expiry: { label: 'expiry', tone: 'turmeric' }, manual: { label: 'manual', tone: 'gray' }, suggestion: { label: 'suggested', tone: 'leaf' },
};

/** Regroup locally after an optimistic change (mirrors API ordering). */
function regroup(l: List): List {
  const order = l.aisles.map((a) => a.aisle);
  const entries = [...l.entries].sort((a, b) => Number(a.checked) - Number(b.checked));
  const aisles = order.map((aisle) => ({ aisle, entries: entries.filter((e) => e.aisle === aisle) })).filter((a) => a.entries.length);
  const open = entries.filter((e) => !e.checked);
  return { ...l, entries, aisles, totals: { open: open.length, done: entries.length - open.length, estCost: open.reduce((a, e) => a + (e.estCost ?? 0), 0) } };
}

export default function ListPage() {
  const [list, setList] = useState<List | null>(null);
  const [items, setItems] = useState<{ id: string; name: string; defaultUnit: string }[]>([]);
  const [text, setText] = useState(''); const [qty, setQty] = useState(''); const [unit, setUnit] = useState('PIECE');
  const [hideDone, setHideDone] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [synced, setSynced] = useState<Date | null>(null);
  const online = useOnline();
  const version = useRef('');

  const load = useCallback(async () => {
    try {
      const j = await api<List>(`/list/current?${hhq()}`);
      if (j.version !== version.current) { version.current = j.version; setList(j); idbSet('list', j); }
      setSynced(new Date());
    } catch {
      const cached = await idbGet<List>('list');
      if (cached) setList((l) => l ?? cached);
    }
  }, []);

  useEffect(() => {
    idbGet<List>('list').then((c) => c && setList((l) => l ?? c));
    load();
    api(`/inventory/items?${hhq()}`).then(setItems).catch(() => {});
    // Live sync: poll every 4s so family members see each other's ticks.
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 4000);
    return () => clearInterval(t);
  }, [load]);

  function toast(m: string) { setFlash(m); setTimeout(() => setFlash(null), 2600); }

  async function toggle(e: Entry, checked: boolean) {
    setList((l) => l && regroup({ ...l, entries: l.entries.map((x) => x.id === e.id ? { ...x, checked } : x) }));
    const queued = await mutate(`/list/entry/${e.id}/check`, 'PATCH', { checked });
    if (queued) { toast('Offline — change saved and will sync'); idbSet('list', list); } else load();
  }

  async function remove(e: Entry) {
    setList((l) => l && regroup({ ...l, entries: l.entries.filter((x) => x.id !== e.id) }));
    await mutate(`/list/entry/${e.id}`, 'DELETE'); load();
  }

  async function add(ev: FormEvent) {
    ev.preventDefault(); if (!text.trim() || !list) return;
    const match = items.find((i) => i.name.toLowerCase() === text.trim().toLowerCase());
    const body = { itemId: match?.id, customText: match ? undefined : text.trim(), qty: qty ? Number(qty) : undefined, unit: qty ? unit : undefined, source: 'manual' };
    setText(''); setQty('');
    const queued = await mutate(`/list/${list.id}/add`, 'POST', body);
    if (queued) toast('Offline — item queued'); else load();
  }

  async function smartFill() {
    const r = await api('/suggestions/apply', { method: 'POST', json: { householdId: localStorage.getItem('pp_household') } });
    toast(r.added ? `Added ${r.added} predicted restocks` : 'Nothing new to restock'); load();
  }
  async function checkout() {
    if (!list) return;
    const r = await api(`/list/${list.id}/checkout`, { method: 'POST' });
    toast(`Stocked ${r.stocked} items into the pantry`); load();
  }

  if (!list) return <div className="flex h-64 items-center justify-center"><Spinner /></div>;
  const progress = list.entries.length ? Math.round((list.totals.done / list.entries.length) * 100) : 0;

  return (
    <div className="rise">
      <PageHeader eyebrow="Shared with your household" title="Grocery list">
        <Button variant="accent" size="sm" onClick={smartFill} disabled={!online}><I.Sparkle size={15} />Smart-fill</Button>
        <Button size="sm" onClick={checkout} disabled={!list.totals.done || !online}><I.Cart size={15} />Done shopping</Button>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          <Card className="p-3">
            <form onSubmit={add} className="flex flex-wrap gap-2">
              <Input list="pp-items" placeholder="Add an item… (e.g. Paneer, Lemon)" value={text} onChange={(e) => setText(e.target.value)} className="min-w-[180px] flex-1" />
              <datalist id="pp-items">{items.map((i) => <option key={i.id} value={i.name} />)}</datalist>
              <Input placeholder="Qty" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} className="w-20" />
              <Select value={unit} onChange={(e) => setUnit(e.target.value)}>{UNITS.map((u) => <option key={u} value={u}>{unitLabel(u)}</option>)}</Select>
              <Button><I.Plus size={16} />Add</Button>
            </form>
          </Card>

          {list.aisles.length === 0 && <Empty icon={<I.ListIcon size={32} />} title="Your list is empty" hint="Tap Smart-fill to add everything that's low or about to run out." />}

          {list.aisles.map((g) => {
            const shown = hideDone ? g.entries.filter((e) => !e.checked) : g.entries;
            if (!shown.length) return null;
            return (
              <section key={g.aisle}>
                <div className="mb-2 flex items-center gap-2 px-1">
                  <span className="text-xs font-bold uppercase tracking-[0.14em] text-ink-soft">{g.aisle}</span>
                  <span className="h-px flex-1 bg-line" />
                  <span className="text-xs text-ink-mute">{g.entries.filter((e) => !e.checked).length} left</span>
                </div>
                <Card className="divide-y divide-line overflow-hidden">
                  {shown.map((e) => {
                    const src = SOURCE[e.source ?? 'manual'] ?? SOURCE.manual;
                    return (
                      <label key={e.id} className={cx('group flex cursor-pointer items-center gap-3 px-4 py-3 transition hover:bg-cream/60', e.checked && 'bg-cream/40')}>
                        <input type="checkbox" className="pp-check" checked={e.checked} onChange={(ev) => toggle(e, ev.target.checked)} />
                        <div className="min-w-0 flex-1">
                          <div className={cx('font-semibold', e.checked && 'text-ink-mute line-through decoration-2')}>{e.item?.name || e.customText}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-mute">
                            {e.qty != null && <span className="font-semibold text-ink-soft">{fmtQty(e.qty)} {unitLabel(e.unit)}</span>}
                            <Badge tone={src.tone}>{src.label}</Badge>
                            {e.addedBy && <span>by {e.addedBy}</span>}
                            {e.item?.preferredStore && <span>· {e.item.preferredStore}</span>}
                          </div>
                        </div>
                        {e.estCost != null && <span className="text-sm font-semibold text-ink-soft">{inr(e.estCost)}</span>}
                        <button onClick={(ev) => { ev.preventDefault(); remove(e); }} className="text-ink-mute opacity-0 transition hover:text-tomato-500 group-hover:opacity-100" aria-label="Remove"><I.Trash size={17} /></button>
                      </label>
                    );
                  })}
                </Card>
              </section>
            );
          })}
        </div>

        <aside className="space-y-4">
          <Card className="p-5">
            <div className="text-sm text-ink-soft">Progress</div>
            <div className="mt-1 flex items-baseline gap-2"><span className="font-display text-4xl font-semibold">{list.totals.done}</span><span className="text-ink-mute">of {list.entries.length} picked</span></div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-cream"><div className="h-full rounded-full bg-leaf-600 transition-all" style={{ width: `${progress}%` }} /></div>
            <div className="mt-5 flex items-center justify-between text-sm"><span className="text-ink-soft">Estimated bill</span><span className="font-display text-2xl font-semibold">{inr(list.totals.estCost)}</span></div>
            <p className="mt-1 text-xs text-ink-mute">Based on your last recorded price per item.</p>
            <label className="mt-4 flex items-center gap-2 text-sm text-ink-soft"><input type="checkbox" className="pp-check" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />Hide picked items</label>
          </Card>
          <Card className={cx('p-4 text-sm', online ? 'bg-leaf-50' : 'bg-turmeric-100')}>
            <div className="flex items-center gap-2 font-semibold">{online ? <I.Wifi size={16} /> : <I.WifiOff size={16} />}{online ? 'Live sync on' : 'Working offline'}</div>
            <p className="mt-1 text-ink-soft">{online ? `Updates from family members appear within seconds. Last sync ${synced ? synced.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'}.` : 'Ticks and additions are saved on this device and sync automatically when you reconnect.'}</p>
          </Card>
        </aside>
      </div>

      {flash && <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm font-medium text-white shadow-lift md:bottom-8">{flash}</div>}
    </div>
  );
}
