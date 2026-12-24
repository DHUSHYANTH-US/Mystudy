import { useSyncExternalStore } from 'react';
import { db } from './db';
import { supabase, isSupabaseConfigured } from './supabase';
import { flushQueue } from './notify';

/** Local table → Supabase table. Both phones converge on the same rows. */
const TABLES = {
  day_plans: 'daily_tests',
  test_items: 'test_items',
  pyq_questions: 'pyq_questions',
  offline_pdfs: 'offline_pdfs',
  mistake_vault: 'mistake_vault',
} as const;
type LocalName = keyof typeof TABLES;

export type SyncState = { status: 'local' | 'idle' | 'syncing' | 'offline' | 'error'; message: string; at?: string };

let state: SyncState = isSupabaseConfigured
  ? { status: 'idle', message: 'Not synced yet' }
  : { status: 'local', message: 'Demo mode · saved on this phone' };
const listeners = new Set<() => void>();
const setState = (s: SyncState) => {
  state = s;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const getState = () => state;
export const useSyncStatus = () => useSyncExternalStore(subscribe, getState);

let inFlight: Promise<void> | null = null;

/** Push local changes, upload media, then pull the other person's changes. Last-write-wins per row. */
export function syncNow(): Promise<void> {
  if (!supabase) return Promise.resolve();
  if (inFlight) return inFlight;
  if (!navigator.onLine) {
    setState({ status: 'offline', message: 'Offline · changes wait on this phone' });
    return Promise.resolve();
  }
  inFlight = (async () => {
    setState({ status: 'syncing', message: 'Syncing…' });
    try {
      const { data } = await supabase!.auth.getSession();
      if (!data.session) {
        setState({ status: 'idle', message: 'Sign in to sync' });
        return;
      }
      await uploadMedia();
      await push();
      await pull();
      await flushQueue();
      setState({ status: 'idle', message: 'All synced', at: new Date().toISOString() });
    } catch (e) {
      setState({ status: 'error', message: e instanceof Error ? e.message : 'Sync failed' });
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

async function uploadMedia() {
  const sb = supabase!;
  const nowStamp = () => new Date().toISOString();

  const items = await db.test_items.filter((i) => !!i.submitted_at && !i.photo_path && !i.deleted).toArray();
  for (const item of items) {
    const ph = await db.photos.get(item.id);
    if (!ph) continue;
    const path = `${item.date}/${item.id}-${Date.now()}.jpg`;
    const { error } = await sb.storage.from('answers').upload(path, ph.blob, { upsert: true, contentType: 'image/jpeg' });
    if (error) throw new Error(`photo upload: ${error.message}`);
    await db.photos.put({ ...ph, path });
    await db.test_items.update(item.id, { photo_path: path, dirty: 1, updated_at: nowStamp() });
  }

  const pdfs = await db.offline_pdfs.filter((p) => !p.storage_path && !p.deleted).toArray();
  for (const p of pdfs) {
    const blob = await db.pdf_blobs.get(p.id);
    if (!blob) continue;
    const path = `${p.id}.pdf`;
    const { error } = await sb.storage.from('pyq-pdfs').upload(path, blob.blob, { upsert: true, contentType: 'application/pdf' });
    if (error) throw new Error(`pdf upload: ${error.message}`);
    await db.offline_pdfs.update(p.id, { storage_path: path, dirty: 1, updated_at: nowStamp() });
  }
}

async function push() {
  const sb = supabase!;
  for (const [local, remote] of Object.entries(TABLES) as [LocalName, string][]) {
    const tbl = (db as any)[local];
    const dirty: any[] = await tbl.where('dirty').equals(1).toArray();
    for (let i = 0; i < dirty.length; i += 200) {
      const chunk = dirty.slice(i, i + 200).map(({ dirty: _d, ...rest }) => rest);
      const { error } = await sb.from(remote).upsert(chunk, { onConflict: 'id' });
      if (error) throw new Error(`${remote}: ${error.message}`);
    }
    for (const r of dirty) {
      const cur = await tbl.get(r.id);
      // only clear the flag if nobody edited the row while we were uploading
      if (cur && cur.updated_at === r.updated_at) await tbl.update(r.id, { dirty: 0 });
    }
  }
}

async function pull() {
  const sb = supabase!;
  for (const [local, remote] of Object.entries(TABLES) as [LocalName, string][]) {
    const tbl = (db as any)[local];
    const key = `cursor:${remote}`;
    let cursor: string = ((await db.meta.get(key))?.value as string) ?? '1970-01-01T00:00:00+00:00';
    for (;;) {
      const { data, error } = await sb
        .from(remote)
        .select('*')
        .gt('updated_at', cursor)
        .order('updated_at', { ascending: true })
        .limit(500);
      if (error) throw new Error(`${remote}: ${error.message}`);
      if (!data || data.length === 0) break;
      for (const row of data) {
        const cur = await tbl.get(row.id);
        if (cur?.dirty) continue; // our pending edit wins; it will be pushed next round
        await tbl.put({ ...row, dirty: 0 });
      }
      cursor = data[data.length - 1].updated_at;
      await db.meta.put({ key, value: cursor });
      if (data.length < 500) break;
    }
  }
}

/** Starts background sync: after edits, on reconnect, and every 45 s. */
export function startSync(): () => void {
  if (!supabase) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const kick = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), 1500);
  };
  const online = () => void syncNow();
  window.addEventListener('sslc:dirty', kick);
  window.addEventListener('online', online);
  const iv = setInterval(online, 45_000);
  return () => {
    clearTimeout(timer);
    clearInterval(iv);
    window.removeEventListener('sslc:dirty', kick);
    window.removeEventListener('online', online);
  };
}
