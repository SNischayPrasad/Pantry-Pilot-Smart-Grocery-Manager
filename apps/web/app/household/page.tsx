'use client';
import { FormEvent, useEffect, useState } from 'react';
import { api, getHousehold } from '@/lib/api';
import { Avatar, Badge, Button, Card, Input, PageHeader, Spinner } from '@/components/ui';
import * as I from '@/components/icons';

type HH = { id: string; name: string; members: { role: string; user: { id: string; name: string | null; email: string } }[] };
type Note = { id: string; title: string; body: string; createdAt: string; read: boolean };

export default function Household() {
  const [hh, setHh] = useState<HH | null>(null);
  const [all, setAll] = useState<HH[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [email, setEmail] = useState(''); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const id = getHousehold();
  const load = () => {
    api<HH>(`/households/${id}`).then(setHh);
    api<HH[]>('/households').then(setAll);
    api<Note[]>(`/notifications?householdId=${id}`).then(setNotes);
  };
  useEffect(() => { load(); }, []);

  async function invite(e: FormEvent) {
    e.preventDefault(); setMsg(null);
    try { await api(`/households/${id}/invite`, { method: 'POST', json: { email } }); setMsg({ ok: true, text: `${email} joined the household` }); setEmail(''); load(); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); }
  }
  async function digest() { await api('/notifications/run-digest', { method: 'POST', json: { householdId: id } }); load(); }
  function switchTo(h: string) { localStorage.setItem('pp_household', h); location.href = '/'; }

  if (!hh) return <div className="flex h-64 items-center justify-center"><Spinner /></div>;
  return (
    <div className="rise">
      <PageHeader eyebrow="Household" title={hh.name} />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="font-display text-xl font-semibold">Members</h2>
            <ul className="mt-4 space-y-3">
              {hh.members.map((m, i) => (
                <li key={m.user.id} className="flex items-center gap-3">
                  <Avatar name={m.user.name ?? m.user.email} i={i} />
                  <div className="min-w-0 flex-1"><div className="font-semibold">{m.user.name ?? m.user.email}</div><div className="truncate text-xs text-ink-mute">{m.user.email}</div></div>
                  <Badge tone={m.role === 'OWNER' ? 'ink' : 'gray'}>{m.role.toLowerCase()}</Badge>
                </li>
              ))}
            </ul>
            <form onSubmit={invite} className="mt-6 flex gap-2">
              <Input type="email" required placeholder="Invite by email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <Button><I.Plus size={15} />Invite</Button>
            </form>
            {msg && <div className={`mt-3 rounded-xl px-3 py-2 text-sm ${msg.ok ? 'bg-leaf-50 text-leaf-700' : 'bg-tomato-100 text-tomato-600'}`}>{msg.text}</div>}
            <p className="mt-3 text-xs text-ink-mute">Everyone in the household shares one pantry, one live list and the recipes. Only the owner can invite.</p>
          </Card>
          {all.length > 1 && (
            <Card className="p-6">
              <h2 className="font-display text-xl font-semibold">Your households</h2>
              <div className="mt-3 flex flex-wrap gap-2">{all.map((h) => <Button key={h.id} size="sm" variant={h.id === id ? 'primary' : 'soft'} onClick={() => switchTo(h.id)}>{h.name}</Button>)}</div>
            </Card>
          )}
        </div>
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div><h2 className="font-display text-xl font-semibold">Daily digests</h2><p className="text-sm text-ink-mute">Generated every day at 7 AM by the BullMQ worker</p></div>
            <Button size="sm" variant="soft" onClick={digest}><I.Bell size={15} />Run now</Button>
          </div>
          <ul className="mt-5 space-y-3">
            {notes.map((n) => (
              <li key={n.id} className="rounded-xl border border-line bg-white p-4">
                <div className="flex items-center justify-between gap-2"><span className="font-semibold">{n.title}</span><span className="shrink-0 text-xs text-ink-mute">{new Date(n.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span></div>
                <div className="mt-1 whitespace-pre-line text-sm text-ink-soft">{n.body}</div>
              </li>
            ))}
            {!notes.length && <li className="text-sm text-ink-mute">No digests yet.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
