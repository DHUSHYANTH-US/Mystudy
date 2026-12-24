import { MAIN_SLOTS, type DayPlan, type DayType, type ItemStatus, type TestItem } from './types';
import { addDays, dayEndMs, morningGraceMs } from './time';

/**
 * Derives the visible status of one test item.
 *  - uploaded before midnight IST            -> done
 *  - uploaded between midnight and 08:00 IST -> done_morning_grace
 *  - chose "Need morning time"               -> until_8am (until grace_deadline), then skipped
 *  - left unfinished past midnight            -> until_8am, then skipped (reason: missed_deadline)
 */
export function effectiveStatus(item: TestItem, nowMs: number = Date.now()): ItemStatus {
  if (item.redo) return 'redo';
  if (item.submitted_at) {
    return Date.parse(item.submitted_at) < dayEndMs(item.date) ? 'done' : 'done_morning_grace';
  }
  if (item.skip_reason) {
    const deadline = item.grace_deadline ? Date.parse(item.grace_deadline) : 0;
    return item.skip_reason === 'need_morning_time' && nowMs < deadline ? 'until_8am' : 'skipped';
  }
  if (nowMs < dayEndMs(item.date)) return 'pending';
  return nowMs < morningGraceMs(item.date) ? 'until_8am' : 'skipped';
}

export const isUploadable = (s: ItemStatus) => s === 'pending' || s === 'until_8am' || s === 'redo';
export const isSatisfied = (s: ItemStatus) => s === 'done' || s === 'done_morning_grace';

export const reasonOf = (item: TestItem) => item.skip_reason ?? 'missed_deadline';

export type DayOutcome = 'rest' | 'empty' | 'open' | 'done' | 'missed';

/** Outcome of one IST day, used for streak + weekly grid. */
export function dayOutcome(dayType: DayType, items: TestItem[], nowMs: number): DayOutcome {
  if (dayType === 'rest_day') return 'rest';
  const main = items.filter((i) => (MAIN_SLOTS as readonly string[]).includes(i.slot));
  if (main.length === 0) return 'empty';
  const statuses = main.map((i) => effectiveStatus(i, nowMs));
  if (statuses.some((s) => s === 'pending' || s === 'until_8am')) return 'open';
  return statuses.every(isSatisfied) ? 'done' : 'missed';
}

/**
 * Streak rules (IST):
 *  - a day with all assigned Q1–Q4 done (incl. morning grace) adds +1
 *  - a rest day freezes the counter (neutral)
 *  - a day still inside its grace window is neutral (not yet broken)
 *  - any other day with a miss breaks the streak
 */
export function computeStreak(today: string, days: DayPlan[], items: TestItem[], nowMs: number = Date.now()): number {
  const types = new Map(days.map((d) => [d.date, d.day_type as DayType]));
  const byDate = groupByDate(items);
  let streak = 0;
  let d = today;
  for (let i = 0; i < 366; i++) {
    const o = dayOutcome(types.get(d) ?? 'normal', byDate.get(d) ?? [], nowMs);
    if (o === 'done') streak++;
    else if (o === 'missed') break;
    d = addDays(d, -1);
  }
  return streak;
}

export function weekGrid(today: string, days: DayPlan[], items: TestItem[], nowMs: number = Date.now()) {
  const types = new Map(days.map((d) => [d.date, d.day_type as DayType]));
  const byDate = groupByDate(items);
  return Array.from({ length: 7 }, (_, k) => {
    const date = addDays(today, k - 6);
    const dayType = types.get(date) ?? 'normal';
    return { date, dayType, outcome: dayOutcome(dayType, byDate.get(date) ?? [], nowMs) };
  });
}

export function marksInRange(items: TestItem[], from: string, to: string): number {
  return items
    .filter((i) => i.date >= from && i.date <= to && typeof i.score === 'number')
    .reduce((sum, i) => sum + (i.score ?? 0), 0);
}

export function skipSummary(items: TestItem[], from: string, to: string, nowMs: number = Date.now()): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of items) {
    if (i.date < from || i.date > to) continue;
    if (effectiveStatus(i, nowMs) !== 'skipped') continue;
    const r = reasonOf(i);
    out[r] = (out[r] ?? 0) + 1;
  }
  return out;
}

export function chapterAccuracy(items: TestItem[]): { chapter: string; score: number; max: number; pct: number }[] {
  const map = new Map<string, { score: number; max: number }>();
  for (const i of items) {
    if (typeof i.score !== 'number') continue;
    const key = i.chapter || i.subject;
    const cur = map.get(key) ?? { score: 0, max: 0 };
    cur.score += i.score;
    cur.max += i.max_marks;
    map.set(key, cur);
  }
  return [...map.entries()]
    .map(([chapter, v]) => ({ chapter, ...v, pct: v.max ? Math.round((v.score / v.max) * 100) : 0 }))
    .sort((a, b) => a.pct - b.pct);
}

function groupByDate(items: TestItem[]) {
  const m = new Map<string, TestItem[]>();
  for (const i of items) {
    if (i.deleted) continue;
    const arr = m.get(i.date) ?? [];
    arr.push(i);
    m.set(i.date, arr);
  }
  return m;
}
