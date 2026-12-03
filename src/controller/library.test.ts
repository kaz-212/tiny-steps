import { beforeEach, describe, expect, it } from 'vitest';
import { FakeClock, FakeStore } from './fakes';
import { createLibrary, type Library, type LibraryReport } from './library';
import type { Loop, Marker, VideoRecord } from './ports';

const VIDEO = 'youtube:dQw4w9WgXcQ';
const VIDEO_ADDRESS = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const OTHER = 'youtube:abcdefghijk';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Lets pending Store reads and writes finish. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve));

const marker = (id: string, moment = 1): Marker => ({ id, name: `Marker ${id}`, moment });
const loop = (id: string, start = 1, end = 2): Loop => ({ id, name: `Loop ${id}`, start, end });

/** A record as the Store would hold it. */
const record = (overrides: Partial<VideoRecord> & { videoId: string }): VideoRecord => ({
  address: `https://www.youtube.com/watch?v=${overrides.videoId.replace('youtube:', '')}`,
  title: null,
  lastOpened: 0,
  markers: [marker('a')],
  loops: [],
  ...overrides,
});

describe('Library', () => {
  let store: FakeStore;
  let clock: FakeClock;
  let library: Library;
  let reports: LibraryReport[];

  beforeEach(() => {
    store = new FakeStore();
    clock = new FakeClock();
    reports = [];
    library = createLibrary({ store, clock, report: (report) => reports.push(report) });
  });

  const keep = (...records: VideoRecord[]) => records.forEach((each) => store.records.set(each.videoId, each));
  const failures = () => reports.flatMap((report) => (report.type === 'failed' ? [report.failure] : []));
  const dropped = () => reports.filter((report) => report.type === 'dropped').length;
  const current = (videoId = VIDEO, title?: () => string | undefined) => ({
    videoId,
    address: `https://www.youtube.com/watch?v=${videoId.replace('youtube:', '')}`,
    title,
  });
  const addMarker = (added: Marker) => library.change((saved) => ({ ...saved, markers: [...saved.markers, added] }));
  const addLoop = (added: Loop) => library.change((saved) => ({ ...saved, loops: [...saved.loops, added] }));
  /** Lets held Store writes through one at a time, newest first, so writes sent out of order would show. */
  const releaseWrites = async () => {
    await settle();
    while (store.heldWrites.length) {
      store.heldWrites.pop()!();
      await settle();
    }
  };
  /** Makes the next `store.load` of `videoId` wait until the returned function is called. */
  const holdLoad = (videoId: string) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const originalLoad = store.load.bind(store);
    store.load = async (id) => {
      if (id === videoId) await gate;
      return originalLoad(id);
    };
    return release;
  };
  const entries = () => {
    const view = library.view();
    if (view?.state !== 'ready') throw new Error(`The list is ${view?.state ?? 'not wanted'}`);
    return view.entries;
  };
  const wantListed = async () => {
    library.wantList(true);
    await settle();
  };

  describe('loading the current Video', () => {
    it("holds the Video's saved Markers and Loops once loaded", async () => {
      keep(record({ videoId: VIDEO, markers: [marker('a'), marker('b', 5)], loops: [loop('c')] }));

      await library.setVideo(current());

      expect(library.markers().map((each) => each.id)).toEqual(['a', 'b']);
      expect(library.loops().map((each) => each.id)).toEqual(['c']);
    });

    it('holds none for a Video that has no record', async () => {
      await library.setVideo(current());

      expect(library.markers()).toEqual([]);
      expect(library.loops()).toEqual([]);
    });

    it('leaves the Store alone while there is no Video', async () => {
      await library.setVideo(null);
      library.whenLoaded(() => {});
      library.change((saved) => saved);
      await settle();

      expect([store.loads, store.saves, store.lists]).toEqual([0, 0, 0]);
    });

    it('drops the old Video before loading a different one', async () => {
      keep(record({ videoId: VIDEO }), record({ videoId: OTHER, markers: [marker('z')] }));
      await library.setVideo(current(VIDEO));
      expect(dropped()).toBe(1);

      await library.setVideo(current(OTHER));

      expect(dropped()).toBe(2);
      expect(library.markers().map((each) => each.id)).toEqual(['z']);
    });

    it('drops everything when there is no Video any more', async () => {
      keep(record({ videoId: VIDEO }));
      await library.setVideo(current());

      await library.setVideo(null);

      expect(library.markers()).toEqual([]);
      expect(dropped()).toBe(2);
    });

    it('keeps what it holds, without loading again, when told about the same Video', async () => {
      keep(record({ videoId: VIDEO }));
      await library.setVideo(current());
      const dropsBefore = dropped();

      await library.setVideo(current());

      expect(store.loads).toBe(1);
      expect(dropped()).toBe(dropsBefore);
      expect(library.markers()).toHaveLength(1);
    });

    it('ignores a load that finishes after the Video has changed again, still resolving it', async () => {
      keep(record({ videoId: VIDEO }));
      const release = holdLoad(VIDEO);
      const first = library.setVideo(current(VIDEO));
      await library.setVideo(current(OTHER));

      release();
      await first;

      expect(library.markers()).toEqual([]);
    });

    it('ignores a load that finishes after there is no Video any more', async () => {
      keep(record({ videoId: VIDEO }));
      const release = holdLoad(VIDEO);
      const loading = library.setVideo(current());
      await library.setVideo(null);

      release();
      await loading;
      await settle();

      expect(library.markers()).toEqual([]);
      expect(store.saves).toBe(0);
    });

    it('counts a practised Video as opened when it loads, keeping its saved title', async () => {
      keep(record({ videoId: VIDEO, title: 'Blackbird lesson', lastOpened: 5 }));
      clock.ms = 90_000;

      // The page title can still be the previous Video's just after navigating.
      await library.setVideo(current(VIDEO, () => 'Previous Video'));
      await settle();

      expect(store.records.get(VIDEO)).toMatchObject({ title: 'Blackbird lesson', lastOpened: 90_000 });
    });

    it('does not write a record for a Video with none', async () => {
      await library.setVideo(current());
      await settle();

      expect(store.saves).toBe(0);
      expect(store.records.size).toBe(0);
    });

    it('clears away an empty record left by an earlier version', async () => {
      keep(record({ videoId: VIDEO, markers: [], loops: [] }));

      await library.setVideo(current());
      await settle();

      expect(store.records.has(VIDEO)).toBe(false);
    });
  });

  describe('running an action once loaded', () => {
    it('runs it at once when the Markers and Loops are loaded', async () => {
      await library.setVideo(current());
      let ran = false;

      library.whenLoaded(() => (ran = true));

      expect(ran).toBe(true);
    });

    it('does nothing while there is no Video', () => {
      let ran = false;

      library.whenLoaded(() => (ran = true));

      expect(ran).toBe(false);
      expect(failures()).toEqual([]);
    });

    it('holds it until the load has finished, then runs it with the Markers in place', async () => {
      keep(record({ videoId: VIDEO, markers: [marker('a')] }));
      const release = holdLoad(VIDEO);
      const loading = library.setVideo(current());
      const seen: string[][] = [];

      library.whenLoaded(() => seen.push(library.markers().map((each) => each.id)));
      expect(seen).toEqual([]);
      release();
      await loading;
      await settle();

      expect(seen).toEqual([['a']]);
    });

    it('runs what was waiting in the order it came', async () => {
      const release = holdLoad(VIDEO);
      const loading = library.setVideo(current());
      const ran: number[] = [];

      library.whenLoaded(() => ran.push(1));
      library.whenLoaded(() => ran.push(2));
      release();
      await loading;
      await settle();

      expect(ran).toEqual([1, 2]);
    });

    it('lets a change made while waiting add to the saved Markers rather than overwrite them', async () => {
      keep(record({ videoId: VIDEO, markers: [marker('a')] }));
      const release = holdLoad(VIDEO);
      const loading = library.setVideo(current());

      library.whenLoaded(() => addMarker(marker('b')));
      release();
      await loading;
      await settle();

      expect(store.records.get(VIDEO)?.markers.map((each) => each.id)).toEqual(['a', 'b']);
    });

    it('drops it if the Video changed while waiting', async () => {
      const release = holdLoad(VIDEO);
      const loading = library.setVideo(current(VIDEO));
      let ran = false;
      library.whenLoaded(() => (ran = true));

      await library.setVideo(null);
      release();
      await loading;
      await settle();

      expect(ran).toBe(false);
      expect(failures()).toEqual([]);
    });

    it('drops it if a different Video has loaded by the time the first one answers', async () => {
      const release = holdLoad(VIDEO);
      const first = library.setVideo(current(VIDEO));
      let ran = false;
      library.whenLoaded(() => (ran = true));
      await library.setVideo(current(OTHER));

      release();
      await first;
      await settle();

      expect(ran).toBe(false);
    });

    it('reports a failed load instead of running it', async () => {
      store.load = async () => {
        throw new Error('storage unavailable');
      };
      await library.setVideo(current());
      let ran = false;

      library.whenLoaded(() => (ran = true));

      expect(ran).toBe(false);
      expect(failures()).toEqual(['load']);
    });

    it('reports a failed load for an action that was waiting', async () => {
      let fail!: () => void;
      const gate = new Promise<void>((_, reject) => (fail = () => reject(new Error('storage unavailable'))));
      store.load = () => gate.then(() => undefined);
      const loading = library.setVideo(current());
      let ran = false;
      library.whenLoaded(() => (ran = true));

      fail();
      await loading;
      await settle();

      expect(ran).toBe(false);
      expect(failures()).toEqual(['load']);
    });

    it('does not change anything after a failed load, so the saved Markers are not overwritten', async () => {
      store.load = async () => {
        throw new Error('storage unavailable');
      };
      await library.setVideo(current());

      addMarker(marker('a'));
      await settle();

      expect(library.markers()).toEqual([]);
      expect(store.saves).toBe(0);
    });

    it('tries loading again the next time a Video is set', async () => {
      keep(record({ videoId: VIDEO }));
      const originalLoad = store.load.bind(store);
      store.load = async () => {
        throw new Error('storage unavailable');
      };
      await library.setVideo(current());
      await library.setVideo(null);
      store.load = originalLoad;

      await library.setVideo(current());

      expect(library.markers()).toHaveLength(1);
    });
  });

  describe('saving changes', () => {
    beforeEach(async () => {
      await library.setVideo(current());
    });

    it("saves the Video's record: address, title, when it was opened, Markers and Loops", async () => {
      clock.ms = 5000;
      await library.setVideo(current(VIDEO, () => 'Blackbird lesson'));

      addMarker(marker('a', 12.5));
      addLoop(loop('b', 3, 4));
      await settle();

      expect(store.records.get(VIDEO)).toEqual({
        videoId: VIDEO,
        address: VIDEO_ADDRESS,
        title: 'Blackbird lesson',
        lastOpened: 5000,
        markers: [marker('a', 12.5)],
        loops: [loop('b', 3, 4)],
      });
    });

    it('hands the current Markers and Loops to the function that changes them', () => {
      addMarker(marker('a'));
      addLoop(loop('b'));
      const seen: unknown[] = [];

      library.change((saved) => {
        seen.push(saved);
        return saved;
      });

      expect(seen).toEqual([{ markers: [marker('a')], loops: [loop('b')] }]);
    });

    it('holds the changed Markers and Loops at once, before the Store has answered', () => {
      store.holdWrites = true;

      addMarker(marker('a'));

      expect(library.markers()).toEqual([marker('a')]);
    });

    it('saves the address the Video is open at now', async () => {
      await library.setVideo({ videoId: VIDEO, address: 'https://youtu.be/dQw4w9WgXcQ?t=42' });

      addMarker(marker('a'));
      await settle();

      expect(store.records.get(VIDEO)?.address).toBe('https://youtu.be/dQw4w9WgXcQ?t=42');
    });

    it('saves the title read from the page, or none if it cannot be read', async () => {
      await library.setVideo(current(VIDEO, () => 'Blackbird lesson'));
      addMarker(marker('a'));
      await settle();
      expect(store.records.get(VIDEO)?.title).toBe('Blackbird lesson');

      await library.setVideo(current(OTHER, () => undefined));
      addMarker(marker('b'));
      await settle();
      expect(store.records.get(OTHER)?.title).toBeNull();
    });

    it('keeps the title it has when the page cannot give one any more', async () => {
      await library.setVideo(current(VIDEO, () => 'Blackbird lesson'));
      addMarker(marker('a'));
      await library.setVideo(current(VIDEO, () => undefined));

      addMarker(marker('b'));
      await settle();

      expect(store.records.get(VIDEO)?.title).toBe('Blackbird lesson');
    });

    it('keeps each Video\'s record apart', async () => {
      addMarker(marker('a', 30));
      await library.setVideo(current(OTHER));
      addMarker(marker('b', 7));
      await settle();

      expect(store.records.get(VIDEO)?.markers.map((each) => each.moment)).toEqual([30]);
      expect(store.records.get(OTHER)?.markers.map((each) => each.moment)).toEqual([7]);
    });

    it('lands writes in the order they were made, even when the Store is slow', async () => {
      store.holdWrites = true;

      addMarker(marker('a'));
      library.change((saved) => ({ ...saved, markers: [] }));
      addMarker(marker('b'));
      await releaseWrites();

      expect(store.records.get(VIDEO)?.markers.map((each) => each.id)).toEqual(['b']);
    });

    it('takes the Video out of the Store when its last Marker and Loop are gone', async () => {
      addMarker(marker('a'));
      addLoop(loop('b'));
      await settle();

      library.change((saved) => ({ ...saved, markers: [] }));
      await settle();
      expect(store.records.get(VIDEO)).toMatchObject({ markers: [], loops: [loop('b')] });

      library.change((saved) => ({ ...saved, loops: [] }));
      await settle();
      expect(store.records.has(VIDEO)).toBe(false);
    });

    it('removes the record after saving it when the last Marker is deleted while the Store is slow', async () => {
      store.holdWrites = true;
      addMarker(marker('a'));
      library.change((saved) => ({ ...saved, markers: [] }));

      await releaseWrites();

      expect(store.records.has(VIDEO)).toBe(false);
    });

    it('writes the Video again when a Marker is added after it left the Library', async () => {
      addMarker(marker('a'));
      library.change((saved) => ({ ...saved, markers: [] }));
      await settle();

      addMarker(marker('b'));
      await settle();

      expect(store.records.get(VIDEO)?.markers.map((each) => each.id)).toEqual(['b']);
    });

    it('stays out of the Store when an emptied Video is loaded again', async () => {
      addMarker(marker('a'));
      library.change((saved) => ({ ...saved, markers: [] }));
      await settle();
      await library.setVideo(null);
      const saves = store.saves;

      await library.setVideo(current());
      await settle();

      expect(store.saves).toBe(saves);
      expect(store.records.has(VIDEO)).toBe(false);
    });

    it('reports a failed save, and carries on saving the next change', async () => {
      const originalSave = store.save.bind(store);
      store.save = async () => {
        throw new Error('storage full');
      };

      addMarker(marker('a'));
      await settle();
      expect(failures()).toEqual(['save']);

      store.save = originalSave;
      addMarker(marker('b'));
      await settle();

      expect(failures()).toEqual(['save']);
      expect(store.records.get(VIDEO)?.markers.map((each) => each.id)).toEqual(['a', 'b']);
    });

    it('reports a failed removal of an emptied Video as a failed save', async () => {
      addMarker(marker('a'));
      await settle();
      store.failRemove = true;

      library.change((saved) => ({ ...saved, markers: [] }));
      await settle();

      expect(failures()).toEqual(['save']);
    });
  });

  describe('the list for the panel', () => {
    beforeEach(() => {
      clock.ms = 10 * DAY;
    });

    it('is not there until it is wanted, and goes when it is not wanted any more', async () => {
      keep(record({ videoId: OTHER }));
      expect(library.view()).toBeNull();

      await wantListed();
      expect(library.view()).not.toBeNull();

      library.wantList(false);
      expect(library.view()).toBeNull();
    });

    it('says it is loading until the Store answers, then lists', async () => {
      keep(record({ videoId: OTHER }));

      library.wantList(true);
      expect(library.view()).toEqual({ state: 'loading' });

      await settle();
      expect(library.view()!.state).toBe('ready');
    });

    it('lists every Video with a Marker or Loop: title, platform, counts, last opened and a link back', async () => {
      keep(
        record({
          videoId: OTHER,
          title: 'Blues in A, lesson 2',
          address: 'https://www.youtube.com/watch?v=abcdefghijk&t=30s',
          lastOpened: clock.ms - 3 * DAY,
          markers: [marker('a'), marker('b', 2)],
          loops: [loop('c')],
        }),
      );

      await wantListed();

      expect(library.view()).toEqual({
        state: 'ready',
        entries: [
          {
            videoId: OTHER,
            title: 'Blues in A, lesson 2',
            platform: 'YouTube',
            markers: 2,
            loops: 1,
            lastOpened: '3 days ago',
            address: 'https://www.youtube.com/watch?v=abcdefghijk&t=30s',
            current: false,
          },
        ],
      });
    });

    it('lists a Video that has only Loops, and leaves out one with no Markers or Loops', async () => {
      keep(
        record({ videoId: OTHER, markers: [], loops: [loop('c')] }),
        record({ videoId: 'youtube:bbbbbbbbbbb', markers: [], loops: [] }),
      );

      await wantListed();

      expect(entries()).toMatchObject([{ videoId: OTHER, markers: 0, loops: 1 }]);
    });

    it('shows the address when the Video has no known title', async () => {
      keep(record({ videoId: OTHER, title: null, address: 'https://www.youtube.com/watch?v=abcdefghijk' }));

      await wantListed();

      expect(entries()[0]!.title).toBe('https://www.youtube.com/watch?v=abcdefghijk');
    });

    it('puts the most recently opened Video first', async () => {
      keep(
        record({ videoId: 'youtube:aaaaaaaaaaa', lastOpened: clock.ms - 5 * DAY }),
        record({ videoId: 'youtube:bbbbbbbbbbb', lastOpened: clock.ms - 1 * DAY }),
        record({ videoId: 'youtube:ccccccccccc', lastOpened: clock.ms - 9 * DAY }),
      );

      await wantListed();

      expect(entries().map((entry) => entry.videoId)).toEqual(['youtube:bbbbbbbbbbb', 'youtube:aaaaaaaaaaa', 'youtube:ccccccccccc']);
    });

    it('says how long ago each Video was opened, and gives the date after a month', async () => {
      const lastOpened = Date.UTC(2026, 0, 5, 23, 30);
      clock.ms = lastOpened + 40 * DAY;
      const openedAgo = (videoId: string, ago: number) => record({ videoId, lastOpened: clock.ms - ago });
      keep(
        openedAgo('youtube:aaaaaaaaaaa', 20_000),
        openedAgo('youtube:bbbbbbbbbbb', 5 * MINUTE),
        openedAgo('youtube:ccccccccccc', 3 * 60 * MINUTE),
        openedAgo('youtube:ddddddddddd', 1 * DAY),
        openedAgo('youtube:eeeeeeeeeee', 29 * DAY),
        openedAgo('youtube:fffffffffff', 40 * DAY),
      );

      await wantListed();

      const shown = Object.fromEntries(entries().map((entry) => [entry.videoId.slice(8, 9), entry.lastOpened]));
      expect(shown).toEqual({ a: 'just now', b: '5 min ago', c: '3 hours ago', d: '1 day ago', e: '29 days ago', f: '2026-01-05' });
    });

    it('marks the current Video, and only that one', async () => {
      keep(record({ videoId: OTHER, lastOpened: clock.ms - DAY }));
      await library.setVideo(current());
      addMarker(marker('a'));

      await wantListed();

      expect(entries()).toMatchObject([
        { videoId: VIDEO, current: true, markers: 1 },
        { videoId: OTHER, current: false },
      ]);
    });

    it('marks none as current when there is no Video', async () => {
      keep(record({ videoId: OTHER }));

      await wantListed();

      expect(entries().every((entry) => !entry.current)).toBe(true);
    });

    it('drops an answer that arrives after it was not wanted any more', async () => {
      keep(record({ videoId: OTHER }));

      library.wantList(true);
      library.wantList(false);
      await settle();

      expect(library.view()).toBeNull();
      library.wantList(true);
      expect(library.view()).toEqual({ state: 'loading' });
    });

    it('keeps a newer answer when an older one arrives late, after it was dropped and wanted again', async () => {
      store.holdLists = true;
      library.wantList(true);
      await settle();
      library.wantList(false);
      keep(record({ videoId: OTHER }));
      library.wantList(true);
      await settle();
      const [older, newer] = store.heldLists;

      newer!();
      await settle();
      older!();
      await settle();

      expect(entries().map((entry) => entry.videoId)).toEqual([OTHER]);
    });

    it('says so, and reports it, when the Store cannot be read', async () => {
      store.failList = true;

      library.wantList(true);
      await settle();

      expect(library.view()).toEqual({ state: 'failed' });
      expect(failures()).toEqual(['list']);
    });

    it('does not report a failed read that arrives after it was not wanted any more', async () => {
      store.failList = true;
      store.holdLists = true;
      library.wantList(true);
      await settle();
      library.wantList(false);

      store.heldLists.forEach((release) => release());
      await settle();

      expect(failures()).toEqual([]);
    });

    it('is read again after each change, keeping up with what is made while it is wanted', async () => {
      await library.setVideo(current());
      await wantListed();
      expect(entries()).toEqual([]);

      addMarker(marker('a'));
      await settle();
      expect(entries()).toMatchObject([{ videoId: VIDEO, markers: 1, loops: 0 }]);

      addLoop(loop('b'));
      await settle();
      expect(entries()).toMatchObject([{ videoId: VIDEO, markers: 1, loops: 1 }]);
    });

    it('waits for a change still being saved before reading', async () => {
      await library.setVideo(current());
      store.holdWrites = true;
      addMarker(marker('a'));

      library.wantList(true);
      await settle();
      expect(library.view()).toEqual({ state: 'loading' });
      await releaseWrites();

      expect(entries()).toMatchObject([{ videoId: VIDEO, markers: 1 }]);
    });

    it('is read again even when a change could not be saved', async () => {
      await library.setVideo(current());
      await wantListed();
      store.save = async () => {
        throw new Error('storage full');
      };
      // Saved meanwhile from another tab.
      keep(record({ videoId: OTHER }));

      addMarker(marker('a'));
      await settle();

      expect(entries().map((entry) => entry.videoId)).toEqual([OTHER]);
      expect(failures()).toEqual(['save']);
    });

    it('drops a Video from the list when its last Marker and Loop are gone, keeping the others', async () => {
      keep(record({ videoId: OTHER }));
      await library.setVideo(current());
      addMarker(marker('a'));
      await wantListed();
      expect(entries()).toHaveLength(2);

      library.change((saved) => ({ ...saved, markers: [] }));
      await settle();

      expect(entries().map((entry) => entry.videoId)).toEqual([OTHER]);
    });

    it('does not touch the Store for the list while it is not wanted', async () => {
      await library.setVideo(current());
      addMarker(marker('a'));
      await settle();
      library.wantList(true);
      library.wantList(false);
      await settle();
      store.lists = 0;

      addMarker(marker('b'));
      await settle();

      expect(store.lists).toBe(0);
    });
  });

  describe('removing a Video', () => {
    it('drops another Video from the list, and its record from the Store, leaving the rest alone', async () => {
      keep(record({ videoId: OTHER }), record({ videoId: 'youtube:zzzzzzzzzzz' }));
      await library.setVideo(current());
      addMarker(marker('a'));
      await wantListed();

      library.removeVideo(OTHER);
      await settle();

      expect(entries().map((entry) => entry.videoId).sort()).toEqual([VIDEO, 'youtube:zzzzzzzzzzz'].sort());
      expect(store.records.has(OTHER)).toBe(false);
      expect(library.markers()).toHaveLength(1);
      expect(store.records.get(VIDEO)?.markers).toHaveLength(1);
      expect(dropped()).toBe(1);
    });

    it('takes the row out of the list at once, before the Store has answered', async () => {
      keep(record({ videoId: OTHER }));
      await wantListed();
      store.holdWrites = true;

      library.removeVideo(OTHER);

      expect(entries()).toEqual([]);
    });

    it('drops the current Video, with every Marker and Loop, from the Library', async () => {
      keep(record({ videoId: VIDEO, markers: [marker('a')], loops: [loop('b')] }));
      await library.setVideo(current());
      await wantListed();
      const dropsBefore = dropped();

      library.removeVideo(VIDEO);
      await settle();

      expect(entries()).toEqual([]);
      expect(store.records.has(VIDEO)).toBe(false);
      expect(library.markers()).toEqual([]);
      expect(library.loops()).toEqual([]);
      expect(dropped()).toBe(dropsBefore + 1);
    });

    it('starts the current Video afresh, so a new Marker does not bring the removed ones back', async () => {
      keep(record({ videoId: VIDEO, markers: [marker('a')] }));
      await library.setVideo(current());
      await wantListed();
      library.removeVideo(VIDEO);
      await settle();

      addMarker(marker('b'));
      await settle();

      expect(store.records.get(VIDEO)?.markers.map((each) => each.id)).toEqual(['b']);
      expect(entries()).toMatchObject([{ videoId: VIDEO, markers: 1, loops: 0 }]);
    });

    it('is not undone by a load of the Video still in flight', async () => {
      keep(record({ videoId: VIDEO }));
      const release = holdLoad(VIDEO);
      const loading = library.setVideo(current());

      library.removeVideo(VIDEO);
      release();
      await loading;
      await settle();

      expect(library.markers()).toEqual([]);
      expect(store.records.has(VIDEO)).toBe(false);
    });

    it('works with no Video', async () => {
      keep(record({ videoId: OTHER }));
      await wantListed();

      library.removeVideo(OTHER);
      await settle();

      expect(entries()).toEqual([]);
      expect(store.records.has(OTHER)).toBe(false);
    });

    it('waits for a save still being written, so the record ends up gone', async () => {
      await library.setVideo(current());
      store.holdWrites = true;
      addMarker(marker('a'));
      await wantListed();

      library.removeVideo(VIDEO);
      await releaseWrites();

      expect(store.records.has(VIDEO)).toBe(false);
      expect(entries()).toEqual([]);
    });

    it('reports a failed removal, and puts another Video back in the list', async () => {
      keep(record({ videoId: OTHER }));
      await wantListed();
      store.failRemove = true;

      library.removeVideo(OTHER);
      await settle();

      expect(failures()).toEqual(['remove']);
      expect(entries().map((entry) => entry.videoId)).toEqual([OTHER]);
      expect(store.records.has(OTHER)).toBe(true);
    });

    it('does not read another Video back when its removal fails', async () => {
      keep(record({ videoId: OTHER }));
      await library.setVideo(current());
      store.failRemove = true;
      const loads = store.loads;

      library.removeVideo(OTHER);
      await settle();

      expect(store.loads).toBe(loads);
    });

    it('reads the current Video\'s Markers and Loops back when its removal fails', async () => {
      keep(record({ videoId: VIDEO, markers: [marker('a')], loops: [loop('b')] }));
      await library.setVideo(current());
      await wantListed();
      store.failRemove = true;

      library.removeVideo(VIDEO);
      await settle();

      expect(failures()).toEqual(['remove']);
      expect(library.markers().map((each) => each.id)).toEqual(['a']);
      expect(library.loops().map((each) => each.id)).toEqual(['b']);
      expect(entries()).toMatchObject([{ videoId: VIDEO, markers: 1, loops: 1 }]);
      expect(store.records.get(VIDEO)?.markers).toHaveLength(1);
    });

    it('does not read the Markers back for a Video that is no longer current when its removal fails', async () => {
      keep(record({ videoId: VIDEO }));
      await library.setVideo(current());
      store.failRemove = true;
      store.holdWrites = true;

      library.removeVideo(VIDEO);
      await library.setVideo(null);
      await releaseWrites();

      expect(library.markers()).toEqual([]);
    });

    it('lets a Video whose removal failed be removed again', async () => {
      keep(record({ videoId: OTHER }));
      await wantListed();
      store.failRemove = true;
      library.removeVideo(OTHER);
      await settle();

      store.failRemove = false;
      library.removeVideo(OTHER);
      await settle();

      expect(entries()).toEqual([]);
      expect(store.records.has(OTHER)).toBe(false);
    });
  });

  describe('building the export', () => {
    it('writes every record, Markers and Loops included, as JSON', async () => {
      const blues = record({ videoId: OTHER, title: 'Blues in A', lastOpened: 500, markers: [marker('a', 1.5)], loops: [loop('b', 1, 2.5)] });
      keep(blues);
      await library.setVideo(current());
      addMarker(marker('c', 10));
      await settle();

      const exported = await library.exportFile();

      const { videos } = JSON.parse(exported!.file.json);
      expect(videos).toHaveLength(2);
      expect(videos).toContainEqual(blues);
      expect(videos).toContainEqual(store.records.get(VIDEO));
      expect(exported!.videos).toBe(2);
    });

    it('says what the file is and when it was made, so an import can recognise it later', async () => {
      keep(record({ videoId: OTHER }));
      clock.ms = Date.UTC(2026, 11, 3, 18, 30);

      const exported = await library.exportFile();

      expect(JSON.parse(exported!.file.json)).toMatchObject({ format: 'tiny-steps-library', version: 1, exportedAt: '2026-12-03T18:30:00.000Z' });
    });

    it('names the file after the day', async () => {
      keep(record({ videoId: OTHER }));
      clock.ms = Date.UTC(2026, 11, 3, 18, 30);

      expect((await library.exportFile())!.file.filename).toBe('tiny-steps-library-2026-12-03.json');
    });

    it('puts the most recently opened Video first', async () => {
      keep(
        record({ videoId: 'youtube:aaaaaaaaaaa', lastOpened: 1 }),
        record({ videoId: 'youtube:bbbbbbbbbbb', lastOpened: 3 }),
        record({ videoId: 'youtube:ccccccccccc', lastOpened: 2 }),
      );

      const exported = await library.exportFile();

      expect(JSON.parse(exported!.file.json).videos.map((video: VideoRecord) => video.videoId)).toEqual([
        'youtube:bbbbbbbbbbb',
        'youtube:ccccccccccc',
        'youtube:aaaaaaaaaaa',
      ]);
    });

    it('includes records with no Markers or Loops too, though the list leaves them out', async () => {
      keep(record({ videoId: OTHER }), record({ videoId: 'youtube:bbbbbbbbbbb', markers: [], loops: [] }));

      const exported = await library.exportFile();

      expect(exported!.videos).toBe(2);
      expect(JSON.parse(exported!.file.json).videos.map((video: VideoRecord) => video.videoId).sort()).toEqual([OTHER, 'youtube:bbbbbbbbbbb']);
    });

    it('includes a change still being saved', async () => {
      await library.setVideo(current());
      store.holdWrites = true;
      addMarker(marker('a', 10));

      const exporting = library.exportFile();
      await releaseWrites();
      const exported = await exporting;

      expect(JSON.parse(exported!.file.json).videos).toMatchObject([{ videoId: VIDEO, markers: [{ moment: 10 }] }]);
    });

    it('returns nothing while the Store is empty', async () => {
      expect(await library.exportFile()).toBeUndefined();
    });

    it('rejects when the Store cannot be read', async () => {
      keep(record({ videoId: OTHER }));
      store.failList = true;

      await expect(library.exportFile()).rejects.toThrow();
    });
  });
});
