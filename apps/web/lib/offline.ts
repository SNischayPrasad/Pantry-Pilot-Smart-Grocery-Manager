'use client';
/**
 * Offline support for the grocery list.
 *  - The last list snapshot is cached in IndexedDB so the list opens without a network.
 *  - Mutations made while offline are queued in IndexedDB and replayed on reconnect.
 */
import { api } from './api';

const DB = 'pantry-pilot';
const STORE = 'kv';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGet<T>(key: string): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise((res, rej) => {
      const r = db.transaction(STORE).objectStore(STORE).get(key);
      r.onsuccess = () => res(r.result as T); r.onerror = () => rej(r.error);
    });
  } catch { return undefined; }
}

export async function idbSet(key: string, value: unknown) {
  try {
    const db = await open();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  } catch { /* storage unavailable: degrade silently */ }
}

export interface QueuedOp { path: string; method: string; json?: unknown; at: number }
const QKEY = 'outbox';

export async function enqueue(op: Omit<QueuedOp, 'at'>) {
  const q = (await idbGet<QueuedOp[]>(QKEY)) ?? [];
  q.push({ ...op, at: Date.now() });
  await idbSet(QKEY, q);
}

export async function pending() {
  return ((await idbGet<QueuedOp[]>(QKEY)) ?? []).length;
}

/** Replays queued ops in order; stops at the first network failure. */
export async function flush(): Promise<number> {
  const q = (await idbGet<QueuedOp[]>(QKEY)) ?? [];
  let done = 0;
  for (const op of q) {
    try { await api(op.path, { method: op.method, json: op.json }); done++; }
    catch (e: any) { if (!e?.status) break; done++; /* server rejected: drop it */ }
  }
  await idbSet(QKEY, q.slice(done));
  return done;
}

/** Run a mutation now, or queue it if offline. Returns true if it was queued. */
export async function mutate(path: string, method: string, json?: unknown): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) { await enqueue({ path, method, json }); return true; }
  try { await api(path, { method, json }); return false; }
  catch (e: any) {
    if (!e?.status) { await enqueue({ path, method, json }); return true; }
    throw e;
  }
}
