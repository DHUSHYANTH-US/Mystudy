import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type PhotoRow } from './lib/db';
import { supabase } from './lib/supabase';
import type { DayPlan, MistakeEntry, RequestRow, TestItem } from './lib/types';

/** Ticks every 30 s so date/grace status stays fresh while the app is open. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(i);
  }, [intervalMs]);
  return now;
}

/** Every page of an answer: local blobs first, then signed URLs for pages from the other phone. */
export function usePhotoSrcs(itemId?: string, paths?: string[] | null): string[] {
  const pages: PhotoRow[] =
    useLiveQuery(
      () => (itemId ? db.photos.where('item_id').equals(itemId).toArray() : Promise.resolve([] as PhotoRow[])),
      [itemId],
      [] as PhotoRow[],
    ) ?? [];
  const [localUrls, setLocalUrls] = useState<string[]>([]);
  const [remoteUrls, setRemoteUrls] = useState<string[]>([]);

  const sorted = [...(pages ?? [])].sort((a, b) => a.id.localeCompare(b.id));
  const sig = sorted.map((p) => `${p.id}:${p.path ?? ''}`).join('|');

  useEffect(() => {
    const urls = sorted.map((p) => URL.createObjectURL(p.blob));
    setLocalUrls(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const uploadedHere = sorted.map((p) => p.path).filter(Boolean) as string[];
  const missing = (paths ?? []).filter((p) => !uploadedHere.includes(p));
  const missingSig = missing.join('|');

  useEffect(() => {
    setRemoteUrls([]);
    if (!missing.length || !supabase) return;
    let alive = true;
    void Promise.all(missing.map((p) => supabase!.storage.from('answers').createSignedUrl(p, 3600))).then((res) => {
      if (!alive) return;
      setRemoteUrls(res.map((r) => r.data?.signedUrl).filter(Boolean) as string[]);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingSig]);

  const all = [...localUrls, ...remoteUrls];
  return all.length ? all : missing;
}

/** First page only (kept for simple previews). */
export function usePhotoSrc(itemId?: string, photoPath?: string | null): string | undefined {
  const paths = usePhotoSrcs(itemId, photoPath ? [photoPath] : []);
  return paths[0];
}

export function useAllData() {
  const days = useLiveQuery(() => db.day_plans.toArray(), [], [] as DayPlan[]);
  const items = useLiveQuery(() => db.test_items.filter((i) => !i.deleted).toArray(), [], [] as TestItem[]);
  const mistakes = useLiveQuery(() => db.mistake_vault.filter((m) => !m.deleted).toArray(), [], [] as MistakeEntry[]);
  const requests = useLiveQuery(() => db.requests.filter((r) => !r.deleted).toArray(), [], [] as RequestRow[]);
  return { days, items, mistakes, requests };
}
