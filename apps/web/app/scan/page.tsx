'use client';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { api, fmtQty, hhq, inr, unitLabel, UNITS } from '@/lib/api';
import AddStock from '@/components/AddStock';
import { Badge, Button, Card, Input, PageHeader, Select, cx } from '@/components/ui';
import * as I from '@/components/icons';

type Line = { name: string; qty: number; unit: string; price?: number; category?: string; keep: boolean };

const SAMPLE = `DMART — Andheri West
Invoice 2026-1201-0042
Amul Taaza Milk 2L 112.00
Paneer 200g 95.00
Tomato 1 kg Rs 34
Onion 2kg 76.00
Brown Bread 1 pack 50.00
Parle-G x4 40.00
Toor Dal 1kg 168.00
GST 12.40
TOTAL 587.40`;

declare global { interface Window { BarcodeDetector?: any } }

export default function ScanPage() {
  const [tab, setTab] = useState<'receipt' | 'barcode'>('receipt');
  return (
    <div className="rise">
      <PageHeader eyebrow="Capture" title="Scan & import">
        <div className="inline-flex rounded-full bg-cream p-1 text-sm font-semibold">
          {(['receipt', 'barcode'] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={cx('inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5', tab === t ? 'bg-white shadow-card' : 'text-ink-mute')}>{t === 'receipt' ? <I.Receipt size={15} /> : <I.Scan size={15} />}{t === 'receipt' ? 'Receipt' : 'Barcode'}</button>)}
        </div>
      </PageHeader>
      {tab === 'receipt' ? <ReceiptImport /> : <BarcodeScan />}
    </div>
  );
}

function ReceiptImport() {
  const [lines, setLines] = useState<Line[] | null>(null);
  const [engine, setEngine] = useState(''); const [store, setStore] = useState('DMart');
  const [busy, setBusy] = useState(false); const [done, setDone] = useState<number | null>(null); const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setBusy(true); setErr(''); setDone(null);
    try {
      const fd = new FormData(); fd.append('file', file); fd.append('householdId', localStorage.getItem('pp_household') ?? ''); fd.append('store', store);
      const r = await api('/import/receipt', { method: 'POST', body: fd });
      setEngine(r.engine); setLines(r.items.map((i: any) => ({ ...i, keep: true })));
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  async function commit() {
    const items = lines!.filter((l) => l.keep).map(({ keep, ...l }) => l);
    setBusy(true);
    try {
      const r = await api('/import/items', { method: 'POST', json: { householdId: localStorage.getItem('pp_household'), store, items } });
      setDone(r.imported); setLines(null);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  const set = (i: number, patch: Partial<Line>) => setLines((ls) => ls!.map((l, j) => j === i ? { ...l, ...patch } : l));
  const total = (lines ?? []).filter((l) => l.keep).reduce((a, l) => a + (l.price ?? 0), 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <Card className="p-6">
        <div className="flex h-40 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-leaf-200 bg-leaf-50/60 text-center">
          <I.Receipt size={34} className="text-leaf-600" />
          <div className="mt-2 font-semibold">Drop a receipt photo or .txt</div>
          <div className="text-xs text-ink-mute">JPG · PNG · WEBP · PDF · TXT — 5 MB max</div>
        </div>
        <input ref={fileRef} type="file" accept="image/*,.pdf,.txt,text/plain" capture="environment" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <label className="mt-4 block text-xs font-semibold text-ink-soft">Store<Input value={store} onChange={(e) => setStore(e.target.value)} className="mt-1" /></label>
        <div className="mt-4 grid gap-2">
          <Button onClick={() => fileRef.current?.click()} disabled={busy}><I.Scan size={16} />Upload receipt</Button>
          <Button variant="soft" disabled={busy} onClick={() => upload(new File([SAMPLE], 'sample-receipt.txt', { type: 'text/plain' }))}>Try a sample receipt</Button>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-ink-mute">Images go to the FastAPI OCR service (Tesseract when installed). Each line becomes an inventory lot with a category-based expiry, and its price is added to price history.</p>
      </Card>

      <div>
        {err && <div className="mb-4 rounded-xl bg-tomato-100 px-4 py-3 text-sm text-tomato-600">{err}</div>}
        {done !== null && (
          <Card className="mb-4 flex items-center gap-3 bg-leaf-50 p-4">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-leaf-700 text-turmeric-400"><I.Check size={20} /></span>
            <div><div className="font-semibold">Imported {done} items into the pantry</div><div className="text-sm text-ink-soft">Lots, expiries and prices are updated.</div></div>
          </Card>
        )}
        {lines ? (
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div><div className="font-display text-xl font-semibold">Review {lines.length} lines</div><div className="text-xs text-ink-mute">Parsed by <b>{engine}</b> · edit anything before importing</div></div>
              <Badge tone="leaf">{inr(total)}</Badge>
            </div>
            <div className="divide-y divide-line">
              {lines.map((l, i) => (
                <div key={i} className={cx('grid grid-cols-[auto_1fr_auto] items-center gap-3 px-5 py-3 md:grid-cols-[auto_1.6fr_70px_90px_90px_110px]', !l.keep && 'opacity-40')}>
                  <input type="checkbox" className="pp-check" checked={l.keep} onChange={(e) => set(i, { keep: e.target.checked })} />
                  <Input value={l.name} onChange={(e) => set(i, { name: e.target.value })} />
                  <Input className="hidden md:block" value={l.qty} inputMode="decimal" onChange={(e) => set(i, { qty: Number(e.target.value) || 0 })} />
                  <Select className="hidden md:block" value={l.unit} onChange={(e) => set(i, { unit: e.target.value })}>{UNITS.map((u) => <option key={u} value={u}>{unitLabel(u)}</option>)}</Select>
                  <Input className="hidden md:block" value={l.price ?? ''} inputMode="decimal" onChange={(e) => set(i, { price: Number(e.target.value) || 0 })} />
                  <span className="text-right"><Badge>{l.category}</Badge><span className="ml-1 text-xs text-ink-mute md:hidden">{fmtQty(l.qty)}{unitLabel(l.unit)} · {inr(l.price)}</span></span>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-5 py-4">
              <Button variant="ghost" onClick={() => setLines(null)}>Discard</Button>
              <Button onClick={commit} disabled={busy}><I.Jar size={16} />Import {lines.filter((l) => l.keep).length} to pantry</Button>
            </div>
          </Card>
        ) : !done && (
          <Card className="p-6">
            <div className="font-display text-xl font-semibold">How receipt import works</div>
            <ol className="mt-4 space-y-4">
              {[['Capture', 'Snap or upload the bill — the PWA opens your camera on mobile.'], ['Parse', 'OCR extracts item, quantity, unit and price; categories are guessed.'], ['Review', 'Fix anything, untick lines you don’t want.'], ['Stock in', 'Lots are created with expiry estimates and prices are logged for trend tracking.']].map(([t, d], i) => (
                <li key={t} className="flex gap-3"><span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-turmeric-100 text-sm font-bold text-turmeric-600">{i + 1}</span><div><div className="font-semibold">{t}</div><div className="text-sm text-ink-mute">{d}</div></div></li>
              ))}
            </ol>
          </Card>
        )}
      </div>
    </div>
  );
}

function BarcodeScan() {
  const video = useRef<HTMLVideoElement>(null);
  const [supported, setSupported] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [code, setCode] = useState('');
  const [result, setResult] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [adding, setAdding] = useState(false);

  useEffect(() => { setSupported(typeof window !== 'undefined' && !!window.BarcodeDetector); api(`/inventory/items?${hhq()}`).then(setItems).catch(() => {}); }, []);

  async function lookup(c: string) {
    setCode(c);
    const r = await api(`/import/barcode/${encodeURIComponent(c)}?${hhq()}`);
    setResult({ ...r, code: c });
  }

  async function startCamera() {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    video.current!.srcObject = stream; await video.current!.play(); setScanning(true);
    const det = new window.BarcodeDetector!({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
    const tick = async () => {
      if (!video.current?.srcObject) return;
      const codes = await det.detect(video.current).catch(() => []);
      if (codes[0]) { stream.getTracks().forEach((t) => t.stop()); video.current!.srcObject = null; setScanning(false); lookup(codes[0].rawValue); return; }
      requestAnimationFrame(tick);
    };
    tick();
  }

  function submit(e: FormEvent) { e.preventDefault(); if (code.trim()) lookup(code.trim()); }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="overflow-hidden">
        <div className="relative aspect-[4/3] bg-ink">
          <video ref={video} className="h-full w-full object-cover" muted playsInline />
          {!scanning && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white">
              <div className="relative h-28 w-56 rounded-xl border-2 border-turmeric-400/80">
                <div className="absolute inset-x-3 top-1/2 h-0.5 bg-tomato-500 shadow-[0_0_12px_2px_rgba(217,71,43,.7)]" />
                <div className="flex h-full items-end justify-center gap-[3px] px-6 pb-3">{Array.from({ length: 28 }).map((_, i) => <span key={i} className="bg-white/80" style={{ width: i % 3 ? 2 : 4, height: 52 }} />)}</div>
              </div>
              {supported ? <Button variant="accent" onClick={startCamera}><I.Scan size={16} />Start camera</Button> : <div className="px-6 text-center text-sm text-white/70">Camera scanning uses the BarcodeDetector API (Chrome on Android). Enter the code below on other devices.</div>}
            </div>
          )}
        </div>
        <form onSubmit={submit} className="flex gap-2 p-4">
          <Input inputMode="numeric" placeholder="EAN / UPC e.g. 8901262010015" value={code} onChange={(e) => setCode(e.target.value)} />
          <Button>Look up</Button>
        </form>
        <div className="flex flex-wrap gap-2 px-4 pb-4 text-xs">
          <span className="text-ink-mute">Try:</span>
          {['8901262010015', '8901058851298', '8901725181109'].map((c) => <button key={c} onClick={() => lookup(c)} className="rounded-full bg-cream px-2.5 py-1 font-mono text-ink-soft hover:bg-leaf-50">{c}</button>)}
        </div>
      </Card>

      <div>
        {result ? (
          <Card className="p-6">
            <div className="flex items-center gap-2 font-mono text-xs text-ink-mute">{result.code}<Badge tone={result.source === 'pantry' ? 'leaf' : result.source === 'none' ? 'tomato' : 'turmeric'}>{result.source === 'pantry' ? 'in your pantry' : result.source === 'none' ? 'not found' : 'catalog match'}</Badge></div>
            <div className="mt-2 font-display text-3xl font-semibold">{result.name || 'Unknown product'}</div>
            <div className="mt-1 text-ink-soft">{result.category} · sold by {unitLabel(result.unit)}</div>
            <div className="mt-6 flex gap-2"><Button onClick={() => setAdding(true)}><I.Plus size={16} />Add to pantry</Button></div>
          </Card>
        ) : (
          <Card className="p-6 text-ink-soft">
            <div className="font-display text-xl font-semibold text-ink">Scan to stock-in</div>
            <p className="mt-2 text-sm">Barcodes are resolved against your household’s items first, then the ingest service catalog (with optional Open Food Facts lookup). Known products pre-fill name, unit and category.</p>
          </Card>
        )}
      </div>
      <AddStock open={adding} onClose={() => setAdding(false)} items={items} preset={result ? { name: result.item?.name ?? result.name, unit: result.unit, category: result.category, barcode: result.code } : undefined} onDone={() => { setAdding(false); setResult(null); setCode(''); }} />
    </div>
  );
}
