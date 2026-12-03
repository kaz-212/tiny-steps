import { browser } from 'wxt/browser';
import type { Point } from '../ui/panel-position';

/** Where the musician put the panel on one site. Not part of any Video's record. */
export interface PanelPositionStore {
  /** The saved position, or null if there is none (or it can't be read). */
  load(): Promise<Point | null>;
  save(position: Point): Promise<void>;
  clear(): Promise<void>;
}

/** Keeps one position per site in `browser.storage.local`, under a key that is never a Video's. */
export function createChromePanelPositionStore(site: string): PanelPositionStore {
  const key = `panelPosition:${site}`;
  // Storage calls reject once the extension has been reloaded under a page; the panel then just stays automatic.
  return {
    async load() {
      try {
        const stored: unknown = (await browser.storage.local.get(key))[key];
        return isPoint(stored) ? { left: stored.left, top: stored.top } : null;
      } catch {
        return null;
      }
    },
    async save(position) {
      await browser.storage.local.set({ [key]: position }).catch(() => {});
    },
    async clear() {
      await browser.storage.local.remove(key).catch(() => {});
    },
  };
}

function isPoint(value: unknown): value is Point {
  const point = value as Partial<Point> | null;
  return typeof point?.left === 'number' && typeof point.top === 'number' && Number.isFinite(point.left) && Number.isFinite(point.top);
}
