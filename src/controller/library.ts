import { formatAgo } from './format';
import { platformOf } from './video-id';
import type { VideoRecord } from './ports';

/** One Video in the Library. */
export interface LibraryEntry {
  videoId: string;
  /** The Video's title, or its address when the title isn't known. */
  title: string;
  /** The site it is on, e.g. "YouTube". */
  platform: string;
  markers: number;
  loops: number;
  /** When it was last opened, e.g. "3 days ago". */
  lastOpened: string;
  /** Where to open it: the address it was last opened at. */
  address: string;
  /** True for the Video on the page now. */
  current: boolean;
}

/**
 * The Library as the panel shows it: `loading` until the Store answers, `failed` if it couldn't be
 * read, else every Video with a Marker or Loop, most recently opened first.
 */
export type LibraryView = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; entries: LibraryEntry[] };

/** The Store written out as a file. The format is JSON so that an import can be added later. */
export interface LibraryExport {
  filename: string;
  json: string;
}

const EXPORT_FORMAT = 'tiny-steps-library';
const EXPORT_VERSION = 1;

function byLastOpened(records: VideoRecord[]): VideoRecord[] {
  return [...records].sort((a, b) => b.lastOpened - a.lastOpened);
}

/** The Library's entries: the records with a Marker or Loop, most recently opened first. */
export function libraryEntries(records: VideoRecord[], { now, currentVideoId }: { now: number; currentVideoId: string | null }): LibraryEntry[] {
  return byLastOpened(records)
    .filter((record) => record.markers.length + record.loops.length > 0)
    .map((record) => ({
      videoId: record.videoId,
      title: record.title ?? record.address,
      platform: platformOf(record.videoId),
      markers: record.markers.length,
      loops: record.loops.length,
      lastOpened: formatAgo(record.lastOpened, now),
      address: record.address,
      current: record.videoId === currentVideoId,
    }));
}

/** Every record, most recently opened first, as a file named after the day. */
export function exportFile(records: VideoRecord[], now: number): LibraryExport {
  const exportedAt = new Date(now).toISOString();
  return {
    filename: `tiny-steps-library-${exportedAt.slice(0, 10)}.json`,
    json: JSON.stringify({ format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt, videos: byLastOpened(records) }, null, 2),
  };
}
