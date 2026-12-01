'use client';
import { FormEvent, useEffect, useState } from 'react';
import { api, unitLabel, UNITS } from '@/lib/api';
import { Button, Input, Modal, Select } from '@/components/ui';

export const CATS = ['Dairy', 'Vegetables', 'Fruits', 'Bakery', 'Staples', 'Pulses', 'Spices', 'Oils', 'Snacks', 'Beverages', 'Household', 'Other'];
type ItemRef = { id: string; name: string; defaultUnit: string };

export default function AddStock({ open, onClose, items, onDone, preset }: { open: boolean; onClose: () => void; items: ItemRef[]; onDone: () => void; preset?: { name?: string; unit?: string; category?: string; barcode?: string } }) {
  const [name, setName] = useState(''); const [qty, setQty] = useState('1'); const [unit, setUnit] = useState('PIECE');
  const [category, setCategory] = useState('Other'); const [expiry, setExpiry] = useState(''); const [price, setPrice] = useState(''); const [store, setStore] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { if (open) { setName(preset?.name ?? ''); setUnit(preset?.unit ?? 'PIECE'); setCategory(preset?.category ?? 'Other'); setErr(''); } }, [open, preset]);
  const existing = items.find((i) => i.name.toLowerCase() === name.trim().toLowerCase());

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    try {
      const itemId = existing?.id ?? (await api('/inventory/items', { method: 'POST', json: { householdId: localStorage.getItem('pp_household'), name: name.trim(), defaultUnit: unit, category, barcode: preset?.barcode, preferredAisle: category } })).id;
      await api('/inventory/lots', { method: 'POST', json: { itemId, qty: Number(qty), unit, expiryAt: expiry || undefined, price: price ? Number(price) : undefined, store: store || undefined } });
      onDone();
    } catch (e: any) { setErr(e.message); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add stock">
      <form onSubmit={submit} className="space-y-3">
        <Input list="pp-all" required placeholder="Item name" value={name} onChange={(e) => { setName(e.target.value); const m = items.find((i) => i.name.toLowerCase() === e.target.value.toLowerCase()); if (m) setUnit(m.defaultUnit); }} />
        <datalist id="pp-all">{items.map((i) => <option key={i.id} value={i.name} />)}</datalist>
        {existing ? <div className="text-xs text-leaf-600">Adding a new lot to existing item “{existing.name}”.</div> : name && <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full">{CATS.map((c) => <option key={c}>{c}</option>)}</Select>}
        <div className="flex gap-2">
          <Input required inputMode="decimal" placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value)} />
          <Select value={unit} onChange={(e) => setUnit(e.target.value)}>{UNITS.map((u) => <option key={u} value={u}>{unitLabel(u)}</option>)}</Select>
        </div>
        <label className="block text-xs font-semibold text-ink-soft">Expiry date<Input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="mt-1" /></label>
        <div className="flex gap-2">
          <Input inputMode="decimal" placeholder="Price ₹ (optional)" value={price} onChange={(e) => setPrice(e.target.value)} />
          <Input placeholder="Store" value={store} onChange={(e) => setStore(e.target.value)} />
        </div>
        {err && <div className="rounded-xl bg-tomato-100 px-3 py-2 text-sm text-tomato-600">{err}</div>}
        <Button className="w-full">Save to pantry</Button>
      </form>
    </Modal>
  );
}
