/** Formats a moment in seconds as m:ss.t (tenths, rounded down), e.g. 72.46 → "1:12.4". */
export function formatMoment(seconds: number): string {
  const tenths = Math.floor(Math.max(0, seconds) * 10 + 1e-9);
  const minutes = Math.floor(tenths / 600);
  const rest = tenths % 600;
  const wholeSeconds = Math.floor(rest / 10);
  return `${minutes}:${String(wholeSeconds).padStart(2, '0')}.${rest % 10}`;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const RELATIVE_DAYS = 30;

function counted(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}

/** Says when something happened: "just now", "5 min ago", "3 hours ago", "2 days ago", then the date (UTC) after a month. */
export function formatAgo(thenMs: number, nowMs: number): string {
  const elapsed = Math.max(0, nowMs - thenMs);
  if (elapsed < MINUTE_MS) return 'just now';
  if (elapsed < HOUR_MS) return `${Math.floor(elapsed / MINUTE_MS)} min ago`;
  if (elapsed < DAY_MS) return counted(Math.floor(elapsed / HOUR_MS), 'hour');
  if (elapsed < RELATIVE_DAYS * DAY_MS) return counted(Math.floor(elapsed / DAY_MS), 'day');
  return new Date(thenMs).toISOString().slice(0, 10);
}
