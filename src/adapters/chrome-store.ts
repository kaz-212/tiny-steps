import { browser } from 'wxt/browser';
import type { Store, VideoRecord } from '../controller/ports';

const KEY_PREFIX = 'video:';

/** Saves one record per Video in `browser.storage.local`. */
export function createChromeStore(): Store {
  return {
    async load(videoId) {
      const key = KEY_PREFIX + videoId;
      const stored = await browser.storage.local.get(key);
      const record = stored[key] as (Omit<VideoRecord, 'loops'> & { loops?: VideoRecord['loops'] }) | undefined;
      // Records saved before Loops existed have no `loops`.
      return record && { ...record, loops: record.loops ?? [] };
    },
    async save(record) {
      await browser.storage.local.set({ [KEY_PREFIX + record.videoId]: record });
    },
  };
}
