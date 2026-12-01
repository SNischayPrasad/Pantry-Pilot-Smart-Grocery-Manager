'use client';
import { FormEvent, useEffect, useState } from 'react';
import { api, fmtQty, hhq, unitLabel, UNITS } from '@/lib/api';
import { Badge, Button, Card, Input, Modal, PageHeader, Select, Spinner, cx } from '@/components/ui';
import * as I from '@/components/icons';

type Ing = { id: string; name: string; qty: number; unit: string; itemId: string | null };
type Recipe = { id: string; title: string; stepsMd: string; servings: number; ingredients: Ing[]; missing: (Ing & { have: number })[]; readiness: number; haveCount: number };

function Ring({ pct }: { pct: number }) {
  const r = 22, c = 2 * Math.PI * r;
  const color = pct >= 80 ? '#23633D' : pct >= 50 ? '#E1A12F' : '#D9472B';
  return (
    <svg width="58" height="58" viewBox="0 0 58 58" className="shrink-0">
      <circle cx="29" cy="29" r={r} stroke="#F3ECDF" strokeWidth="6" fill="none" />
      <circle cx="29" cy="29" r={r} stroke={color} strokeWidth="6" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform="rotate(-90 29 29)" />
      <text x="29" y="33" textAnchor="middle" className="fill-ink text-[13px] font-bold">{pct}%</text>
    </svg>
  );
}

export default function Recipes() {
  const [rs, setRs] = useState<Recipe[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [servings, setServings] = useState<Record<string, number>>({});
  const [flash, setFlash] = useState('');
  const [creating, setCreating] = useState(false);
  const load = () => api<Recipe[]>(`/recipes?${hhq()}`).then((r) => { setRs(r.sort((a, b) => b.readiness - a.readiness)); if (!open && r[0]) setOpen(r[0].id); });
  useEffect(() => { load(); }, []);

  async function addMissing(r: Recipe) {
    const res = await api(`/recipes/${r.id}/add-to-list`, { method: 'POST', json: { servings: servings[r.id] ?? r.servings } });
    setFlash(res.added ? `Added ${res.added} missing ingredient${res.added > 1 ? 's' : ''} for ${r.title}` : `You have everything for ${r.title}!`);
    setTimeout(() => setFlash(''), 2800); load();
  }

  if (!rs) return <div className="flex h-64 items-center justify-center"><Spinner /></div>;

  return (
    <div className="rise">
      <PageHeader eyebrow="Plan meals → auto-build the list" title="Recipes"><Button size="sm" onClick={() => setCreating(true)}><I.Plus size={15} />New recipe</Button></PageHeader>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {rs.map((r) => {
          const isOpen = open === r.id; const sv = servings[r.id] ?? r.servings;
          const missingIds = new Set(r.missing.map((m) => m.name));
          return (
            <Card key={r.id} className={cx('p-5 transition', isOpen && 'ring-2 ring-leaf-200')}>
              <button className="flex w-full items-center gap-4 text-left" onClick={() => setOpen(isOpen ? null : r.id)}>
                <Ring pct={r.readiness} />
                <div className="min-w-0 flex-1">
                  <div className="font-display text-xl font-semibold">{r.title}</div>
                  <div className="text-sm text-ink-mute">{r.haveCount}/{r.ingredients.length} ingredients in pantry · serves {r.servings}</div>
                </div>
                {r.missing.length === 0 ? <Badge tone="leaf">Ready to cook</Badge> : <Badge tone="turmeric">{r.missing.length} missing</Badge>}
              </button>
              {isOpen && (
                <div className="mt-4 border-t border-line pt-4">
                  <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {r.ingredients.map((g) => {
                      const miss = missingIds.has(g.name);
                      return (
                        <li key={g.id} className="flex items-center gap-2 text-sm">
                          <span className={cx('inline-flex h-5 w-5 items-center justify-center rounded-full', miss ? 'bg-tomato-100 text-tomato-500' : 'bg-leaf-50 text-leaf-600')}>{miss ? <I.Minus size={12} /> : <I.Check size={12} />}</span>
                          <span className={miss ? 'text-ink' : 'text-ink-soft'}>{g.name}</span>
                          <span className="ml-auto text-xs text-ink-mute">{fmtQty(g.qty)} {unitLabel(g.unit)}</span>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-4 whitespace-pre-line rounded-xl bg-cream/60 p-3 text-sm leading-relaxed text-ink-soft">{r.stepsMd}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <div className="inline-flex items-center rounded-full bg-cream p-1">
                      <button className="h-7 w-7 rounded-full hover:bg-white" onClick={() => setServings({ ...servings, [r.id]: Math.max(1, sv - 1) })}>−</button>
                      <span className="w-20 text-center text-sm font-semibold">{sv} servings</span>
                      <button className="h-7 w-7 rounded-full hover:bg-white" onClick={() => setServings({ ...servings, [r.id]: sv + 1 })}>+</button>
                    </div>
                    <Button size="sm" onClick={() => addMissing(r)}><I.Cart size={15} />Add missing to list</Button>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
      <NewRecipe open={creating} onClose={() => setCreating(false)} onDone={() => { setCreating(false); load(); }} />
      {flash && <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm font-medium text-white shadow-lift md:bottom-8">{flash}</div>}
    </div>
  );
}

function NewRecipe({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [title, setTitle] = useState(''); const [steps, setSteps] = useState('');
  const [ings, setIngs] = useState([{ name: '', qty: '1', unit: 'PIECE' }]);
  const [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    try {
      await api('/recipes', { method: 'POST', json: { householdId: localStorage.getItem('pp_household'), title, stepsMd: steps, ingredients: ings.filter((i) => i.name).map((i) => ({ name: i.name, qty: Number(i.qty), unit: i.unit })) } });
      setTitle(''); setSteps(''); setIngs([{ name: '', qty: '1', unit: 'PIECE' }]); onDone();
    } catch (e: any) { setErr(e.message); }
  }
  return (
    <Modal open={open} onClose={onClose} title="New recipe">
      <form onSubmit={submit} className="space-y-3">
        <Input required placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
        {ings.map((g, i) => (
          <div key={i} className="flex gap-2">
            <Input placeholder="Ingredient" value={g.name} onChange={(e) => setIngs(ings.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
            <Input className="w-20" value={g.qty} onChange={(e) => setIngs(ings.map((x, j) => j === i ? { ...x, qty: e.target.value } : x))} />
            <Select value={g.unit} onChange={(e) => setIngs(ings.map((x, j) => j === i ? { ...x, unit: e.target.value } : x))}>{UNITS.map((u) => <option key={u} value={u}>{unitLabel(u)}</option>)}</Select>
          </div>
        ))}
        <Button type="button" variant="ghost" size="sm" onClick={() => setIngs([...ings, { name: '', qty: '1', unit: 'PIECE' }])}><I.Plus size={14} />Ingredient</Button>
        <textarea placeholder="Steps" value={steps} onChange={(e) => setSteps(e.target.value)} className="h-28 w-full rounded-xl border border-line bg-white p-3 text-sm outline-none focus:border-leaf-500" />
        {err && <div className="rounded-xl bg-tomato-100 px-3 py-2 text-sm text-tomato-600">{err}</div>}
        <Button className="w-full">Save recipe</Button>
      </form>
    </Modal>
  );
}
