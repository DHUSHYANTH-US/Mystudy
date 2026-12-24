import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './lib/db';
import { supabase } from './lib/supabase';
import type { DayPlan, TestItem } from './lib/types';

/** Ticks every 30 s so date/grace status stays fresh while the app is open. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(i);
  }, [intervalMs]);
  return now;
}

/** Local blob if on this phone, otherwise a signed Supabase Storage URL. */
export function usePhotoSrc(itemId?: string, photoPath?: string | null): string | undefined {
  const local = useLiveQuery(() => (itemId ? db.photos.get(itemId) : undefined), [itemId]);
  const blob = local?.blob;
  const [localUrl, setLocalUrl] = useState<string>();
  const [remoteUrl, setRemoteUrl] = useState<string>();

  useEffect(() => {
    if (!blob) {
      setLocalUrl(undefined);
      return;
    }
    const u = URL.createObjectURL(blob);
    setLocalUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  useEffect(() => {
    setRemoteUrl(undefined);
    if (blob || !photoPath || !supabase) return;
    let alive = true;
    supabase.storage
      .from('answers')
      .createSignedUrl(photoPath, 3600)
      .then(({ data }) => {
        if (alive && data) setRemoteUrl(data.signedUrl);
      });
    return () => {
      alive = false;
    };
  }, [blob, photoPath]);

  return localUrl ?? remoteUrl;
}

export function useAllData() {
  const days = useLiveQuery(() => db.day_plans.toArray(), [], [] as DayPlan[]);
  const items = useLiveQuery(() => db.test_items.filter((i) => !i.deleted).toArray(), [], [] as TestItem[]);
  return { days, items };
}
