import { SUBJECTS, type DayPlan, type MistakeEntry, type Subject, type TestItem } from './types';
import { dayEndMs, morningGraceMs } from './time';
import { effectiveStatus } from './status';

/**
 * Trophy points — the reward / penalty engine.
 *
 * Rules (all derived from synced rows, so both phones agree without extra tables):
 *   +10  per mark the mentor awards                (a 5-mark question scored 4/5 = 40)
 *   +8   full marks bonus
 *   +4   uploaded before 6:00 PM IST (not in morning grace)
 *   -6   sent back for redo
 *   -15  missed: skipped, or not finished inside the 8:00 AM grace window
 *   +6   each 1-3-7 revision completed (mistake vault)
 *   +5   per day of the current streak
 */
export const POINTS = {
  perMark: 10,
  fullMarks: 8,
  earlyUpload: 4,
  redo: -6,
  missed: -15,
  revision: 6,
  streakDay: 5,
} as const;

export interface SubjectTally {
  subject: Subject;
  points: number;
  scored: number;
  max: number;
  tasks: number;
}

export interface Trophies {
  total: number;
  earned: number;
  penalty: number;
  markPoints: number;
  bonusPoints: number;
  revisionPoints: number;
  streakBonus: number;
  bySubject: SubjectTally[];
  level: Level;
  next: Level | null;
  progress: number; // 0..1 toward the next level
}

export interface Level {
  name: string;
  emoji: string;
  at: number;
}

export const LEVELS: Level[] = [
  { name: 'Starter', emoji: '🌱', at: 0 },
  { name: 'Bronze', emoji: '🥉', at: 150 },
  { name: 'Silver', emoji: '🥈', at: 400 },
  { name: 'Gold', emoji: '🥇', at: 800 },
  { name: 'Platinum', emoji: '🏆', at: 1400 },
  { name: 'Diamond', emoji: '💎', at: 2200 },
];

/** 6:00 PM IST on the task's own day. */
function earlyCutoffMs(date: string): number {
  const end = dayEndMs(date);
  return end - 6 * 3600 * 1000;
}

export function pointsForItem(item: TestItem, nowMs: number = Date.now()): number {
  const st = effectiveStatus(item, nowMs);
  if (st === 'skipped') return POINTS.missed;
  if (st === 'redo') return POINTS.redo;
  let pts = 0;
  if (typeof item.score === 'number') {
    pts += item.score * POINTS.perMark;
    if (item.score === item.max_marks) pts += POINTS.fullMarks;
  }
  if (item.submitted_at) {
    const at = Date.parse(item.submitted_at);
    if (at <= earlyCutoffMs(item.date)) pts += POINTS.earlyUpload;
    if (at > dayEndMs(item.date) && at <= morningGraceMs(item.date)) pts -= 2; // morning grace: small cost
  }
  return pts;
}

export function computeTrophies(
  items: TestItem[],
  days: DayPlan[],
  mistakes: MistakeEntry[],
  streak: number,
  nowMs: number = Date.now(),
): Trophies {
  const tally = new Map<Subject, SubjectTally>();
  for (const s of SUBJECTS) tally.set(s, { subject: s, points: 0, scored: 0, max: 0, tasks: 0 });

  let markPoints = 0;
  let bonusPoints = 0;
  let penalty = 0;

  for (const item of items) {
    if (item.deleted) continue;
    const t = tally.get(item.subject as Subject);
    const st = effectiveStatus(item, nowMs);

    if (st === 'skipped') {
      penalty += POINTS.missed;
      if (t) t.points += POINTS.missed;
      continue;
    }
    if (st === 'redo') {
      penalty += POINTS.redo;
      if (t) t.points += POINTS.redo;
      continue;
    }

    if (typeof item.score === 'number') {
      const base = item.score * POINTS.perMark;
      markPoints += base;
      if (t) {
        t.points += base;
        t.scored += item.score;
        t.max += item.max_marks;
        t.tasks += 1;
      }
      if (item.score === item.max_marks) {
        bonusPoints += POINTS.fullMarks;
        if (t) t.points += POINTS.fullMarks;
      }
    }

    if (item.submitted_at) {
      const at = Date.parse(item.submitted_at);
      if (at <= earlyCutoffMs(item.date)) {
        bonusPoints += POINTS.earlyUpload;
        if (t) t.points += POINTS.earlyUpload;
      }
      if (at > dayEndMs(item.date) && at <= morningGraceMs(item.date)) {
        penalty += 2;
        if (t) t.points -= 2;
      }
    }
  }

  const revisionPoints = mistakes.filter((m) => !m.deleted && m.resolved).length * POINTS.revision;
  const streakBonus = Math.max(0, streak) * POINTS.streakDay;
  const earned = markPoints + bonusPoints + revisionPoints + streakBonus;
  const total = Math.max(0, earned + penalty);

  const level = [...LEVELS].reverse().find((l) => total >= l.at) ?? LEVELS[0];
  const next = LEVELS.find((l) => l.at > total) ?? null;
  const span = next ? next.at - level.at : 1;
  const progress = next ? Math.min(1, Math.max(0, (total - level.at) / span)) : 1;

  return {
    total,
    earned,
    penalty,
    markPoints,
    bonusPoints,
    revisionPoints,
    streakBonus,
    bySubject: SUBJECTS.map((s) => tally.get(s)!),
    level,
    next,
    progress,
  };
}

/** Small "+45" / "-15" badge text for a task card. */
export function deltaLabel(item: TestItem, nowMs: number = Date.now()): string | null {
  const st = effectiveStatus(item, nowMs);
  if (st !== 'skipped' && st !== 'redo' && typeof item.score !== 'number' && !item.submitted_at) return null;
  const p = pointsForItem(item, nowMs);
  if (p === 0) return null;
  return `${p > 0 ? '+' : ''}${p} pts`;
}
