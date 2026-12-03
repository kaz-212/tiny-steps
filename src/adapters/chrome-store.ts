import { browser } from 'wxt/browser';
import type { Store, VideoRecord } from '../controller/ports';

const KEY_PREFIX = 'video:';

/** Saves one record per Video in `browser.storage.local`. */
export function createChromeStore(): Store {
  return {
    async load(videoId) {
      const key = KEY_PREFIX + videoId;
      const stored = await browser.storage.local.get(key);
      return withLoops(stored[key]);
    },
    async save(record) {
      await browser.storage.local.set({ [KEY_PREFIX + record.videoId]: record });
    },
    async remove(videoId) {
      await browser.storage.local.remove(KEY_PREFIX + videoId);
    },
    async list() {
      const stored = await browser.storage.local.get(null);
      return Object.entries(stored)
        .filter(([key]) => key.startsWith(KEY_PREFIX))
        .map(([, record]) => withLoops(record)!);
    },
  };
}

type StoredRecord = Omit<VideoRecord, 'loops'> & { loops?: VideoRecord['loops'] };

/** Records saved before Loops existed have no `loops`. */
function withLoops(record: unknown): VideoRecord | undefined {
  const stored = record as StoredRecord | undefined;
  return stored && { ...stored, loops: stored.loops ?? [] };
}
