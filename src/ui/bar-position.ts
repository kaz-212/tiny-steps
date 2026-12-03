/** How near a click must be to a Marker's tick, in pixels, to land exactly on that Marker. */
export const SNAP_PIXELS = 6;

export interface BarPosition {
  /** Pixels from the bar's left edge. */
  x: number;
  /** The bar's width in pixels. */
  width: number;
  /** The Video's length in seconds. */
  length: number;
  markers: { moment: number }[];
  /** Whether to snap to a Marker tick within `SNAP_PIXELS`. On if omitted. */
  snap?: boolean;
}

/** The moment under a position on the Practice Bar. The Practice Controller then clamps and applies it. */
export function momentAtPosition({ x, width, length, markers, snap = true }: BarPosition): number {
  if (width <= 0 || length <= 0) return 0;
  const pixelsPerSecond = width / length;
  if (snap) {
    let nearest: { moment: number; distance: number } | null = null;
    for (const { moment } of markers) {
      const distance = Math.abs(moment * pixelsPerSecond - x);
      if (distance <= SNAP_PIXELS && (!nearest || distance < nearest.distance)) nearest = { moment, distance };
    }
    if (nearest) return nearest.moment;
  }
  return Math.min(length, Math.max(0, x / pixelsPerSecond));
}
