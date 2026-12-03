import { browser } from 'wxt/browser';
import type { Store, VideoRecord } from '../controller/ports';

const KEY_PREFIX = 'video:';

/** Saves one record per Video in `browser.storage.local`. */
export function createChromeStore(): Store {
  return {
    async load(videoId) {
      const key = KEY_PREFIX + videoId;
      const stored = (await browser.storage.local.get(key))[key] as StoredRecord | undefined;
      return stored && fromStored(stored);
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
        .map(([, record]) => fromStored(record as StoredRecord));
    },
  };
}

type StoredRecord = Omit<VideoRecord, 'loops'> & { loops?: VideoRecord['loops'] };

/** A record as saved. Records saved before Loops existed have no `loops`. */
function fromStored(stored: StoredRecord): VideoRecord {
  return { ...stored, loops: stored.loops ?? [] };
}
