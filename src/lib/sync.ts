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
  requests: 'requests',
} as const;
type LocalName = keyof typeof TABLES;

export type SyncState = {
  status: 'local' | 'idle' | 'syncing' | 'offline' | 'error';
  message: string;
  /** photos still waiting to be uploaded from this phone */
  pendingMedia?: number;
  at?: string;
};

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
let again = false;

/**
 * Push local changes, upload media, then pull the other person's changes.
 * Last-write-wins per row.
 *
 * Design notes (why it is fast now):
 *  - the six tables are pulled in parallel, not one after another
 *  - `updated_at` is indexed server-side, so a pull is an index range scan
 *  - pagination uses a (updated_at, id) tie-break so rows sharing a timestamp
 *    can never be skipped (this used to silently swallow new tasks)
 *  - a failed photo/PDF upload no longer aborts the whole sync: text changes
 *    go up first, media is retried in the background
 *  - calling syncNow() while one is running queues exactly one more pass
 */
export function syncNow(): Promise<void> {
  if (!supabase) return Promise.resolve();
  if (inFlight) {
    again = true;
    return inFlight;
  }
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
      await push();
      await pull();
      const pendingMedia = await uploadMedia();
      await flushQueue();
      setState({
        status: 'idle',
        message: pendingMedia ? `Synced · ${pendingMedia} photo${pendingMedia > 1 ? 's' : ''} uploading` : 'All synced',
        pendingMedia,
        at: new Date().toISOString(),
      });
    } catch (e) {
      setState({ status: 'error', message: e instanceof Error ? e.message : 'Sync failed' });
    } finally {
      inFlight = null;
      if (again) {
        again = false;
        void syncNow();
      }
    }
  })();
  return inFlight;
}

/** Uploads every photo page that has no storage path yet. Returns how many are still pending. */
async function uploadMedia(): Promise<number> {
  const sb = supabase!;
  const nowStamp = () => new Date().toISOString();
  let pending = 0;

  const photos = await db.photos.filter((p) => !p.path).toArray();
  for (const ph of photos) {
    if (!navigator.onLine) {
      pending++;
      continue;
    }
    const itemId = ph.item_id;
    const item = await db.test_items.get(itemId);
    if (!item) {
      pending++;
      continue;
    }
    try {
      const safeId = ph.id.replace(/::/g, '-p'); // keep storage keys URL-safe
      const path = `${item.date}/${safeId}.jpg`;
      const { error } = await sb.storage.from('answers').upload(path, ph.blob, { upsert: true, contentType: 'image/jpeg' });
      if (error) throw new Error(error.message);
      await db.photos.update(ph.id, { path });
      const item2 = await db.test_items.get(itemId);
      if (item2) {
        const pages = [...new Set([...(item2.photo_paths ?? []), path])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        await db.test_items.update(itemId, { photo_paths: pages, photo_path: pages[0] ?? null, dirty: 1, updated_at: nowStamp() });
      }
    } catch {
      pending++;
    }
  }

  const pdfs = await db.offline_pdfs.filter((p) => !p.storage_path && !p.deleted).toArray();
  for (const p of pdfs) {
    const blob = await db.pdf_blobs.get(p.id);
    if (!blob) continue;
    if (!navigator.onLine) {
      pending++;
      continue;
    }
    try {
      const path = `${p.id}.pdf`;
      const { error } = await sb.storage.from('pyq-pdfs').upload(path, blob.blob, { upsert: true, contentType: 'application/pdf' });
      if (error) throw new Error(error.message);
      await db.offline_pdfs.update(p.id, { storage_path: path, dirty: 1, updated_at: nowStamp() });
    } catch {
      /* retried next round */
    }
  }
  if (pending) window.dispatchEvent(new Event('sslc:dirty'));
  return pending;
}

async function push() {
  const sb = supabase!;
  await Promise.all(
    (Object.entries(TABLES) as [LocalName, string][]).map(async ([local, remote]) => {
      const tbl = (db as any)[local];
      const dirty: any[] = await tbl.where('dirty').equals(1).toArray();
      for (let i = 0; i < dirty.length; i += 200) {
        const chunk = dirty.slice(i, i + 200).map(({ dirty: _d, ...rest }: any) => rest);
        const { error } = await sb.from(remote).upsert(chunk, { onConflict: 'id' });
        if (error) throw new Error(`${remote}: ${error.message}`);
      }
      for (const r of dirty) {
        const cur = await tbl.get(r.id);
        // only clear the flag if nobody edited the row while we were uploading
        if (cur && cur.updated_at === r.updated_at) await tbl.update(r.id, { dirty: 0 });
      }
    }),
  );
}

const EPOCH = new Date(0).toISOString();
const PAGE = 300;
/** Re-read this much before the cursor so rows that share a timestamp can never be missed. */
const OVERLAP_MS = 10_000;

async function pullTable(local: LocalName, remote: string) {
  const sb = supabase!;
  const tbl = (db as any)[local];
  const key = `cursor3:${remote}`;
  const stored: string = ((await db.meta.get(key))?.value as string) ?? EPOCH;
  const fromIso = new Date(Math.max(0, Date.parse(stored) - OVERLAP_MS)).toISOString();

  let offset = 0;
  let newest = stored;
  for (;;) {
    const { data, error } = await sb
      .from(remote)
      .select('*')
      .gte('updated_at', fromIso)
      .order('updated_at', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) throw new Error(`${remote}: ${error.message}`);
    if (!data || data.length === 0) break;

    for (const row of data) {
      if (row.updated_at > newest) newest = row.updated_at;
      const cur = await tbl.get(row.id);
      if (cur?.dirty) continue; // our pending edit wins; it will be pushed next round
      await tbl.put({ ...row, dirty: 0 });
    }

    offset += data.length;
    if (data.length < PAGE) break;
  }

  if (newest !== stored) await db.meta.put({ key, value: newest });
}

async function pull() {
  await Promise.all((Object.entries(TABLES) as [LocalName, string][]).map(([l, r]) => pullTable(l, r)));
}

/* ------------------------------------------------------------------ */
/* Realtime: the other phone's edits land in about a second            */
/* ------------------------------------------------------------------ */

let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

function startRealtime() {
  if (!supabase || channel) return;
  channel = supabase
    .channel('sslc-changes')
    .on('postgres_changes' as any, { event: '*', schema: 'public' }, () => {
      // Someone else changed something — pull just what we are missing.
      void (inFlight ? Promise.resolve() : syncNow());
    })
    .subscribe();
}

/** Starts background sync: after edits, on reconnect, on focus, and every 12 s while open. */
export function startSync(): () => void {
  if (!supabase) return () => {};

  let timer: ReturnType<typeof setTimeout> | undefined;
  const kick = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), 600);
  };
  const immediate = () => void syncNow();
  const onVisible = () => {
    if (document.visibilityState === 'visible') void syncNow();
  };

  window.addEventListener('sslc:dirty', kick);
  window.addEventListener('online', immediate);
  window.addEventListener('focus', immediate);
  document.addEventListener('visibilitychange', onVisible);

  startRealtime();
  const iv = window.setInterval(immediate, 12_000);

  return () => {
    clearTimeout(timer);
    clearInterval(iv);
    window.removeEventListener('sslc:dirty', kick);
    window.removeEventListener('online', immediate);
    window.removeEventListener('focus', immediate);
    document.removeEventListener('visibilitychange', onVisible);
    if (channel && supabase) {
      void supabase.removeChannel(channel);
      channel = null;
    }
  };
}
