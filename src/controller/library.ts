import { formatAgo } from './format';
import { platformOf } from './video-id';
import type { Clock, Loop, Marker, Store, VideoRecord } from './ports';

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
function libraryEntries(records: VideoRecord[], { now, currentVideoId }: { now: number; currentVideoId: string | null }): LibraryEntry[] {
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
function buildExportFile(records: VideoRecord[], now: number): LibraryExport {
  const exportedAt = new Date(now).toISOString();
  return {
    filename: `tiny-steps-library-${exportedAt.slice(0, 10)}.json`,
    json: JSON.stringify({ format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt, videos: byLastOpened(records) }, null, 2),
  };
}

/** What the Library holds for the current Video. */
export interface SavedItems {
  markers: Marker[];
  loops: Loop[];
}

/** The Video the Library is told is current. */
export interface CurrentVideo {
  videoId: string;
  /** The address the Video is open at now. */
  address: string;
  /** Reads the Video's title from the page, if it can; called when saving, once the page has settled. */
  title?: () => string | undefined;
}

/** What went wrong with the Store: loading the current Video, saving it, removing a Video, or reading the list. */
export type LibraryFailure = 'load' | 'save' | 'remove' | 'list';

/** What the Library tells the controller. */
export type LibraryReport =
  | { type: 'failed'; failure: LibraryFailure }
  /** The current Video's Markers and Loops are gone from the Library (it changed, was removed or the tool went off), so whatever hangs on them must go too. */
  | { type: 'dropped' };

export interface LibraryDeps {
  store: Store;
  clock: Clock;
  report(report: LibraryReport): void;
}

/**
 * The Library: the only thing that talks to the Store. It holds the current Video's Markers and Loops,
 * keeps the Store's writes in order, and keeps the list the panel shows.
 */
export interface Library {
  /**
   * Tells it which Video is current, or none (also while the tool is off, which keeps the Store
   * untouched). A different Video drops the last one's Markers and Loops and loads the new one's;
   * the same Video just updates its address and title. Resolves once the load has finished.
   */
  setVideo(video: CurrentVideo | null): Promise<void>;
  /** The current Video's Markers, in the order they were added. Empty until they have loaded. */
  markers(): Marker[];
  /** The current Video's Loops, in the order they were made. Empty until they have loaded. */
  loops(): Loop[];
  /**
   * Replaces the current Video's Markers and Loops with what `update` makes of them, and saves.
   * A Video left with none leaves the Library. Does nothing before they have loaded.
   */
  change(update: (saved: SavedItems) => SavedItems): void;
  /**
   * Runs `action` once the current Video's Markers and Loops have loaded, so a change can't
   * overwrite them. Runs at once if they are loaded already. If the load failed, reports that instead;
   * if the Video changed while waiting, or there is none, drops it.
   */
  whenLoaded(action: () => void): void;
  /** Says whether the panel is showing the list. While it is, the list is kept up to date; otherwise the Store isn't read for it. */
  wantList(wanted: boolean): void;
  /** The list for the panel; null while it isn't wanted. */
  view(): LibraryView | null;
  /**
   * Takes a Video out of the Library, with its Markers and Loops. Works for any Video, the current
   * one included. If the Store can't remove it, reports that and brings the current Video's Markers and Loops back.
   */
  removeVideo(videoId: string): void;
  /** Every record as a file, with how many Videos are in it; undefined if the Store is empty. Rejects if the Store can't be read. */
  exportFile(): Promise<{ file: LibraryExport; videos: number } | undefined>;
}

export function createLibrary({ store, clock, report }: LibraryDeps): Library {
  let video: CurrentVideo | null = null;
  let markers: Marker[] = [];
  let loops: Loop[] = [];
  /** "idle" while there is no Video; so a switched-off tool never touches the Store. */
  let loadState: 'idle' | 'loading' | 'loaded' | 'failed' = 'idle';
  let loading: Promise<void> = Promise.resolve();
  /** Changes whenever a load starts or is abandoned, so a late answer can tell it is out of date. */
  let loadToken = 0;
  /** The title already saved for the current Video, kept when only refreshing when it was opened. */
  let savedTitle: string | null = null;
  let listWanted = false;
  /** The records behind the panel's list. */
  let list: { state: 'loading' } | { state: 'failed' } | { state: 'ready'; records: VideoRecord[] } | null = null;
  /** Changes whenever the list is read or dropped, so a late answer can tell it is out of date. */
  let listToken = 0;
  /** The Store writes, one after another, so they land in the order they were made. Never rejects. */
  let writes: Promise<void> = Promise.resolve();

  /** Runs a Store write once the earlier ones have finished, whether they worked or not. */
  function write(operation: () => Promise<void>): Promise<void> {
    const written = writes.then(operation);
    writes = written.catch(() => {});
    return written;
  }

  /** Reads every record once the writes made so far have landed. */
  function listRecords(): Promise<VideoRecord[]> {
    return writes.then(() => store.list());
  }

  /** Reads the list from the Store. Keeps showing what it has meanwhile, so the list doesn't flicker. */
  function refreshList() {
    if (!listWanted) return;
    const token = ++listToken;
    listRecords().then(
      (records) => {
        if (token === listToken) list = { state: 'ready', records };
      },
      () => {
        if (token !== listToken) return;
        list = { state: 'failed' };
        report({ type: 'failed', failure: 'list' });
      },
    );
  }

  /**
   * `freshTitle` re-reads the title from the page. Skip it when the page may not have caught up
   * with the address yet (just after navigating), keeping the title already saved.
   */
  function saveRecord({ freshTitle }: { freshTitle: boolean }) {
    if (!video) return;
    if (freshTitle) savedTitle = video.title?.() ?? savedTitle;
    // A Video with nothing left leaves the Library: its record goes, not just its Markers and Loops.
    const empty = markers.length === 0 && loops.length === 0;
    const { videoId, address } = video;
    const record = { videoId, address, title: savedTitle, lastOpened: clock.now(), markers, loops };
    write(() => (empty ? store.remove(videoId) : store.save(record)))
      .catch(() => report({ type: 'failed', failure: 'save' }))
      .finally(refreshList);
  }

  /** Forgets the current Video's Markers and Loops and abandons any load in flight. */
  function drop() {
    loadToken++;
    markers = [];
    loops = [];
    loadState = 'idle';
    loading = Promise.resolve();
    savedTitle = null;
    report({ type: 'dropped' });
  }

  /** Reads the current Video's saved Markers and Loops. Resolves when the Store has answered. */
  function load(): Promise<void> {
    if (!video) return Promise.resolve();
    const token = ++loadToken;
    const { videoId } = video;
    loadState = 'loading';
    loading = (async () => {
      let record;
      try {
        record = await store.load(videoId);
      } catch {
        if (token === loadToken) loadState = 'failed';
        return;
      }
      // The musician may have switched off or moved on while the Store was answering.
      if (token !== loadToken) return;
      markers = record?.markers ?? [];
      loops = record?.loops ?? [];
      loadState = 'loaded';
      savedTitle = record?.title ?? null;
      // Opening a practised Video counts as opening it.
      if (record) saveRecord({ freshTitle: false });
    })();
    return loading;
  }

  return {
    setVideo(next) {
      if (next?.videoId === video?.videoId) {
        // The same Video: only where it is open now, and how to read its title, may have changed.
        video = next;
        return Promise.resolve();
      }
      drop();
      video = next;
      return load();
    },
    markers: () => markers,
    loops: () => loops,
    change(update) {
      if (!video || loadState !== 'loaded') return;
      ({ markers, loops } = update({ markers, loops }));
      saveRecord({ freshTitle: true });
    },
    whenLoaded(action) {
      const run = () => {
        if (loadState === 'failed') report({ type: 'failed', failure: 'load' });
        else if (loadState === 'loaded') action();
      };
      if (loadState !== 'loading') return run();
      const token = loadToken;
      loading = loading.then(() => {
        if (token === loadToken) run();
      });
    },
    wantList(wanted) {
      if (wanted === listWanted) return;
      listWanted = wanted;
      listToken++;
      list = wanted ? { state: 'loading' } : null;
      refreshList();
    },
    view() {
      if (list?.state !== 'ready') return list;
      return { state: 'ready', entries: libraryEntries(list.records, { now: clock.now(), currentVideoId: video?.videoId ?? null }) };
    },
    removeVideo(removedId) {
      if (removedId === video?.videoId) {
        drop();
        // Nothing is saved for it now, so it is as good as loaded: a new Marker starts it afresh.
        loadState = 'loaded';
      }
      // The row goes at once; the refresh below puts it back if the Store could not remove it.
      if (list?.state === 'ready') list = { state: 'ready', records: list.records.filter((record) => record.videoId !== removedId) };
      write(() => store.remove(removedId))
        .catch(() => {
          report({ type: 'failed', failure: 'remove' });
          // The Library let go of the Video's Markers and Loops, but the Store still has them: read them back, so the two match.
          return writes.then(() => {
            if (removedId !== video?.videoId) return;
            drop();
            return load();
          });
        })
        .finally(refreshList);
    },
    async exportFile() {
      const records = await listRecords();
      if (records.length === 0) return undefined;
      return { file: buildExportFile(records, clock.now()), videos: records.length };
    },
  };
}
