'use client';
import { useEffect, useState } from 'react';
import { api, hhq, inr } from '@/lib/api';
import { Badge, Card, Input, PageHeader, Spinner } from '@/components/ui';
import * as I from '@/components/icons';

type Row = { itemId: string; name: string; category: string; last: number; prev: number | null; changePct: number; trend: 'up' | 'down' | 'flat'; cheapestStore: string | null; cheapestPrice: number | null; history: { price: number; store: string | null; at: string }[] };

function Spark({ data, trend }: { data: number[]; trend: string }) {
  if (data.length < 2) return <div className="h-8 w-24" />;
  const min = Math.min(...data), max = Math.max(...data), w = 96, h = 32;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 4 - ((v - min) / (max - min || 1)) * (h - 8)]);
  const color = trend === 'up' ? '#D9472B' : trend === 'down' ? '#23633D' : '#7D877F';
  return (
    <svg width={w} height={h} className="shrink-0">
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r="3" fill={color} />
    </svg>
  );
}

export default function Prices() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => { api<Row[]>(`/prices/summary?${hhq()}`).then(setRows); }, []);
  if (!rows) return <div className="flex h-64 items-center justify-center"><Spinner /></div>;
  const up = rows.filter((r) => r.trend === 'up').length, down = rows.filter((r) => r.trend === 'down').length;
  const shown = rows.filter((r) => r.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="rise">
      <PageHeader eyebrow="Last 5 purchases per item" title="Price tracker">
        <Badge tone="tomato"><I.ArrowUp size={12} />{up} rising</Badge><Badge tone="leaf"><I.ArrowDown size={12} />{down} cheaper</Badge>
      </PageHeader>
      <div className="mb-4 w-full md:w-72"><Input placeholder="Search items" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Card className="overflow-hidden">
        <div className="hidden grid-cols-[1.4fr_1fr_110px_120px_1fr] gap-4 border-b border-line bg-cream/50 px-5 py-3 text-xs font-bold uppercase tracking-wider text-ink-mute md:grid">
          <span>Item</span><span>Trend</span><span className="text-right">Last paid</span><span className="text-right">Change</span><span>Cheapest seen</span>
        </div>
        <div className="divide-y divide-line">
          {shown.map((r) => (
            <div key={r.itemId} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-3 md:grid-cols-[1.4fr_1fr_110px_120px_1fr]">
              <div><div className="font-semibold">{r.name}</div><div className="text-xs text-ink-mute">{r.category}</div></div>
              <div className="hidden md:block"><Spark data={r.history.map((h) => h.price)} trend={r.trend} /></div>
              <div className="text-right font-display text-lg font-semibold">{inr(r.last)}</div>
              <div className="hidden text-right md:block">
                <span className={`inline-flex items-center gap-1 text-sm font-semibold ${r.trend === 'up' ? 'text-tomato-500' : r.trend === 'down' ? 'text-leaf-600' : 'text-ink-mute'}`}>
                  {r.trend === 'up' ? <I.ArrowUp size={14} /> : r.trend === 'down' ? <I.ArrowDown size={14} /> : '—'}{r.trend !== 'flat' && `${Math.abs(r.changePct)}%`}
                </span>
              </div>
              <div className="col-span-2 text-xs text-ink-mute md:col-span-1 md:text-sm">{r.cheapestStore ? <><b className="text-ink-soft">{inr(r.cheapestPrice)}</b> at {r.cheapestStore}</> : '—'}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
