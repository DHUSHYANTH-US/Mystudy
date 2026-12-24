// All calendar math is done in Asia/Kolkata (IST = UTC+05:30, no DST).
export const TZ = 'Asia/Kolkata';
const IST_OFFSET_MS = 5.5 * 3600 * 1000;
const DAY_MS = 86_400_000;
const GRACE_HOUR = 8; // 08:00 IST next morning

/** Today's calendar date in IST as YYYY-MM-DD */
export function todayIST(now: Date = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** UTC ms of 00:00 IST on the given date */
export function dayStartMs(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d) - IST_OFFSET_MS;
}

/** UTC ms of midnight IST that closes the day */
export function dayEndMs(ymd: string): number {
  return dayStartMs(ymd) + DAY_MS;
}

/** UTC ms of 08:00 IST on the following day: the morning grace deadline */
export function morningGraceMs(ymd: string): number {
  return dayEndMs(ymd) + GRACE_HOUR * 3600 * 1000;
}

export const morningGraceISO = (ymd: string) => new Date(morningGraceMs(ymd)).toISOString();

export function fmtTimeIST(iso: string | number | Date): string {
  return new Date(iso).toLocaleTimeString('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true });
}

export function fmtDateIST(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
}

export function fmtDayShort(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short' });
}
