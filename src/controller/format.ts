/** Formats a moment in seconds as m:ss.t (tenths, rounded down), e.g. 72.46 → "1:12.4". */
export function formatMoment(seconds: number): string {
  const tenths = Math.floor(Math.max(0, seconds) * 10 + 1e-9);
  const minutes = Math.floor(tenths / 600);
  const rest = tenths % 600;
  const wholeSeconds = Math.floor(rest / 10);
  return `${minutes}:${String(wholeSeconds).padStart(2, '0')}.${rest % 10}`;
}
