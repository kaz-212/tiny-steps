import { beforeEach, describe, expect, it } from 'vitest';
import { FakeClock, FakePlayer, FakeStore } from './fakes';
import type { VideoRecord } from './ports';
import { createPracticeController, type LibraryExport, type PracticeController } from './practice-controller';

const YOUTUBE_VIDEO = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

/** Lets the controller's pending Store reads and writes finish. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve));

describe('Practice Controller', () => {
  let player: FakePlayer;
  let clock: FakeClock;
  let store: FakeStore;
  let controller: PracticeController;

  beforeEach(async () => {
    player = new FakePlayer();
    clock = new FakeClock();
    store = new FakeStore();
    controller = createPracticeController({ store, clock });
    await controller.videoChanged({ address: YOUTUBE_VIDEO, player });
  });

  /** Marks a Loop from `from` to `to`: `[` at 0.05s after `from` (so Pre-roll lands the start on it), `]` at `to`. */
  const makeLoop = (from: number, to: number) => {
    player.moment = from + 0.05;
    controller.keyPress({ key: '[', shift: false });
    player.moment = to;
    controller.keyPress({ key: ']', shift: false });
  };

  describe('while the tool is off', () => {
    it('is off by default, with nothing on screen', () => {
      expect(controller.view().badge).toBeNull();
      expect(controller.view().popup).toBeNull();
    });

    it('ignores every key except backtick, leaving them for the site', () => {
      player.moment = 10;

      for (const key of [' ', 'm', 'p', '1', '[', 'z']) {
        expect(controller.keyPress({ key, shift: false })).toEqual({ handled: false });
      }

      expect(player.isPaused).toBe(false);
      expect(player.moment).toBe(10);
      expect(controller.view().badge).toBeNull();
    });
  });

  describe('switching on and off with backtick', () => {
    it('switches on, showing the badge with the current moment', () => {
      player.moment = 72.46;

      expect(controller.keyPress({ key: '`', shift: false })).toEqual({ handled: true });

      expect(controller.view().badge).toMatchObject({ moment: '1:12.4' });
    });

    it('keeps the badge moment current as the Video plays', () => {
      controller.keyPress({ key: '`', shift: false });

      player.moment = 5.04;
      controller.tick();

      expect(controller.view().badge).toMatchObject({ moment: '0:05.0' });
    });

    it('switches off on a second backtick, handing keys back to the site', () => {
      controller.keyPress({ key: '`', shift: false });

      expect(controller.keyPress({ key: '`', shift: false })).toEqual({ handled: true });

      expect(controller.view().badge).toBeNull();
      expect(controller.keyPress({ key: ' ', shift: false })).toEqual({ handled: false });
    });

    it('can resume after opening a Video from the Library: on, with the Video\'s Markers loaded and the panel open', async () => {
      store.records.set('youtube:dQw4w9WgXcQ', {
        videoId: 'youtube:dQw4w9WgXcQ',
        address: YOUTUBE_VIDEO,
        title: null,
        lastOpened: 0,
        markers: [{ id: 'a', name: 'Intro', moment: 12 }],
        loops: [],
      });
      const resumed = createPracticeController({ store, clock, resumeFromLibrary: true });

      await resumed.videoChanged({ address: YOUTUBE_VIDEO, player });

      await settle();
      expect(resumed.view().badge).not.toBeNull();
      expect(resumed.view().panel?.markers).toEqual([expect.objectContaining({ name: 'Intro' })]);
      expect(resumed.view().library).toMatchObject({ state: 'ready', entries: [{ videoId: 'youtube:dQw4w9WgXcQ', current: true }] });
      player.moment = 0;
      resumed.keyPress({ key: '1', shift: false });
      expect(player.moment).toBe(12);
    });

    it('switches off from a backtick after resuming, closing the panel', () => {
      const resumed = createPracticeController({ store, clock, resumeFromLibrary: true });

      resumed.keyPress({ key: '`', shift: false });

      expect(resumed.view().badge).toBeNull();
      expect(resumed.view().panel).toBeNull();
    });
  });

  describe('play and pause with Space', () => {
    beforeEach(() => {
      controller.keyPress({ key: '`', shift: false });
    });

    it('pauses a playing Video and plays a paused one, keeping the key from the site', () => {
      expect(controller.keyPress({ key: ' ', shift: false })).toEqual({ handled: true });
      expect(player.isPaused).toBe(true);

      expect(controller.keyPress({ key: ' ', shift: false })).toEqual({ handled: true });
      expect(player.isPaused).toBe(false);
    });

    it('leaves Space for the site when there is no Video to control', () => {
      controller.videoChanged(null);

      expect(controller.keyPress({ key: ' ', shift: false })).toEqual({ handled: false });
    });
  });

  describe('Speed with - and =', () => {
    beforeEach(() => {
      controller.keyPress({ key: '`', shift: false });
    });

    it('lowers and raises Speed in 5% steps, showing it in the badge and a pop-up', () => {
      expect(controller.view().badge?.speed).toBe('100%');

      expect(controller.keyPress({ key: '-', shift: false })).toEqual({ handled: true });
      expect(player.currentSpeed).toBeCloseTo(0.95);
      expect(controller.view().badge?.speed).toBe('95%');
      expect(controller.view().popup).toBe('Speed 95%');

      controller.keyPress({ key: '=', shift: false });
      controller.keyPress({ key: '=', shift: false });
      expect(player.currentSpeed).toBeCloseTo(1.05);
      expect(controller.view().popup).toBe('Speed 105%');
    });

    it('does not go below 25% or above 150%, however long the key is held', () => {
      for (let i = 0; i < 30; i++) controller.keyPress({ key: '-', shift: false, repeat: i > 0 });
      expect(player.currentSpeed).toBeCloseTo(0.25);
      expect(controller.view().badge?.speed).toBe('25%');

      for (let i = 0; i < 40; i++) controller.keyPress({ key: '=', shift: false, repeat: i > 0 });
      expect(player.currentSpeed).toBeCloseTo(1.5);
      expect(controller.view().badge?.speed).toBe('150%');
    });

    it('leaves the keys for the site when there is no Video to control', () => {
      controller.videoChanged(null);

      expect(controller.keyPress({ key: '-', shift: false })).toEqual({ handled: false });
      expect(controller.keyPress({ key: '=', shift: false })).toEqual({ handled: false });
    });

    it('is left to the site while the tool is off', () => {
      controller.keyPress({ key: '`', shift: false });

      expect(controller.keyPress({ key: '-', shift: false })).toEqual({ handled: false });
      expect(player.currentSpeed).toBe(1);
    });
  });

  describe('Speed resets', () => {
    beforeEach(() => {
      controller.keyPress({ key: '`', shift: false });
      for (let i = 0; i < 5; i++) controller.keyPress({ key: '-', shift: false });
      expect(player.currentSpeed).toBeCloseTo(0.75);
    });

    it('returns to 100% when a different Video starts', () => {
      const nextPlayer = new FakePlayer();

      controller.videoChanged({ address: 'https://www.youtube.com/watch?v=abcdefghijk', player: nextPlayer });

      expect(nextPlayer.currentSpeed).toBe(1);
      expect(controller.view().badge?.speed).toBe('100%');
    });

    it('keeps Speed when a new link to the same Video wraps the same element again', () => {
      const rewrapped = new FakePlayer();
      rewrapped.currentSpeed = 0.75;

      controller.videoChanged({ address: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s', player: rewrapped });

      expect(rewrapped.currentSpeed).toBeCloseTo(0.75);
      expect(controller.view().badge?.speed).toBe('75%');
    });

    it('returns to 100% when the site reuses the same element for a different Video', () => {
      controller.videoChanged({ address: 'https://www.youtube.com/watch?v=abcdefghijk', player });

      expect(player.currentSpeed).toBe(1);
      expect(controller.view().badge?.speed).toBe('100%');
    });

    it('leaves the old Video at normal speed', () => {
      controller.videoChanged({
        address: 'https://www.youtube.com/watch?v=abcdefghijk',
        player: new FakePlayer(),
      });

      expect(player.currentSpeed).toBe(1);
    });

    it('keeps Speed when the same Video is reported again', () => {
      controller.videoChanged({ address: 'https://youtu.be/dQw4w9WgXcQ?t=5', player });

      expect(player.currentSpeed).toBeCloseTo(0.75);
    });

    it('returns to 100% when the tool is switched off', () => {
      controller.keyPress({ key: '`', shift: false });

      expect(player.currentSpeed).toBe(1);
    });

    it('does not touch the Video\'s speed while the tool is off', () => {
      controller.keyPress({ key: '`', shift: false });
      player.currentSpeed = 2;

      controller.videoChanged({ address: 'https://www.youtube.com/watch?v=abcdefghijk', player });

      expect(player.currentSpeed).toBe(2);
    });
  });

  describe('Nudge', () => {
    beforeEach(() => {
      controller.keyPress({ key: '`', shift: false });
      player.moment = 30;
    });

    it.each([
      { key: 'a', shift: false, expected: 29.9 },
      { key: 's', shift: false, expected: 30.1 },
      { key: 'z', shift: false, expected: 29 },
      { key: 'x', shift: false, expected: 31 },
      { key: 'Z', shift: true, expected: 25 },
      { key: 'X', shift: true, expected: 35 },
    ])('$key (shift: $shift) moves to $expected', ({ key, shift, expected }) => {
      expect(controller.keyPress({ key, shift })).toEqual({ handled: true });

      expect(player.moment).toBeCloseTo(expected, 5);
    });

    it('also works when Caps Lock capitalises the letter', () => {
      controller.keyPress({ key: 'Z', shift: false });

      expect(player.moment).toBe(29);
    });

    it('keeps going while the key is held down', () => {
      controller.keyPress({ key: 'x', shift: false });
      controller.keyPress({ key: 'x', shift: false, repeat: true });

      expect(player.moment).toBe(32);
    });

    it('does not change whether the Video is playing', () => {
      player.isPaused = true;
      controller.keyPress({ key: 's', shift: false });
      expect(player.isPaused).toBe(true);

      player.isPaused = false;
      controller.keyPress({ key: 's', shift: false });
      expect(player.isPaused).toBe(false);
    });

    it('stops at the start of the Video', () => {
      player.moment = 0.05;
      controller.keyPress({ key: 'a', shift: false });
      expect(player.moment).toBe(0);

      player.moment = 3;
      controller.keyPress({ key: 'Z', shift: true });
      expect(player.moment).toBe(0);
    });

    it('stops at the end of the Video', () => {
      player.moment = 59.95;
      controller.keyPress({ key: 's', shift: false });
      expect(player.moment).toBe(60);

      player.moment = 57;
      controller.keyPress({ key: 'X', shift: true });
      expect(player.moment).toBe(60);
    });

    it('is left to the site while the tool is off, or with no Video to control', () => {
      controller.videoChanged(null);
      expect(controller.keyPress({ key: 'x', shift: false })).toEqual({ handled: false });

      controller.videoChanged({ address: YOUTUBE_VIDEO, player });
      controller.keyPress({ key: '`', shift: false });
      expect(controller.keyPress({ key: 'x', shift: false })).toEqual({ handled: false });
      expect(player.moment).toBe(30);
    });
  });

  describe('adding Markers with M', () => {
    const press = (key: string, shift = false) => controller.keyPress({ key, shift });

    beforeEach(async () => {
      press('`');
      await settle();
    });

    it('adds an auto-named Marker at the current moment, with a pop-up', () => {
      player.moment = 12.46;

      expect(press('m')).toEqual({ handled: true });

      expect(controller.view().popup).toBe('Marker 1 added at 0:12.4');
    });

    it('names Markers Marker 1, Marker 2, Marker 3 in the order they are added', () => {
      for (const moment of [30, 10, 20]) {
        player.moment = moment;
        press('m');
      }

      expect(controller.view().popup).toBe('Marker 3 added at 0:20.0');
    });

    it('also works when Caps Lock capitalises the letter', () => {
      press('M');

      expect(controller.view().popup).toBe('Marker 1 added at 0:00.0');
    });

    it('adds one Marker per press, not one per auto-repeat while the key is held', () => {
      press('m');
      expect(controller.keyPress({ key: 'm', shift: false, repeat: true })).toEqual({ handled: true });
      player.moment = 5;
      press('m');

      expect(controller.view().popup).toBe('Marker 2 added at 0:05.0');
    });

    it('is left to the site while the tool is off, or with no Video to control', () => {
      controller.videoChanged(null);
      expect(press('m')).toEqual({ handled: false });

      controller.videoChanged({ address: YOUTUBE_VIDEO, player });
      press('`');
      expect(press('m')).toEqual({ handled: false });
    });
  });

  describe('jumping to Markers with 1 to 9', () => {
    const press = (key: string) => controller.keyPress({ key, shift: false });
    const addMarkerAt = (moment: number) => {
      player.moment = moment;
      press('m');
    };

    beforeEach(async () => {
      press('`');
      await settle();
    });

    it('jumps to the Marker, with a pop-up', () => {
      addMarkerAt(12.46);
      player.moment = 40;

      expect(press('1')).toEqual({ handled: true });

      expect(player.moment).toBe(12.46);
      expect(controller.view().popup).toBe('Jumped to Marker 1 at 0:12.4');
    });

    it('numbers Markers in time order, not the order they were added', () => {
      addMarkerAt(30);
      addMarkerAt(10);
      addMarkerAt(20);

      press('1');
      expect(player.moment).toBe(10);
      press('2');
      expect(player.moment).toBe(20);
      press('3');
      expect(player.moment).toBe(30);
      expect(controller.view().popup).toBe('Jumped to Marker 1 at 0:30.0');
    });

    it('does not change whether the Video is playing', () => {
      addMarkerAt(5);
      player.isPaused = true;
      press('1');
      expect(player.isPaused).toBe(true);

      player.isPaused = false;
      press('1');
      expect(player.isPaused).toBe(false);
    });

    it('reaches only the first nine Markers', () => {
      for (let i = 1; i <= 10; i++) addMarkerAt(i * 10);

      press('9');
      expect(player.moment).toBe(90);
    });

    it('says so, and stays put, when there is no such Marker, still keeping the key from the site', () => {
      addMarkerAt(10);
      player.moment = 25;

      expect(press('2')).toEqual({ handled: true });

      expect(player.moment).toBe(25);
      expect(controller.view().popup).toBe('No Marker 2');
    });

    it('leaves 0 and the digits with Shift to the site', () => {
      expect(press('0')).toEqual({ handled: false });
      expect(controller.keyPress({ key: '!', shift: true })).toEqual({ handled: false });
    });

    it('is left to the site while the tool is off, or with no Video to control', () => {
      addMarkerAt(10);
      controller.videoChanged(null);
      expect(press('1')).toEqual({ handled: false });

      controller.videoChanged({ address: YOUTUBE_VIDEO, player });
      press('`');
      expect(press('1')).toEqual({ handled: false });
    });
  });

  describe('remembering Markers', () => {
    const OTHER_VIDEO = 'https://www.youtube.com/watch?v=abcdefghijk';
    const press = (key: string) => controller.keyPress({ key, shift: false });
    const recordFor = (videoId: string) => store.records.get(videoId);
    // The finder starts with the tool and reports the Video straight away.
    const switchOn = async () => {
      press('`');
      await controller.videoChanged({ address: YOUTUBE_VIDEO, player });
      await settle();
    };

    /** A fresh controller with the tool off, as after a page reload, sharing the same Store. */
    async function reload(address = YOUTUBE_VIDEO, sharedStore: FakeStore = store) {
      // A reload comes after the changes already made have been saved.
      await settle();
      const reloaded = createPracticeController({ store: sharedStore, clock });
      const reloadedPlayer = new FakePlayer();
      await reloaded.videoChanged({ address, player: reloadedPlayer });
      const switchOnAgain = async () => {
        reloaded.keyPress({ key: '`', shift: false });
        await reloaded.videoChanged({ address, player: reloadedPlayer });
        await settle();
      };
      return { controller: reloaded, player: reloadedPlayer, switchOn: switchOnAgain };
    }

    it("saves the Video's record automatically when a Marker is added", async () => {
      clock.ms = 5000;
      await switchOn();
      player.moment = 12.5;
      press('m');

      await settle();
      expect(recordFor('youtube:dQw4w9WgXcQ')).toMatchObject({
        videoId: 'youtube:dQw4w9WgXcQ',
        address: YOUTUBE_VIDEO,
        lastOpened: 5000,
        markers: [{ name: 'Marker 1', moment: 12.5 }],
      });
    });

    it('gives each Marker its own ID', async () => {
      await switchOn();
      press('m');
      press('m');

      await settle();
      const ids = recordFor('youtube:dQw4w9WgXcQ')!.markers.map((marker) => marker.id);
      expect(new Set(ids).size).toBe(2);
    });

    it('does not save a record for a Video that has no Markers', async () => {
      await switchOn();
      await controller.videoChanged({ address: OTHER_VIDEO, player });
      press(' ');

      expect(store.records.size).toBe(0);
    });

    it('saves the title read from the page, or none if it cannot be read', async () => {
      await switchOn();
      await controller.videoChanged({ address: YOUTUBE_VIDEO, player, title: () => 'Blackbird lesson' });
      press('m');
      await settle();
      expect(recordFor('youtube:dQw4w9WgXcQ')?.title).toBe('Blackbird lesson');

      await controller.videoChanged({ address: OTHER_VIDEO, player, title: () => undefined });
      press('m');
      await settle();
      expect(recordFor('youtube:abcdefghijk')?.title).toBeNull();
    });

    it('keeps the saved title when only refreshing when the Video was opened', async () => {
      await switchOn();
      await controller.videoChanged({ address: YOUTUBE_VIDEO, player, title: () => 'Blackbird lesson' });
      press('m');
      clock.ms = 90_000;

      const reloaded = createPracticeController({ store, clock });
      // The page title can still be the previous Video's just after navigating.
      await reloaded.videoChanged({ address: YOUTUBE_VIDEO, player, title: () => 'Previous Video' });
      reloaded.keyPress({ key: '`', shift: false });
      await settle();

      expect(recordFor('youtube:dQw4w9WgXcQ')).toMatchObject({ title: 'Blackbird lesson', lastOpened: 90_000 });
    });

    it('brings the Markers back after a page reload', async () => {
      await switchOn();
      player.moment = 30;
      press('m');
      player.moment = 10;
      press('m');

      const after = await reload();
      await after.switchOn();
      after.controller.keyPress({ key: '2', shift: false });

      expect(after.player.moment).toBe(30);
    });

    it.each([
      'https://youtu.be/dQw4w9WgXcQ?t=42',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://www.youtube.com/watch?list=PL123&v=dQw4w9WgXcQ',
    ])('brings the Markers back on a visit from %s', async (address) => {
      await switchOn();
      player.moment = 30;
      press('m');

      const after = await reload(address);
      await after.switchOn();
      after.controller.keyPress({ key: '1', shift: false });

      expect(after.player.moment).toBe(30);
    });

    it('brings the Markers back when moving away to another Video and then returning', async () => {
      await switchOn();
      player.moment = 30;
      press('m');

      await controller.videoChanged({ address: OTHER_VIDEO, player });
      press('1');
      expect(controller.view().popup).toBe('No Marker 1');

      await controller.videoChanged({ address: YOUTUBE_VIDEO, player });
      press('1');
      expect(player.moment).toBe(30);
    });

    it("keeps each Video's Markers apart", async () => {
      await switchOn();
      player.moment = 30;
      press('m');
      await controller.videoChanged({ address: OTHER_VIDEO, player });
      player.moment = 7;
      press('m');

      await settle();
      expect(recordFor('youtube:dQw4w9WgXcQ')?.markers.map((m) => m.moment)).toEqual([30]);
      expect(recordFor('youtube:abcdefghijk')?.markers).toMatchObject([{ name: 'Marker 1', moment: 7 }]);
    });

    it('names the next Marker one more than the highest auto-numbered one, leaving gaps alone', async () => {
      store.records.set('youtube:dQw4w9WgXcQ', {
        videoId: 'youtube:dQw4w9WgXcQ',
        address: YOUTUBE_VIDEO,
        title: null,
        lastOpened: 0,
        markers: [
          { id: 'a', name: 'Marker 1', moment: 5 },
          { id: 'b', name: 'bar 9 fill', moment: 9 },
          { id: 'c', name: 'Marker 3', moment: 12 },
        ],
        loops: [],
      });
      const after = await reload();
      await after.switchOn();

      after.controller.keyPress({ key: 'm', shift: false });
      expect(after.controller.view().popup).toBe('Marker 4 added at 0:00.0');
      after.controller.keyPress({ key: 'm', shift: false });
      expect(after.controller.view().popup).toBe('Marker 5 added at 0:00.0');
    });

    it('keeps the saved Markers when one is added after a revisit', async () => {
      await switchOn();
      player.moment = 30;
      press('m');

      const after = await reload();
      await after.switchOn();
      after.player.moment = 5;
      after.controller.keyPress({ key: 'm', shift: false });

      await settle();
      expect(recordFor('youtube:dQw4w9WgXcQ')?.markers.map((m) => m.moment)).toEqual([30, 5]);
    });

    it('records when the Video was last opened, on a revisit with the tool on', async () => {
      await switchOn();
      press('m');
      clock.ms = 90_000;

      const after = await reload();
      expect(recordFor('youtube:dQw4w9WgXcQ')?.lastOpened).toBe(0);
      await after.switchOn();

      expect(recordFor('youtube:dQw4w9WgXcQ')?.lastOpened).toBe(90_000);
    });

    it('records when a practised Video was opened by moving to it with the tool on', async () => {
      await switchOn();
      press('m');
      await controller.videoChanged({ address: OTHER_VIDEO, player });
      clock.ms = 90_000;

      await controller.videoChanged({ address: YOUTUBE_VIDEO, player });

      await settle();
      expect(recordFor('youtube:dQw4w9WgXcQ')?.lastOpened).toBe(90_000);
    });

    describe('while the tool is off', () => {
      it('never reads or writes the Store, however many Videos come and go', async () => {
        store.records.set('youtube:dQw4w9WgXcQ', {
          videoId: 'youtube:dQw4w9WgXcQ',
          address: YOUTUBE_VIDEO,
          title: null,
          lastOpened: 0,
          markers: [{ id: 'a', name: 'Marker 1', moment: 5 }],
          loops: [],
        });

        await controller.videoChanged({ address: OTHER_VIDEO, player });
        await controller.videoChanged({ address: YOUTUBE_VIDEO, player });
        await controller.videoChanged(null);
        controller.tick();

        expect(store.loads).toBe(0);
        expect(store.saves).toBe(0);
        expect(recordFor('youtube:dQw4w9WgXcQ')?.lastOpened).toBe(0);
      });

      it('stops touching the Store once switched off, forgetting the Markers', async () => {
        await switchOn();
        player.moment = 30;
        press('m');
        await settle();
        press('`');
        const loadsBefore = store.loads;
        const savesBefore = store.saves;

        await controller.videoChanged({ address: OTHER_VIDEO, player });
        await controller.videoChanged({ address: YOUTUBE_VIDEO, player });

        expect(store.loads).toBe(loadsBefore);
        expect(store.saves).toBe(savesBefore);
      });

      it('reads the Store afresh on switching back on, picking up changes made in another tab', async () => {
        await switchOn();
        press('`');
        const otherTab = await reload();
        await otherTab.switchOn();
        otherTab.player.moment = 44;
        otherTab.controller.keyPress({ key: 'm', shift: false });

        await settle();
        await switchOn();
        press('1');

        expect(player.moment).toBe(44);
      });
    });

    it('lets a key pressed right after switching on wait for the saved Markers rather than overwriting them', async () => {
      await switchOn();
      player.moment = 30;
      press('m');
      const slowStore = new FakeStore();
      slowStore.records = store.records;
      let release!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      const originalLoad = slowStore.load.bind(slowStore);
      slowStore.load = async (videoId) => {
        await gate;
        return originalLoad(videoId);
      };
      const slow = await reload(YOUTUBE_VIDEO, slowStore);

      slow.controller.keyPress({ key: '`', shift: false });
      expect(slow.controller.keyPress({ key: 'm', shift: false })).toEqual({ handled: true });
      expect(slow.controller.keyPress({ key: '1', shift: false })).toEqual({ handled: true });
      expect(slowStore.records.get('youtube:dQw4w9WgXcQ')?.markers).toHaveLength(1);

      release();
      await settle();

      expect(slowStore.records.get('youtube:dQw4w9WgXcQ')?.markers.map((m) => m.moment)).toEqual([30, 0]);
      // The two Markers are now 0:00.0 and 0:30.0, so `1` jumped to the new one at the start.
      expect(slow.player.moment).toBe(0);
    });

    it('drops keys that were waiting if the tool is switched off before the Markers arrive', async () => {
      await switchOn();
      press('m');
      const slowStore = new FakeStore();
      slowStore.records = store.records;
      let release!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      const originalLoad = slowStore.load.bind(slowStore);
      slowStore.load = async (videoId) => {
        await gate;
        return originalLoad(videoId);
      };
      const slow = await reload(YOUTUBE_VIDEO, slowStore);
      slow.controller.keyPress({ key: '`', shift: false });
      slow.controller.keyPress({ key: 'm', shift: false });

      slow.controller.keyPress({ key: '`', shift: false });
      release();
      await settle();

      expect(slowStore.records.get('youtube:dQw4w9WgXcQ')?.markers).toHaveLength(1);
      expect(slowStore.saves).toBe(0);
    });

    it('ignores a load that finishes after the Video has changed again', async () => {
      await switchOn();
      player.moment = 30;
      press('m');
      const lateStore = new FakeStore();
      lateStore.records = store.records;
      let release!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      const originalLoad = lateStore.load.bind(lateStore);
      lateStore.load = async (videoId) => {
        if (videoId === 'youtube:dQw4w9WgXcQ') await gate;
        return originalLoad(videoId);
      };
      const reloaded = createPracticeController({ store: lateStore, clock });
      const reloadedPlayer = new FakePlayer();
      reloaded.keyPress({ key: '`', shift: false });
      const first = reloaded.videoChanged({ address: YOUTUBE_VIDEO, player: reloadedPlayer });
      await reloaded.videoChanged({ address: OTHER_VIDEO, player: reloadedPlayer });
      release();
      await first;

      reloaded.keyPress({ key: '1', shift: false });
      expect(reloadedPlayer.moment).toBe(0);
      expect(reloaded.view().popup).toBe('No Marker 1');
    });

    it('says so, and adds nothing, when the saved Markers cannot be loaded', async () => {
      const brokenStore = new FakeStore();
      brokenStore.load = async () => {
        throw new Error('storage unavailable');
      };
      const broken = await reload(YOUTUBE_VIDEO, brokenStore);
      await broken.switchOn();

      expect(broken.controller.keyPress({ key: 'm', shift: false })).toEqual({ handled: true });

      expect(broken.controller.view().popup).toBe("Could not load this Video's Markers and Loops");
      expect(brokenStore.records.size).toBe(0);
    });

    it('tries loading again the next time the tool is switched on', async () => {
      let failing = true;
      const flakyStore = new FakeStore();
      const originalLoad = flakyStore.load.bind(flakyStore);
      flakyStore.load = async (videoId) => {
        if (failing) throw new Error('storage unavailable');
        return originalLoad(videoId);
      };
      const flaky = await reload(YOUTUBE_VIDEO, flakyStore);
      await flaky.switchOn();
      flaky.controller.keyPress({ key: '`', shift: false });
      failing = false;
      await flaky.switchOn();

      flaky.controller.keyPress({ key: 'm', shift: false });

      expect(flaky.controller.view().popup).toBe('Marker 1 added at 0:00.0');
    });

    it('says so when a Marker cannot be saved', async () => {
      const brokenStore = new FakeStore();
      brokenStore.save = async () => {
        throw new Error('storage full');
      };
      const broken = await reload(YOUTUBE_VIDEO, brokenStore);
      await broken.switchOn();

      broken.controller.keyPress({ key: 'm', shift: false });
      await settle();

      expect(broken.controller.view().popup).toBe("Could not save this Video's Markers and Loops");
    });
  });

  describe('making a Loop with [ and ]', () => {
    const press = (key: string) => controller.keyPress({ key, shift: false });

    beforeEach(async () => {
      press('`');
      await settle();
    });

    it('makes an Active Loop with Pre-roll that starts from its beginning and repeats', () => {
      player.moment = 4.35;
      expect(press('[')).toEqual({ handled: true });
      player.moment = 6;
      expect(press(']')).toEqual({ handled: true });

      expect(player.moment).toBe(4.3);
      expect(controller.view().badge?.loop).toBe('Loop 1 0:04.3–0:06.0');
      expect(controller.view().popup).toBe('Loop 1 made: 0:04.3–0:06.0');

      player.moment = 5.9;
      controller.tick();
      expect(player.moment).toBe(5.9);

      player.moment = 6;
      controller.tick();
      expect(player.moment).toBe(4.3);
    });

    it('keeps repeating a Loop that ends at the very end of the Video, where playback has stopped', () => {
      player.length = 10;
      player.moment = 7.65;
      press('[');
      player.moment = 10;
      press(']');
      player.moment = 10;
      player.isPaused = true;

      controller.tick();

      expect(player.moment).toBe(7.6);
      expect(player.isPaused).toBe(false);
    });

    it('leaves a Video the musician paused inside the Loop paused', () => {
      player.moment = 4.2;
      press('[');
      player.moment = 6;
      press(']');
      player.moment = 5;
      player.isPaused = true;

      controller.tick();

      expect(player.moment).toBe(5);
      expect(player.isPaused).toBe(true);
    });

    it('never moves the start before 0:00', () => {
      player.moment = 0.03;
      press('[');
      player.moment = 3;
      press(']');

      expect(controller.view().badge?.loop).toBe('Loop 1 0:00.0–0:03.0');
      expect(player.moment).toBe(0);
    });

    it('refuses ] with no [ before it, with a pop-up and no Loop', () => {
      player.moment = 6;

      expect(press(']')).toEqual({ handled: true });

      expect(controller.view().popup).toBe('Press [ first to mark where the Loop starts');
      expect(controller.view().badge?.loop).toBeNull();
      expect(player.moment).toBe(6);
    });

    it('refuses ] at or before the moment [ was pressed, keeping the start so ] can be tried again', () => {
      player.moment = 5.05;
      press('[');
      player.moment = 4.5;
      press(']');

      expect(controller.view().popup).toBe('The end must come after the start (0:05.0)');
      expect(controller.view().badge?.loop).toBeNull();

      player.moment = 7;
      press(']');
      expect(controller.view().badge?.loop).toBe('Loop 1 0:05.0–0:07.0');
    });

    it('uses a fresh [ for the next Loop, not the previous one', () => {
      player.moment = 5.05;
      press('[');
      player.moment = 7;
      press(']');
      player.moment = 9;
      press(']');

      expect(controller.view().popup).toBe('Press [ first to mark where the Loop starts');
      expect(controller.view().badge?.loop).toBe('Loop 1 0:05.0–0:07.0');
    });
  });

  describe('trimming the Active Loop with , . < >', () => {
    const press = (key: string, repeat = false) => controller.keyPress({ key, shift: key === '<' || key === '>', repeat });

    beforeEach(async () => {
      press('`');
      await settle();
    });

    it('moves the start 0.1s earlier or later, and the end likewise, showing the new edges', () => {
      makeLoop(4, 6);

      expect(press(',')).toEqual({ handled: true });
      expect(controller.view().badge?.loop).toBe('Loop 1 0:03.9–0:06.0');
      expect(controller.view().popup).toBe('Loop 1: 0:03.9–0:06.0');

      press('.');
      press('.');
      expect(controller.view().badge?.loop).toBe('Loop 1 0:04.1–0:06.0');

      press('<');
      expect(controller.view().badge?.loop).toBe('Loop 1 0:04.1–0:05.9');
      press('>');
      press('>');
      expect(controller.view().badge?.loop).toBe('Loop 1 0:04.1–0:06.1');
    });

    it('keeps going while the key is held down', () => {
      makeLoop(4, 6);

      for (let i = 0; i < 5; i++) press(',', i > 0);

      expect(controller.view().badge?.loop).toBe('Loop 1 0:03.5–0:06.0');
    });

    it('does not move the start before 0:00', () => {
      makeLoop(0.1, 2);

      press(',');
      press(',');

      expect(controller.view().badge?.loop).toBe('Loop 1 0:00.0–0:02.0');
    });

    it('does not move the end past the end of the Video', () => {
      player.length = 10;
      makeLoop(8, 9.95);

      press('>');
      press('>');

      expect(controller.view().badge?.loop).toBe('Loop 1 0:08.0–0:10.0');
    });

    it('keeps the start before the end, from either side', () => {
      makeLoop(5, 5.5);

      for (let i = 0; i < 20; i++) press('.');
      expect(controller.view().badge?.loop).toBe('Loop 1 0:05.4–0:05.5');

      for (let i = 0; i < 20; i++) press('<');
      expect(controller.view().badge?.loop).toBe('Loop 1 0:05.4–0:05.5');
    });

    it('says so, and moves nothing, when no Loop is active', () => {
      expect(press(',')).toEqual({ handled: true });

      expect(controller.view().popup).toBe('No Active Loop');
    });

    it('is left to the site while the tool is off, or with no Video to control', () => {
      controller.videoChanged(null);
      expect(press(',')).toEqual({ handled: false });

      controller.videoChanged({ address: YOUTUBE_VIDEO, player });
      press('`');
      expect(press('<')).toEqual({ handled: false });
    });
  });

  describe('switching Loops on and off with L, and restarting with R', () => {
    const press = (key: string, repeat = false) => controller.keyPress({ key, shift: false, repeat });

    beforeEach(async () => {
      press('`');
      await settle();
    });

    it('L switches the Active Loop off, so playback runs on past its end', () => {
      makeLoop(4, 6);

      expect(press('l')).toEqual({ handled: true });

      expect(controller.view().badge?.loop).toBeNull();
      expect(controller.view().popup).toBe('Loop 1 off');
      player.moment = 7;
      controller.tick();
      expect(player.moment).toBe(7);
    });

    it('L switches the most recent Loop back on when none is active', () => {
      makeLoop(4, 6);
      makeLoop(10, 12);
      press('L');

      press('L');

      expect(controller.view().badge?.loop).toBe('Loop 2 0:10.0–0:12.0');
      expect(controller.view().popup).toBe('Loop 2 on');
      player.moment = 12;
      controller.tick();
      expect(player.moment).toBe(10);
    });

    it('L does one thing per press, not one per auto-repeat while the key is held', () => {
      makeLoop(4, 6);

      press('l');
      expect(press('l', true)).toEqual({ handled: true });

      expect(controller.view().badge?.loop).toBeNull();
    });

    it('says so when there is no Loop to switch on', () => {
      expect(press('l')).toEqual({ handled: true });

      expect(controller.view().popup).toBe('No Loops yet');
    });

    it('has at most one Active Loop: making another replaces it', () => {
      makeLoop(4, 6);
      makeLoop(10, 12);

      expect(controller.view().badge?.loop).toBe('Loop 2 0:10.0–0:12.0');
      player.moment = 6;
      controller.tick();
      expect(player.moment).toBe(6);
    });

    it('R returns to the start of the Active Loop, playing or paused', () => {
      makeLoop(4, 6);
      player.moment = 5.5;
      player.isPaused = true;

      expect(press('r')).toEqual({ handled: true });

      expect(player.moment).toBe(4);
      expect(player.isPaused).toBe(true);
      expect(controller.view().popup).toBe('Back to the start of Loop 1 at 0:04.0');
    });

    it('R says so, and stays put, when no Loop is active', () => {
      makeLoop(4, 6);
      press('l');
      player.moment = 5.5;

      expect(press('r')).toEqual({ handled: true });

      expect(player.moment).toBe(5.5);
      expect(controller.view().popup).toBe('No Active Loop');
    });

    it('are left to the site while the tool is off, or with no Video to control', () => {
      controller.videoChanged(null);
      expect(press('l')).toEqual({ handled: false });
      expect(press('r')).toEqual({ handled: false });

      controller.videoChanged({ address: YOUTUBE_VIDEO, player });
      press('`');
      expect(press('l')).toEqual({ handled: false });
    });
  });

  describe('moving past the end of the Active Loop', () => {
    const press = (key: string, shift = false) => controller.keyPress({ key, shift });
    const addMarkerAt = (moment: number) => {
      player.moment = moment;
      press('m');
    };

    beforeEach(async () => {
      press('`');
      await settle();
    });

    it('switches the Loop off when a Nudge goes past its end, saying so', () => {
      makeLoop(4, 6);
      player.moment = 5.5;

      press('x', true);

      expect(player.moment).toBe(10.5);
      expect(controller.view().badge?.loop).toBeNull();
      expect(controller.view().popup).toBe('Loop 1 switched off (moved past its end)');
      controller.tick();
      expect(player.moment).toBe(10.5);
    });

    it('switches the Loop off when a Marker jump goes past its end, saying so', () => {
      addMarkerAt(20);
      makeLoop(4, 6);

      press('1');

      expect(player.moment).toBe(20);
      expect(controller.view().badge?.loop).toBeNull();
      expect(controller.view().popup).toBe('Jumped to Marker 1 at 0:20.0 · Loop 1 switched off (moved past its end)');
    });

    it('keeps the Loop on when moving within it, before its start, or exactly to its end', () => {
      addMarkerAt(1);
      makeLoop(4, 6);
      player.moment = 5;

      press('s');
      press('1');
      expect(controller.view().badge?.loop).toBe('Loop 1 0:04.0–0:06.0');

      player.moment = 5;
      press('x');
      expect(player.moment).toBe(6);
      expect(controller.view().badge?.loop).toBe('Loop 1 0:04.0–0:06.0');
    });

    it('does nothing about it when no Loop is active', () => {
      makeLoop(4, 6);
      press('l');
      player.moment = 5.5;

      press('x', true);

      expect(controller.view().popup).toBe('Loop 1 off');
    });
  });

  describe('remembering Loops', () => {
    const OTHER_VIDEO = 'https://www.youtube.com/watch?v=abcdefghijk';
    const VIDEO_ID = 'youtube:dQw4w9WgXcQ';
    const press = (key: string) => controller.keyPress({ key, shift: false });
    const recordFor = (videoId: string) => store.records.get(videoId);
    // The finder starts with the tool and reports the Video straight away.
    const switchOn = async (address = YOUTUBE_VIDEO) => {
      press('`');
      await controller.videoChanged({ address, player });
      await settle();
    };

    /** A fresh controller with the tool off, as after a page reload, sharing the same Store. */
    async function reload(sharedStore: FakeStore = store) {
      // A reload comes after the changes already made have been saved.
      await settle();
      const reloaded = createPracticeController({ store: sharedStore, clock });
      const reloadedPlayer = new FakePlayer();
      await reloaded.videoChanged({ address: YOUTUBE_VIDEO, player: reloadedPlayer });
      reloaded.keyPress({ key: '`', shift: false });
      await settle();
      return { controller: reloaded, player: reloadedPlayer, press: (key: string) => reloaded.keyPress({ key, shift: false }) };
    }

    it("saves each Loop's ID, name, start and end in the Video's record", async () => {
      await switchOn();
      makeLoop(4, 6);
      makeLoop(10, 12);

      await settle();
      const loops = recordFor(VIDEO_ID)!.loops;
      expect(loops).toMatchObject([
        { name: 'Loop 1', start: 4, end: 6 },
        { name: 'Loop 2', start: 10, end: 12 },
      ]);
      expect(new Set(loops.map((loop) => loop.id)).size).toBe(2);
    });

    it('saves a trim', async () => {
      await switchOn();
      makeLoop(4, 6);

      press(',');
      press('<');

      await settle();
      expect(recordFor(VIDEO_ID)!.loops).toMatchObject([{ start: 3.9, end: 5.9 }]);
    });

    it('brings the Loops back after a page reload, in free play until L switches one on', async () => {
      await switchOn();
      makeLoop(4, 6);
      makeLoop(10, 12);

      const after = await reload();
      expect(after.controller.view().badge?.loop).toBeNull();
      after.player.moment = 13;
      after.controller.tick();
      expect(after.player.moment).toBe(13);

      after.press('l');
      expect(after.controller.view().badge?.loop).toBe('Loop 2 0:10.0–0:12.0');
    });

    it('brings the Loops back when moving away to another Video and then returning', async () => {
      await switchOn();
      makeLoop(4, 6);

      await controller.videoChanged({ address: OTHER_VIDEO, player });
      expect(controller.view().badge?.loop).toBeNull();
      press('l');
      expect(controller.view().popup).toBe('No Loops yet');

      await controller.videoChanged({ address: YOUTUBE_VIDEO, player });
      press('l');
      expect(controller.view().badge?.loop).toBe('Loop 1 0:04.0–0:06.0');
    });

    it('drops a [ that was never finished when the Video changes or the tool is switched off', async () => {
      await switchOn();
      player.moment = 5;
      press('[');
      await controller.videoChanged({ address: OTHER_VIDEO, player });
      player.moment = 7;
      press(']');
      expect(controller.view().popup).toBe('Press [ first to mark where the Loop starts');

      press('[');
      press('`');
      // Back on at the Video it was marked on, so only switching off can have dropped the [.
      await switchOn(OTHER_VIDEO);
      press(']');
      expect(controller.view().popup).toBe('Press [ first to mark where the Loop starts');
    });

    it('names the next Loop one more than the highest auto-numbered one', async () => {
      await switchOn();
      makeLoop(4, 6);
      makeLoop(10, 12);

      const after = await reload();
      after.player.moment = 2.05;
      after.press('[');
      after.player.moment = 3;
      after.press(']');

      expect(after.controller.view().badge?.loop).toBe('Loop 3 0:02.0–0:03.0');
    });

    it('keeps the saved Markers and Loops when the other kind is added, in either order', async () => {
      await switchOn();
      player.moment = 30;
      press('m');
      makeLoop(4, 6);

      const after = await reload();
      after.player.moment = 40;
      after.press('m');
      after.player.moment = 8;
      after.press('[');
      after.player.moment = 9;
      after.press(']');

      await settle();
      expect(recordFor(VIDEO_ID)!.markers.map((marker) => marker.moment)).toEqual([30, 40]);
      expect(recordFor(VIDEO_ID)!.loops.map((loop) => loop.name)).toEqual(['Loop 1', 'Loop 2']);
    });

    it('lets [ pressed right after switching on wait for the saved Loops, so the Loop it leads to is added to them', async () => {
      await switchOn();
      makeLoop(4, 6);
      const slowStore = new FakeStore();
      slowStore.records = store.records;
      let release!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      const originalLoad = slowStore.load.bind(slowStore);
      slowStore.load = async (videoId) => {
        await gate;
        return originalLoad(videoId);
      };
      const slow = createPracticeController({ store: slowStore, clock });
      const slowPlayer = new FakePlayer();
      await slow.videoChanged({ address: YOUTUBE_VIDEO, player: slowPlayer });
      slow.keyPress({ key: '`', shift: false });
      slowPlayer.moment = 2;
      slow.keyPress({ key: '[', shift: false });

      release();
      await settle();
      slowPlayer.moment = 3;
      slow.keyPress({ key: ']', shift: false });
      await settle();

      expect(slowStore.records.get(VIDEO_ID)!.loops.map((loop) => loop.name)).toEqual(['Loop 1', 'Loop 2']);
    });

    it('stops repeating the Loop once the tool is switched off', async () => {
      await switchOn();
      makeLoop(4, 6);

      press('`');
      player.moment = 7;
      controller.tick();

      expect(player.moment).toBe(7);
    });
  });

  describe('the Gap between Loop repeats with G', () => {
    const press = (key: string, repeat = false) => controller.keyPress({ key, shift: false, repeat });

    beforeEach(() => {
      press('`');
    });

    /** Makes a Loop from 10s to 20s, sets a Gap of `gapSeconds` (G pressed that many times), and plays to just before its end. */
    const playLoopWithGap = (gapSeconds: number) => {
      makeLoop(10, 20);
      for (let i = 0; i < gapSeconds; i++) press('g');
      player.moment = 19.99;
      controller.tick();
    };
    /** The Video plays on to the Loop's end. */
    const reachLoopEnd = () => {
      player.moment = 20.01;
      controller.tick();
    };

    it('cycles through 1, 2 and 3 seconds and back to none, telling the musician', () => {
      expect(press('g')).toEqual({ handled: true });
      expect(controller.view().popup).toBe('Gap 1s');
      press('g');
      expect(controller.view().popup).toBe('Gap 2s');
      press('g');
      expect(controller.view().popup).toBe('Gap 3s');
      press('g');
      expect(controller.view().popup).toBe('Gap off');
    });

    it('shows the Gap setting on the badge, and nothing while there is none', () => {
      expect(controller.view().badge).toMatchObject({ gap: null });

      press('g');
      press('g');

      expect(controller.view().badge).toMatchObject({ gap: 'Gap 2s' });
    });

    it('is cycled once per press, not by holding the key down', () => {
      press('g');
      press('g', true);
      press('g', true);

      expect(controller.view().badge).toMatchObject({ gap: 'Gap 1s' });
    });

    it('leaves G to the site while the tool is off', () => {
      press('`');

      expect(press('g')).toEqual({ handled: false });
    });

    it('turns a Loop back at once with no Gap', () => {
      playLoopWithGap(0);

      reachLoopEnd();

      expect(player.moment).toBe(10);
      expect(player.isPaused).toBe(false);
    });

    it('pauses at the end of the Active Loop for the length of the Gap, then restarts it from its start', () => {
      playLoopWithGap(2);

      reachLoopEnd();
      expect(player.isPaused).toBe(true);
      expect(player.moment).toBe(20.01);

      clock.advance(1999);
      controller.tick();
      expect(player.isPaused).toBe(true);
      expect(player.moment).toBe(20.01);

      clock.advance(1);
      controller.tick();
      expect(player.isPaused).toBe(false);
      expect(player.moment).toBe(10);
    });

    it('waits out a Gap on every repeat', () => {
      playLoopWithGap(1);
      reachLoopEnd();
      clock.advance(1000);
      controller.tick();

      player.moment = 20.01;
      controller.tick();

      expect(player.isPaused).toBe(true);
      clock.advance(1000);
      controller.tick();
      expect(player.moment).toBe(10);
      expect(player.isPaused).toBe(false);
    });

    it('shows on the badge that a Gap is running, counting down', () => {
      playLoopWithGap(3);
      reachLoopEnd();
      expect(controller.view().badge).toMatchObject({ gap: 'Gap 3s: 3.0s left' });

      clock.advance(1250);
      controller.tick();

      expect(controller.view().badge).toMatchObject({ gap: 'Gap 3s: 1.8s left' });

      clock.advance(1750);
      controller.tick();

      expect(controller.view().badge).toMatchObject({ gap: 'Gap 3s' });
    });

    it('still shows a running Gap on the badge when the setting is changed meanwhile', () => {
      playLoopWithGap(2);
      reachLoopEnd();

      press('g');
      press('g');

      expect(controller.view().badge).toMatchObject({ gap: 'Gap 2s: 2.0s left' });
      clock.advance(2000);
      controller.tick();
      expect(player.moment).toBe(10);
      expect(controller.view().badge).toMatchObject({ gap: null });
    });

    it('ends early when the Video is played from outside the tool, restarting the Loop at once', () => {
      playLoopWithGap(2);
      reachLoopEnd();

      player.play();
      controller.tick();

      expect(player.isPaused).toBe(false);
      expect(player.moment).toBe(10);
      clock.advance(1);
      controller.tick();
      expect(player.isPaused).toBe(false);
    });

    it('is cancelled by Space, leaving the Video paused at the start of the Loop', () => {
      playLoopWithGap(2);
      reachLoopEnd();

      expect(press(' ')).toEqual({ handled: true });

      expect(player.isPaused).toBe(true);
      expect(player.moment).toBe(10);
      expect(controller.view().badge).toMatchObject({ gap: 'Gap 2s' });
      clock.advance(5000);
      controller.tick();
      expect(player.isPaused).toBe(true);
    });

    it('lets the next Space play the Loop again from its start', () => {
      playLoopWithGap(2);
      reachLoopEnd();
      press(' ');

      press(' ');
      controller.tick();

      expect(player.isPaused).toBe(false);
      expect(player.moment).toBe(10);
    });

    it('is cancelled when the Active Loop is switched off, leaving the Video paused', () => {
      playLoopWithGap(2);
      reachLoopEnd();

      press('l');
      controller.tick();
      clock.advance(5000);
      controller.tick();

      expect(player.isPaused).toBe(true);
      expect(player.moment).toBe(20.01);
    });

    it('is cancelled by moving elsewhere in the Video', () => {
      playLoopWithGap(2);
      reachLoopEnd();

      press('r');
      controller.tick();
      clock.advance(5000);
      controller.tick();

      expect(player.isPaused).toBe(true);
      expect(player.moment).toBe(10);
    });

    it('is cancelled by switching the tool off, which also clears the Gap setting', () => {
      playLoopWithGap(2);
      reachLoopEnd();

      press('`');
      clock.advance(5000);
      controller.tick();
      expect(player.isPaused).toBe(true);

      press('`');
      expect(controller.view().badge).toMatchObject({ gap: null });
    });

    it('does nothing when no Loop is active', () => {
      press('g');
      player.moment = 30;

      controller.tick();

      expect(player.isPaused).toBe(false);
      expect(controller.view().badge).toMatchObject({ gap: 'Gap 1s' });
    });

    it('is kept when the Video changes, but a running Gap does not carry over', async () => {
      playLoopWithGap(2);
      reachLoopEnd();
      const next = new FakePlayer();

      await controller.videoChanged({ address: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', player: next });
      clock.advance(5000);
      controller.tick();

      expect(controller.view().badge).toMatchObject({ gap: 'Gap 2s' });
      expect(player.isPaused).toBe(true);
      expect(next.isPaused).toBe(false);
    });

    it('is not saved with the Video', async () => {
      playLoopWithGap(2);
      await settle();

      const fresh = createPracticeController({ store, clock });
      await fresh.videoChanged({ address: YOUTUBE_VIDEO, player });
      fresh.keyPress({ key: '`', shift: false });

      expect(fresh.view().badge).toMatchObject({ gap: null });
    });
  });

  describe('the panel with P', () => {
    const VIDEO_ID = 'youtube:dQw4w9WgXcQ';
    const press = (key: string, repeat = false) => controller.keyPress({ key, shift: false, repeat });
    const addMarkerAt = (moment: number) => {
      player.moment = moment;
      press('m');
    };
    const panel = () => controller.view().panel;
    const markerId = (name: string) => panel()!.markers.find((marker) => marker.name === name)!.id;
    const loopId = (name: string) => panel()!.loops.find((loop) => loop.name === name)!.id;

    beforeEach(async () => {
      press('`');
      await settle();
    });

    describe('opening and closing', () => {
      it('is closed until P opens it, and a second P closes it, keeping the key from the site', () => {
        expect(panel()).toBeNull();

        expect(press('p')).toEqual({ handled: true });
        expect(panel()).not.toBeNull();

        expect(press('p')).toEqual({ handled: true });
        expect(panel()).toBeNull();
      });

      it('also works when Caps Lock capitalises the letter', () => {
        press('P');

        expect(panel()).not.toBeNull();
      });

      it('toggles once per press, not once per auto-repeat while the key is held', () => {
        press('p');
        expect(press('p', true)).toEqual({ handled: true });
        expect(press('p', true)).toEqual({ handled: true });

        expect(panel()).not.toBeNull();
      });

      it('is left to the site while the tool is off, and closes when the tool is switched off', () => {
        press('p');
        press('`');
        expect(panel()).toBeNull();
        expect(press('p')).toEqual({ handled: false });

        press('`');
        expect(panel()).toBeNull();
      });

      it('opens with no Video to control, with nothing listed', () => {
        controller.videoChanged(null);

        press('p');

        expect(panel()).toEqual({ markers: [], loops: [] });
      });
    });

    describe('listing the current Video', () => {
      it('lists Markers in time order with their times and the number key that jumps to each', () => {
        addMarkerAt(30);
        addMarkerAt(10.46);
        addMarkerAt(20);
        press('p');

        expect(panel()!.markers).toMatchObject([
          { name: 'Marker 2', moment: '0:10.4', number: 1 },
          { name: 'Marker 3', moment: '0:20.0', number: 2 },
          { name: 'Marker 1', moment: '0:30.0', number: 3 },
        ]);
      });

      it('gives Markers beyond the ninth no number key', () => {
        for (let moment = 1; moment <= 10; moment++) addMarkerAt(moment);
        press('p');

        const numbers = panel()!.markers.map((marker) => marker.number);
        expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, null]);
      });

      it('lists Loops in the order they were made with their edges, marking the Active Loop', () => {
        makeLoop(4, 6);
        makeLoop(10, 12.5);
        press('p');

        expect(panel()!.loops).toMatchObject([
          { name: 'Loop 1', start: '0:04.0', end: '0:06.0', active: false },
          { name: 'Loop 2', start: '0:10.0', end: '0:12.5', active: true },
        ]);
      });

      it('updates as Markers and Loops change', () => {
        press('p');
        expect(panel()).toEqual({ markers: [], loops: [] });

        addMarkerAt(5);
        makeLoop(4, 6);
        expect(panel()!.markers).toMatchObject([{ name: 'Marker 1' }]);
        expect(panel()!.loops).toMatchObject([{ name: 'Loop 1', start: '0:04.0', end: '0:06.0' }]);

        press(',');
        expect(panel()!.loops).toMatchObject([{ start: '0:03.9' }]);

        press('l');
        expect(panel()!.loops).toMatchObject([{ active: false }]);
      });

      it("lists only the current Video's Markers and Loops", async () => {
        addMarkerAt(5);
        press('p');

        await controller.videoChanged({ address: 'https://www.youtube.com/watch?v=abcdefghijk', player });

        expect(panel()).toEqual({ markers: [], loops: [] });
      });

      it('stays open as the Video changes', async () => {
        press('p');

        await controller.videoChanged({ address: 'https://www.youtube.com/watch?v=abcdefghijk', player });

        expect(panel()).not.toBeNull();
      });
    });

    describe('renaming', () => {
      it('renames a Marker, saves it, and keeps its place in time order', async () => {
        addMarkerAt(10);
        addMarkerAt(20);
        press('p');

        controller.panelCommand({ type: 'rename', item: 'marker', id: markerId('Marker 2'), name: 'bar 9 fill' });
        await settle();

        expect(panel()!.markers).toMatchObject([{ name: 'Marker 1' }, { name: 'bar 9 fill' }]);
        expect(store.records.get(VIDEO_ID)!.markers).toMatchObject([{ name: 'Marker 1' }, { name: 'bar 9 fill' }]);
      });

      it('renames a Loop, saves it, and shows the new name on the badge', async () => {
        makeLoop(4, 6);
        press('p');

        controller.panelCommand({ type: 'rename', item: 'loop', id: loopId('Loop 1'), name: 'intro riff' });
        await settle();

        expect(panel()!.loops).toMatchObject([{ name: 'intro riff' }]);
        expect(controller.view().badge?.loop).toBe('intro riff 0:04.0–0:06.0');
        expect(store.records.get(VIDEO_ID)!.loops).toMatchObject([{ name: 'intro riff', start: 4, end: 6 }]);
      });

      it('trims the name, and keeps the old one if the new name is blank', () => {
        addMarkerAt(10);
        press('p');
        const id = markerId('Marker 1');

        controller.panelCommand({ type: 'rename', item: 'marker', id, name: '  verse lick  ' });
        expect(panel()!.markers).toMatchObject([{ name: 'verse lick' }]);

        controller.panelCommand({ type: 'rename', item: 'marker', id, name: '   ' });
        expect(panel()!.markers).toMatchObject([{ name: 'verse lick' }]);
      });

      it('ignores a Marker or Loop that is no longer there', () => {
        press('p');

        controller.panelCommand({ type: 'rename', item: 'marker', id: 'gone', name: 'x' });
        controller.panelCommand({ type: 'rename', item: 'loop', id: 'gone', name: 'x' });

        expect(panel()).toEqual({ markers: [], loops: [] });
      });
    });

    describe('deleting', () => {
      it('deletes a Marker, saves it, and renumbers the keys that jump to the rest', async () => {
        addMarkerAt(10);
        addMarkerAt(20);
        addMarkerAt(30);
        press('p');

        controller.panelCommand({ type: 'delete', item: 'marker', id: markerId('Marker 1') });
        await settle();

        expect(panel()!.markers).toMatchObject([
          { name: 'Marker 2', number: 1 },
          { name: 'Marker 3', number: 2 },
        ]);
        expect(store.records.get(VIDEO_ID)!.markers).toMatchObject([{ name: 'Marker 2' }, { name: 'Marker 3' }]);
        press('1');
        expect(player.moment).toBe(20);
      });

      it('deletes a Loop and saves it', async () => {
        makeLoop(4, 6);
        makeLoop(10, 12);
        press('p');

        controller.panelCommand({ type: 'delete', item: 'loop', id: loopId('Loop 1') });
        await settle();

        expect(panel()!.loops).toMatchObject([{ name: 'Loop 2' }]);
        expect(store.records.get(VIDEO_ID)!.loops).toMatchObject([{ name: 'Loop 2' }]);
      });

      it('leaves free play when the Active Loop is deleted, and does not bring it back with L', () => {
        makeLoop(4, 6);
        press('p');

        controller.panelCommand({ type: 'delete', item: 'loop', id: loopId('Loop 1') });

        expect(controller.view().badge?.loop).toBeNull();
        player.moment = 7;
        controller.tick();
        expect(player.moment).toBe(7);
        press('l');
        expect(controller.view().popup).toBe('No Loops yet');
      });

      it('leaves the Active Loop running when a different Loop is deleted', () => {
        makeLoop(4, 6);
        makeLoop(10, 12);
        press('p');

        controller.panelCommand({ type: 'delete', item: 'loop', id: loopId('Loop 1') });

        expect(controller.view().badge?.loop).toBe('Loop 2 0:10.0–0:12.0');
      });

      it('names the next Marker one more than the highest number left after a delete', () => {
        addMarkerAt(10);
        addMarkerAt(20);
        addMarkerAt(30);
        press('p');

        controller.panelCommand({ type: 'delete', item: 'marker', id: markerId('Marker 3') });
        addMarkerAt(40);
        expect(controller.view().popup).toBe('Marker 3 added at 0:40.0');

        controller.panelCommand({ type: 'delete', item: 'marker', id: markerId('Marker 1') });
        addMarkerAt(50);
        expect(controller.view().popup).toBe('Marker 4 added at 0:50.0');
      });

      it('names the next Loop one more than the highest number left after a delete', () => {
        makeLoop(1, 2);
        makeLoop(3, 4);
        press('p');

        controller.panelCommand({ type: 'delete', item: 'loop', id: loopId('Loop 2') });
        makeLoop(5, 6);

        expect(panel()!.loops.map((loop) => loop.name)).toEqual(['Loop 1', 'Loop 2']);
      });

      it('ignores a Marker or Loop that is no longer there', () => {
        addMarkerAt(10);
        press('p');

        controller.panelCommand({ type: 'delete', item: 'marker', id: 'gone' });
        controller.panelCommand({ type: 'delete', item: 'loop', id: 'gone' });

        expect(panel()!.markers).toHaveLength(1);
      });
    });

    describe('jumping to a Marker', () => {
      it('jumps to the Marker that was clicked, with a pop-up', () => {
        addMarkerAt(12.46);
        addMarkerAt(30);
        player.moment = 50;
        press('p');

        controller.panelCommand({ type: 'jump', id: markerId('Marker 1') });

        expect(player.moment).toBe(12.46);
        expect(controller.view().popup).toBe('Jumped to Marker 1 at 0:12.4');
      });

      it('reaches a Marker beyond the ninth', () => {
        for (let moment = 1; moment <= 10; moment++) addMarkerAt(moment);
        player.moment = 40;
        press('p');

        controller.panelCommand({ type: 'jump', id: markerId('Marker 10') });

        expect(player.moment).toBe(10);
      });

      it("switches the Active Loop off when the Marker is past the Loop's end", () => {
        addMarkerAt(30);
        makeLoop(4, 6);
        press('p');

        controller.panelCommand({ type: 'jump', id: markerId('Marker 1') });

        expect(player.moment).toBe(30);
        expect(controller.view().badge?.loop).toBeNull();
        expect(controller.view().popup).toContain('Loop 1 switched off');
      });

      it('ignores a Marker that is no longer there', () => {
        player.moment = 5;
        press('p');

        controller.panelCommand({ type: 'jump', id: 'gone' });

        expect(player.moment).toBe(5);
      });
    });

    describe('activating a Loop', () => {
      it('makes the chosen Loop the Active Loop and starts it from its beginning', () => {
        makeLoop(4, 6);
        player.moment = 50;
        player.isPaused = true;
        press('l');
        press('p');

        controller.panelCommand({ type: 'activate', id: loopId('Loop 1') });

        expect(controller.view().badge?.loop).toBe('Loop 1 0:04.0–0:06.0');
        expect(panel()!.loops).toMatchObject([{ active: true }]);
        expect(player.moment).toBe(4);
        expect(controller.view().popup).toBe('Loop 1 on');
      });

      it('replaces the existing Active Loop, so only one Loop is active', () => {
        makeLoop(4, 6);
        makeLoop(10, 12);
        press('p');

        controller.panelCommand({ type: 'activate', id: loopId('Loop 1') });

        expect(panel()!.loops).toMatchObject([{ active: true }, { active: false }]);
        expect(controller.view().badge?.loop).toBe('Loop 1 0:04.0–0:06.0');
        // The Video repeats the newly chosen Loop, not the old one.
        player.moment = 6;
        controller.tick();
        expect(player.moment).toBe(4);
      });

      it('cancels a running Gap, leaving the Video paused at the new Loop start', () => {
        makeLoop(4, 6);
        makeLoop(10, 12);
        press('g');
        player.moment = 12;
        controller.tick();
        expect(player.isPaused).toBe(true);
        press('p');

        controller.panelCommand({ type: 'activate', id: loopId('Loop 1') });
        clock.advance(5000);
        controller.tick();

        expect(player.moment).toBe(4);
        expect(player.isPaused).toBe(true);
      });

      it('ignores a Loop that is no longer there', () => {
        makeLoop(4, 6);
        press('p');

        controller.panelCommand({ type: 'activate', id: 'gone' });

        expect(controller.view().badge?.loop).toBe('Loop 1 0:04.0–0:06.0');
      });
    });

    describe('commands while the tool is off', () => {
      it('are ignored, changing nothing in the Store', async () => {
        addMarkerAt(10);
        makeLoop(4, 6);
        press('p');
        const markerIdBefore = markerId('Marker 1');
        const loopIdBefore = loopId('Loop 1');
        press('`');
        await settle();
        const record = store.records.get(VIDEO_ID);
        const saves = store.saves;

        controller.panelCommand({ type: 'delete', item: 'marker', id: markerIdBefore });
        controller.panelCommand({ type: 'rename', item: 'loop', id: loopIdBefore, name: 'x' });
        await settle();

        expect(store.saves).toBe(saves);
        expect(store.records.get(VIDEO_ID)).toEqual(record);
      });
    });
  });

  describe('the Library in the panel', () => {
    const VIDEO_ID = 'youtube:dQw4w9WgXcQ';
    const OTHER_ID = 'youtube:abcdefghijk';
    const MINUTE = 60_000;
    const DAY = 24 * 60 * MINUTE;
    const press = (key: string) => controller.keyPress({ key, shift: false });
    const library = () => controller.view().library;
    const entries = () => {
      const view = library();
      if (view?.state !== 'ready') throw new Error(`The Library is ${view?.state ?? 'not shown'}`);
      return view.entries;
    };
    /** Lets held Store writes through one at a time, newest first, so writes sent out of order would show. */
    const releaseWrites = async () => {
      await settle();
      while (store.heldWrites.length) {
        store.heldWrites.pop()!();
        await settle();
      }
    };

    /** A saved record for another Video, as if practised earlier. */
    const savedRecord = (overrides: Partial<VideoRecord> & { videoId: string }): VideoRecord => ({
      address: `https://www.youtube.com/watch?v=${overrides.videoId.replace('youtube:', '')}`,
      title: null,
      lastOpened: 0,
      markers: [{ id: 'm', name: 'Marker 1', moment: 1 }],
      loops: [],
      ...overrides,
    });
    const keep = (...records: ReturnType<typeof savedRecord>[]) => records.forEach((record) => store.records.set(record.videoId, record));

    beforeEach(async () => {
      clock.ms = 10 * DAY;
      press('`');
      await settle();
    });

    describe('listing', () => {
      it('is not shown while the panel is closed or the tool is off', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));
        expect(library()).toBeNull();

        press('p');
        await settle();
        expect(library()).not.toBeNull();

        press('p');
        expect(library()).toBeNull();

        press('p');
        press('`');
        expect(library()).toBeNull();
      });

      it('lists every Video with a Marker or Loop: title, platform, counts, last opened and a link back', async () => {
        keep(
          savedRecord({
            videoId: OTHER_ID,
            title: 'Blues in A, lesson 2',
            address: 'https://www.youtube.com/watch?v=abcdefghijk&t=30s',
            lastOpened: clock.ms - 3 * DAY,
            markers: [
              { id: 'a', name: 'Marker 1', moment: 1 },
              { id: 'b', name: 'Marker 2', moment: 2 },
            ],
            loops: [{ id: 'c', name: 'Loop 1', start: 1, end: 2 }],
          }),
        );

        press('p');
        await settle();

        expect(library()).toEqual({
          state: 'ready',
          entries: [
            {
              videoId: OTHER_ID,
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

      it('lists a Video that has only Loops', async () => {
        keep(savedRecord({ videoId: OTHER_ID, markers: [], loops: [{ id: 'c', name: 'Loop 1', start: 1, end: 2 }] }));

        press('p');
        await settle();

        expect(entries()).toMatchObject([{ videoId: OTHER_ID, markers: 0, loops: 1 }]);
      });

      it('leaves out a Video with no Markers or Loops', async () => {
        keep(savedRecord({ videoId: OTHER_ID, markers: [], loops: [] }));

        press('p');
        await settle();

        expect(entries()).toEqual([]);
      });

      it('shows the address when the Video has no known title', async () => {
        keep(savedRecord({ videoId: OTHER_ID, title: null, address: 'https://www.youtube.com/watch?v=abcdefghijk' }));

        press('p');
        await settle();

        expect(entries()[0]!.title).toBe('https://www.youtube.com/watch?v=abcdefghijk');
      });

      it('puts the most recently opened Video first', async () => {
        keep(
          savedRecord({ videoId: 'youtube:aaaaaaaaaaa', lastOpened: clock.ms - 5 * DAY }),
          savedRecord({ videoId: 'youtube:bbbbbbbbbbb', lastOpened: clock.ms - 1 * DAY }),
          savedRecord({ videoId: 'youtube:ccccccccccc', lastOpened: clock.ms - 9 * DAY }),
        );

        press('p');
        await settle();

        expect(entries().map((entry) => entry.videoId)).toEqual(['youtube:bbbbbbbbbbb', 'youtube:aaaaaaaaaaa', 'youtube:ccccccccccc']);
      });

      it('says how long ago each Video was opened, and gives the date after a month', async () => {
        const lastOpened = Date.UTC(2026, 0, 5, 23, 30);
        clock.ms = lastOpened + 40 * DAY;
        const openedAgo = (videoId: string, ago: number) => savedRecord({ videoId, lastOpened: clock.ms - ago });
        keep(
          openedAgo('youtube:aaaaaaaaaaa', 20_000),
          openedAgo('youtube:bbbbbbbbbbb', 5 * MINUTE),
          openedAgo('youtube:ccccccccccc', 3 * 60 * MINUTE),
          openedAgo('youtube:ddddddddddd', 1 * DAY),
          openedAgo('youtube:eeeeeeeeeee', 29 * DAY),
          openedAgo('youtube:fffffffffff', 40 * DAY),
        );

        press('p');
        await settle();

        const shown = Object.fromEntries(entries().map((entry) => [entry.videoId.slice(8, 9), entry.lastOpened]));
        expect(shown).toEqual({
          a: 'just now',
          b: '5 min ago',
          c: '3 hours ago',
          d: '1 day ago',
          e: '29 days ago',
          f: '2026-01-05',
        });
      });

      it('marks the Video on the page as the current one', async () => {
        player.moment = 10;
        press('m');
        keep(savedRecord({ videoId: OTHER_ID, lastOpened: clock.ms - DAY }));

        press('p');
        await settle();

        expect(entries()).toMatchObject([
          { videoId: VIDEO_ID, current: true, markers: 1 },
          { videoId: OTHER_ID, current: false },
        ]);
      });

      it('says it is loading until the Store answers, then lists', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));

        press('p');
        expect(library()).toEqual({ state: 'loading' });

        await settle();
        expect(library()!.state).toBe('ready');
      });

      it('drops an answer that arrives after the panel was closed', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));

        press('p');
        press('p');
        await settle();

        expect(library()).toBeNull();
        press('p');
        expect(library()).toEqual({ state: 'loading' });
      });

      it('keeps a newer answer when an older one arrives late, after the panel was closed and opened again', async () => {
        store.holdLists = true;
        press('p');
        await settle();
        press('p');
        keep(savedRecord({ videoId: OTHER_ID }));
        press('p');
        await settle();
        const [older, newer] = store.heldLists;

        newer!();
        await settle();
        older!();
        await settle();

        expect(entries().map((entry) => entry.videoId)).toEqual([OTHER_ID]);
      });

      it('says so when the Store cannot be read', async () => {
        store.failList = true;

        press('p');
        await settle();

        expect(library()).toEqual({ state: 'failed' });
      });

      it('waits for a change still being saved before reading the Library', async () => {
        store.holdWrites = true;
        player.moment = 10;
        press('m');
        press('p');
        await settle();
        expect(library()).toEqual({ state: 'loading' });

        await releaseWrites();

        expect(entries()).toMatchObject([{ videoId: VIDEO_ID, markers: 1 }]);
      });

      it('reads the Library again even when a change could not be saved', async () => {
        press('p');
        await settle();
        store.save = async () => {
          throw new Error('storage full');
        };
        // Saved meanwhile from another tab.
        keep(savedRecord({ videoId: OTHER_ID }));

        player.moment = 10;
        press('m');
        await settle();

        expect(entries().map((entry) => entry.videoId)).toEqual([OTHER_ID]);
        expect(controller.view().popup).toBe("Could not save this Video's Markers and Loops");
      });

      it('keeps up with Markers and Loops made while the panel is open', async () => {
        press('p');
        await settle();
        expect(entries()).toEqual([]);

        player.moment = 10;
        press('m');
        await settle();
        expect(entries()).toMatchObject([{ videoId: VIDEO_ID, markers: 1, loops: 0 }]);

        makeLoop(4, 6);
        await settle();
        expect(entries()).toMatchObject([{ videoId: VIDEO_ID, markers: 1, loops: 1 }]);
      });

      it('does not touch the Store for the Library while the panel is closed or the tool is off', async () => {
        player.moment = 10;
        press('m');
        await settle();
        press('`');
        await settle();

        expect(store.lists).toBe(0);
      });
    });

    describe('removal', () => {
      const markerId = () => controller.view().panel!.markers[0]!.id;
      const loopId = () => controller.view().panel!.loops[0]!.id;

      it('drops a Video from the Library, and its record from the Store, when its last Marker is deleted', async () => {
        player.moment = 10;
        press('m');
        press('p');
        await settle();
        expect(entries()).toHaveLength(1);

        controller.panelCommand({ type: 'delete', item: 'marker', id: markerId() });
        await settle();

        expect(entries()).toEqual([]);
        expect(store.records.has(VIDEO_ID)).toBe(false);
      });

      it('keeps the Video while a Loop is left, then drops it once the last Loop is deleted', async () => {
        player.moment = 10;
        press('m');
        makeLoop(4, 6);
        press('p');
        await settle();

        controller.panelCommand({ type: 'delete', item: 'marker', id: markerId() });
        await settle();
        expect(entries()).toMatchObject([{ videoId: VIDEO_ID, markers: 0, loops: 1 }]);
        expect(store.records.has(VIDEO_ID)).toBe(true);

        controller.panelCommand({ type: 'delete', item: 'loop', id: loopId() });
        await settle();
        expect(entries()).toEqual([]);
        expect(store.records.has(VIDEO_ID)).toBe(false);
      });

      it('keeps the other Videos in the Library', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));
        player.moment = 10;
        press('m');
        press('p');
        await settle();

        controller.panelCommand({ type: 'delete', item: 'marker', id: markerId() });
        await settle();

        expect(entries().map((entry) => entry.videoId)).toEqual([OTHER_ID]);
      });

      it('brings the Video back when a Marker is added again', async () => {
        player.moment = 10;
        press('m');
        press('p');
        await settle();
        controller.panelCommand({ type: 'delete', item: 'marker', id: markerId() });
        await settle();

        player.moment = 20;
        press('m');
        await settle();

        expect(entries()).toMatchObject([{ videoId: VIDEO_ID, markers: 1 }]);
      });

      it('saves changes in the order they were made, even when the Store is slow', async () => {
        player.moment = 10;
        press('m');
        press('p');
        await settle();
        store.holdWrites = true;

        controller.panelCommand({ type: 'delete', item: 'marker', id: markerId() });
        player.moment = 20;
        press('m');
        await releaseWrites();

        expect(store.records.get(VIDEO_ID)?.markers).toMatchObject([{ moment: 20 }]);
        expect(entries()).toMatchObject([{ videoId: VIDEO_ID, markers: 1 }]);
      });

      it('removes the record after saving it when the last Marker is deleted while the Store is slow', async () => {
        store.holdWrites = true;
        player.moment = 10;
        press('m');
        press('p');
        await settle();
        controller.panelCommand({ type: 'delete', item: 'marker', id: markerId() });

        await releaseWrites();

        expect(store.records.has(VIDEO_ID)).toBe(false);
      });

      it('stays out of the Store when the emptied Video is opened again, without saving it back', async () => {
        player.moment = 10;
        press('m');
        press('p');
        await settle();
        controller.panelCommand({ type: 'delete', item: 'marker', id: markerId() });
        await settle();
        press('`');
        const saves = store.saves;

        press('`');
        await controller.videoChanged({ address: YOUTUBE_VIDEO, player });
        await settle();

        expect(store.saves).toBe(saves);
        expect(store.records.has(VIDEO_ID)).toBe(false);
      });

      it('clears away an empty record left by an earlier version when the Video is opened', async () => {
        keep(savedRecord({ videoId: VIDEO_ID, markers: [], loops: [] }));
        press('`');
        press('`');
        await controller.videoChanged({ address: YOUTUBE_VIDEO, player });
        await settle();

        expect(store.records.has(VIDEO_ID)).toBe(false);
      });
    });

    describe('removing a Video', () => {
      const removeVideo = (videoId: string) => controller.panelCommand({ type: 'removeVideo', videoId });

      it('drops another Video from the Library, and its record from the Store', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));
        press('p');
        await settle();
        expect(entries()).toHaveLength(1);

        removeVideo(OTHER_ID);
        await settle();

        expect(entries()).toEqual([]);
        expect(store.records.has(OTHER_ID)).toBe(false);
      });

      it('leaves the other Videos, and the Markers of the Video on the page, alone', async () => {
        keep(savedRecord({ videoId: OTHER_ID }), savedRecord({ videoId: 'youtube:zzzzzzzzzzz' }));
        player.moment = 10;
        press('m');
        press('p');
        await settle();

        removeVideo(OTHER_ID);
        await settle();

        expect(entries().map((entry) => entry.videoId).sort()).toEqual([VIDEO_ID, 'youtube:zzzzzzzzzzz'].sort());
        expect(controller.view().panel!.markers).toHaveLength(1);
        expect(store.records.get(VIDEO_ID)?.markers).toHaveLength(1);
      });

      it('drops the Video on the page, with every Marker and Loop, from the Library, the panel and the Practice Bar', async () => {
        player.moment = 10;
        press('m');
        makeLoop(4, 6);
        press('p');
        await settle();

        removeVideo(VIDEO_ID);
        await settle();

        expect(entries()).toEqual([]);
        expect(store.records.has(VIDEO_ID)).toBe(false);
        expect(controller.view().panel).toEqual({ markers: [], loops: [] });
        expect(controller.view().bar).toMatchObject({ markers: [], loops: [] });
      });

      it('stops repeating the Active Loop of the removed Video', async () => {
        makeLoop(4, 6);
        press('p');
        await settle();
        expect(controller.view().badge?.loop).not.toBeNull();

        removeVideo(VIDEO_ID);
        await settle();
        player.moment = 7;
        controller.tick();

        expect(controller.view().badge?.loop).toBeNull();
        expect(player.moment).toBe(7);
      });

      it('starts the Video on the page afresh, so a new Marker does not bring the removed ones back', async () => {
        player.moment = 10;
        press('m');
        press('p');
        await settle();
        removeVideo(VIDEO_ID);
        await settle();

        player.moment = 20;
        press('m');
        await settle();

        expect(controller.view().panel!.markers).toMatchObject([{ name: 'Marker 1', moment: '0:20.0' }]);
        expect(store.records.get(VIDEO_ID)?.markers).toMatchObject([{ name: 'Marker 1', moment: 20 }]);
        expect(entries()).toMatchObject([{ videoId: VIDEO_ID, markers: 1, loops: 0 }]);
      });

      it('forgets a Loop start marked with [ on the removed Video', async () => {
        press('p');
        player.moment = 3;
        press('[');
        await settle();
        removeVideo(VIDEO_ID);
        await settle();

        player.moment = 8;
        press(']');

        expect(controller.view().panel!.loops).toEqual([]);
      });

      it('is not undone by a load of the Video still in flight', async () => {
        keep(savedRecord({ videoId: VIDEO_ID }));
        press('`');
        press('`');
        press('p');
        const loading = controller.videoChanged({ address: YOUTUBE_VIDEO, player });
        removeVideo(VIDEO_ID);
        await loading;
        await settle();

        expect(controller.view().panel!.markers).toEqual([]);
        expect(store.records.has(VIDEO_ID)).toBe(false);
      });

      it('works with no Video on the page', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));
        await controller.videoChanged(null);
        press('p');
        await settle();

        removeVideo(OTHER_ID);
        await settle();

        expect(entries()).toEqual([]);
        expect(store.records.has(OTHER_ID)).toBe(false);
      });

      it('is ignored while the tool is off', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));
        press('`');

        removeVideo(OTHER_ID);
        await settle();

        expect(store.records.has(OTHER_ID)).toBe(true);
      });

      it('waits for a save still being written, so the record ends up gone', async () => {
        store.holdWrites = true;
        player.moment = 10;
        press('m');
        press('p');
        await settle();

        removeVideo(VIDEO_ID);
        await releaseWrites();

        expect(store.records.has(VIDEO_ID)).toBe(false);
        expect(entries()).toEqual([]);
      });

      it('says so, and keeps the Video listed, when the Store cannot remove it', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));
        press('p');
        await settle();
        store.failRemove = true;

        removeVideo(OTHER_ID);
        await settle();

        expect(controller.view().popup).toBe('Could not remove the Video from the Library');
        expect(entries().map((entry) => entry.videoId)).toEqual([OTHER_ID]);
        expect(store.records.has(OTHER_ID)).toBe(true);
      });

      it('brings back the Markers and Loops of the Video on the page when the Store cannot remove it', async () => {
        player.moment = 10;
        press('m');
        makeLoop(4, 6);
        press('p');
        await settle();
        store.failRemove = true;

        removeVideo(VIDEO_ID);
        await settle();

        expect(controller.view().popup).toBe('Could not remove the Video from the Library');
        expect(controller.view().panel!.markers).toHaveLength(1);
        expect(controller.view().panel!.loops).toHaveLength(1);
        expect(entries()).toMatchObject([{ videoId: VIDEO_ID, markers: 1, loops: 1 }]);
        expect(store.records.get(VIDEO_ID)?.markers).toHaveLength(1);
      });

      it('lets a Video whose removal failed be removed again', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));
        press('p');
        await settle();
        store.failRemove = true;
        removeVideo(OTHER_ID);
        await settle();

        store.failRemove = false;
        removeVideo(OTHER_ID);
        await settle();

        expect(entries()).toEqual([]);
        expect(store.records.has(OTHER_ID)).toBe(false);
      });
    });

    describe('exporting', () => {
      /** The files handed to the browser to download. */
      let saved: LibraryExport[];
      const save = (file: LibraryExport) => {
        saved.push(file);
      };
      beforeEach(() => {
        saved = [];
      });
      const exported = async () => {
        await controller.exportLibrary(save);
        const file = saved.at(-1)!;
        return { ...file, parsed: JSON.parse(file.json) };
      };

      it('writes every record, Markers and Loops included, as JSON', async () => {
        const blues = savedRecord({
          videoId: OTHER_ID,
          title: 'Blues in A',
          lastOpened: 500,
          markers: [{ id: 'a', name: 'Marker 1', moment: 1.5 }],
          loops: [{ id: 'b', name: 'Loop 1', start: 1, end: 2.5 }],
        });
        keep(blues);
        player.moment = 10;
        press('m');
        await settle();

        const { parsed } = await exported();

        expect(parsed.videos).toHaveLength(2);
        expect(parsed.videos).toContainEqual(blues);
        expect(parsed.videos).toContainEqual(store.records.get(VIDEO_ID));
        expect(parsed.videos).toContainEqual(expect.objectContaining({ videoId: VIDEO_ID, markers: [expect.objectContaining({ name: 'Marker 1', moment: 10 })] }));
      });

      it('says what the file is and when it was made, so an import can recognise it later', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));
        clock.ms = Date.UTC(2026, 11, 3, 18, 30);

        const { parsed } = await exported();

        expect(parsed).toMatchObject({ format: 'tiny-steps-library', version: 1, exportedAt: '2026-12-03T18:30:00.000Z' });
      });

      it('names the file after the day', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));
        clock.ms = Date.UTC(2026, 11, 3, 18, 30);

        expect((await exported()).filename).toBe('tiny-steps-library-2026-12-03.json');
      });

      it('includes records with no Markers or Loops too, though the Library leaves them out', async () => {
        keep(savedRecord({ videoId: OTHER_ID }), savedRecord({ videoId: 'youtube:bbbbbbbbbbb', markers: [], loops: [] }));

        const { parsed } = await exported();

        expect(parsed.videos.map((video: VideoRecord) => video.videoId).sort()).toEqual([OTHER_ID, 'youtube:bbbbbbbbbbb']);
      });

      it('includes a change still being saved', async () => {
        store.holdWrites = true;
        player.moment = 10;
        press('m');

        const exporting = controller.exportLibrary(save);
        await releaseWrites();
        await exporting;

        expect(JSON.parse(saved[0]!.json).videos).toMatchObject([{ videoId: VIDEO_ID, markers: [{ moment: 10 }] }]);
      });

      it('works with the panel closed', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));

        expect((await exported()).parsed.videos).toHaveLength(1);
      });

      it('confirms with a pop-up once the file has been handed over', async () => {
        keep(savedRecord({ videoId: OTHER_ID }), savedRecord({ videoId: 'youtube:bbbbbbbbbbb' }));
        clock.advance(2000);
        controller.tick();
        let popupWhileSaving: string | null = 'not saved';
        await controller.exportLibrary(() => {
          popupWhileSaving = controller.view().popup;
        });
        expect(popupWhileSaving).toBeNull();
        expect(controller.view().popup).toBe('Exported 2 Videos');

        store.records.delete('youtube:bbbbbbbbbbb');
        await exported();
        expect(controller.view().popup).toBe('Exported 1 Video');
      });

      it('says so when the file cannot be saved', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));

        await controller.exportLibrary(() => {
          throw new Error('download blocked');
        });

        expect(controller.view().popup).toBe('Could not export the Library');
      });

      it('has nothing to write while the Store is empty, and says so', async () => {
        await controller.exportLibrary(save);

        expect(saved).toEqual([]);
        expect(controller.view().popup).toBe('Nothing to export yet');
      });

      it('says so when the Store cannot be read', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));
        store.failList = true;

        await controller.exportLibrary(save);

        expect(saved).toEqual([]);
        expect(controller.view().popup).toBe('Could not export the Library');
      });

      it('does nothing while the tool is off', async () => {
        keep(savedRecord({ videoId: OTHER_ID }));
        press('`');

        await controller.exportLibrary(save);

        expect(saved).toEqual([]);
        expect(store.lists).toBe(0);
      });
    });
  });

  describe('the Practice Bar', () => {
    const press = (key: string, shift = false) => controller.keyPress({ key, shift });
    const addMarkerAt = (moment: number) => {
      player.moment = moment;
      press('m');
    };

    describe('view state', () => {
      it('is absent while the tool is off', () => {
        expect(controller.view().bar).toBeNull();
      });

      it('is absent with no Video to control', async () => {
        press('`');
        await controller.videoChanged(null);

        expect(controller.view().bar).toBeNull();
      });

      it('carries the Video\'s length and the current moment, which keeps up as it plays', async () => {
        press('`');
        await settle();
        player.moment = 12.5;

        expect(controller.view().bar).toEqual({ length: 60, moment: 12.5, markers: [], loops: [] });

        player.moment = 13;
        expect(controller.view().bar?.moment).toBe(13);
      });

      it('lists the Markers in time order, numbered like the keys 1 to 9, and none past the ninth', async () => {
        press('`');
        await settle();
        [50, 5, 20, 1, 2, 3, 4, 6, 7, 8].forEach(addMarkerAt);

        const markers = controller.view().bar?.markers;

        expect(markers?.map((marker) => marker.moment)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 20, 50]);
        expect(markers?.map((marker) => marker.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, null]);
      });

      it('lists every Loop, marking the Active Loop', async () => {
        press('`');
        await settle();
        makeLoop(4, 6);
        makeLoop(10, 12);

        expect(controller.view().bar?.loops).toEqual([
          { start: 4, end: 6, active: false },
          { start: 10, end: 12, active: true },
        ]);

        press('l');
        expect(controller.view().bar?.loops.map((loop) => loop.active)).toEqual([false, false]);
      });

      it('shows trimmed Loop edges as they move', async () => {
        press('`');
        await settle();
        makeLoop(4, 6);

        press(',');
        press('>');

        expect(controller.view().bar?.loops).toEqual([{ start: 3.9, end: 6.1, active: true }]);
      });

      it('drops a deleted Marker or Loop', async () => {
        press('`');
        await settle();
        addMarkerAt(5);
        makeLoop(4, 6);
        const { markers, loops } = controller.view().panel ?? (press('p'), controller.view().panel!);

        controller.panelCommand({ type: 'delete', item: 'marker', id: markers[0]!.id });
        controller.panelCommand({ type: 'delete', item: 'loop', id: loops[0]!.id });

        expect(controller.view().bar).toMatchObject({ markers: [], loops: [] });
      });

      it('has the length 0 while the Video\'s length isn\'t known yet', async () => {
        press('`');
        await settle();
        player.length = 0;

        expect(controller.view().bar?.length).toBe(0);
      });
    });

    describe('scrubbing to a moment', () => {
      beforeEach(async () => {
        press('`');
        await settle();
      });

      it('moves the Video there, whether playing or paused, without changing which', () => {
        controller.scrubTo(25.3);
        expect(player.moment).toBe(25.3);
        expect(player.isPaused).toBe(false);

        player.isPaused = true;
        controller.scrubTo(10);
        expect(player.moment).toBe(10);
        expect(player.isPaused).toBe(true);
      });

      it('stops at the start and the end of the Video', () => {
        controller.scrubTo(-3);
        expect(player.moment).toBe(0);

        controller.scrubTo(75);
        expect(player.moment).toBe(60);
      });

      it('has no end to stop at while the Video\'s length isn\'t known', () => {
        player.length = 0;

        controller.scrubTo(75);

        expect(player.moment).toBe(75);
      });

      it('switches the Active Loop off, saying so, when it lands past its end', () => {
        makeLoop(4, 6);

        controller.scrubTo(20);

        expect(player.moment).toBe(20);
        expect(controller.view().badge?.loop).toBeNull();
        expect(controller.view().bar?.loops).toEqual([{ start: 4, end: 6, active: false }]);
        expect(controller.view().popup).toBe('Loop 1 switched off (moved past its end)');
        controller.tick();
        expect(player.moment).toBe(20);
      });

      it('keeps the Active Loop on when it lands inside it, before it, or exactly at its end', () => {
        makeLoop(4, 6);

        for (const moment of [5, 1, 6]) {
          controller.scrubTo(moment);
          expect(controller.view().badge?.loop).toBe('Loop 1 0:04.0–0:06.0');
        }
        expect(controller.view().popup).toBe('Loop 1 made: 0:04.0–0:06.0');
      });

      it('does nothing about a Loop that is off', () => {
        makeLoop(4, 6);
        press('l');

        controller.scrubTo(20);

        expect(controller.view().popup).toBe('Loop 1 off');
      });

      it('cancels a running Gap, leaving the Video where it was put', () => {
        makeLoop(4, 6);
        for (let i = 0; i < 2; i++) press('g');
        player.moment = 6;
        controller.tick();
        expect(player.isPaused).toBe(true);

        controller.scrubTo(5);
        clock.advance(5000);
        controller.tick();

        expect(player.moment).toBe(5);
        expect(player.isPaused).toBe(true);
      });

      it('is ignored while the tool is off', () => {
        press('`');
        player.moment = 10;

        controller.scrubTo(30);

        expect(player.moment).toBe(10);
      });

      it('is ignored with no Video to control', async () => {
        await controller.videoChanged(null);

        expect(() => controller.scrubTo(30)).not.toThrow();
        expect(player.moment).toBe(0);
      });
    });
  });

  describe('the Legend', () => {
    const press = (key: string, shift = false) => controller.keyPress({ key, shift });
    const rows = () => (controller.view().legend ?? []).flatMap((group) => group.rows);

    /** The keys a Legend row stands for, as `KeyboardEvent.key` values (`1–9` is tried at both ends). */
    const keysOf = (row: { keys: string }) =>
      row.keys.split(' / ').flatMap((text) => (text === 'Space' ? [' '] : text === '1–9' ? ['1', '9'] : [text]));

    beforeEach(() => {
      press('`');
    });

    it('is hidden until asked for', () => {
      expect(controller.view().legend).toBeNull();
    });

    it('is shown and hidden by the ? key, matched by character (Shift is how it is typed)', () => {
      expect(press('?', true)).toEqual({ handled: true });
      expect(controller.view().legend).not.toBeNull();

      expect(press('?', true)).toEqual({ handled: true });
      expect(controller.view().legend).toBeNull();
    });

    it('is shown and hidden by the badge button', () => {
      controller.toggleLegend();
      expect(controller.view().legend).not.toBeNull();

      controller.toggleLegend();
      expect(controller.view().legend).toBeNull();
    });

    it('toggles once while ? is held down', () => {
      controller.keyPress({ key: '?', shift: true });
      expect(controller.keyPress({ key: '?', shift: true, repeat: true })).toEqual({ handled: true });

      expect(controller.view().legend).not.toBeNull();
    });

    it("doesn't touch playback", () => {
      player.moment = 12;
      player.isPaused = false;

      press('?', true);
      press('?', true);

      expect(player.moment).toBe(12);
      expect(player.isPaused).toBe(false);
      expect(controller.view().badge).toMatchObject({ moment: '0:12.0' });
    });

    it('opens even with no Video on the page', async () => {
      await controller.videoChanged(null);

      press('?', true);

      expect(controller.view().legend).not.toBeNull();
    });

    it('goes away when the tool is switched off, and stays away when it is switched back on', () => {
      press('?', true);

      press('`');
      expect(controller.view().legend).toBeNull();

      press('`');
      expect(controller.view().legend).toBeNull();
    });

    it('is left alone by ? and the badge button while the tool is off', () => {
      press('`');

      expect(press('?', true)).toEqual({ handled: false });
      controller.toggleLegend();

      press('`');
      expect(controller.view().legend).toBeNull();
    });

    it('stays open as the musician plays on', () => {
      press('?', true);

      press('m');
      press(' ');
      press('a');

      expect(controller.view().legend).not.toBeNull();
    });

    it('groups the keys into Playback, Markers, Loops and View', () => {
      press('?', true);

      expect(controller.view().legend?.map((group) => group.title)).toEqual(['Playback', 'Markers', 'Loops', 'View']);
    });

    it('lists every key in the keymap, grouped', () => {
      press('?', true);

      expect(controller.view().legend).toEqual([
        {
          title: 'Playback',
          rows: [
            { keys: '`', action: 'Tool on / off' },
            { keys: 'Space', action: 'Play / pause (also cancels a running Gap)' },
            { keys: 'A / S', action: 'Nudge −0.1s / +0.1s' },
            { keys: 'Z / X', action: 'Nudge −1s / +1s (Shift: 5s)' },
            { keys: '- / =', action: 'Speed −5% / +5%' },
          ],
        },
        {
          title: 'Markers',
          rows: [
            { keys: 'M', action: 'Add a Marker here' },
            { keys: '1–9', action: 'Jump to Marker 1–9' },
          ],
        },
        {
          title: 'Loops',
          rows: [
            { keys: '[ / ]', action: 'Set Loop start / end' },
            { keys: 'L', action: 'Active Loop off, or the latest Loop back on' },
            { keys: 'R', action: 'Back to the start of the Active Loop' },
            { keys: ', / .', action: "Move the Active Loop's start −0.1s / +0.1s" },
            { keys: '< / >', action: "Move the Active Loop's end −0.1s / +0.1s" },
            { keys: 'G', action: 'Gap: none → 1 → 2 → 3s → none' },
          ],
        },
        {
          title: 'View',
          rows: [
            { keys: 'P', action: 'Show / hide the panel' },
            { keys: '?', action: 'Show / hide this list' },
            { keys: 'F', action: 'Full-screen on / off' },
          ],
        },
      ]);
    });

    it('says that ? hides it again', () => {
      press('?', true);

      expect(rows()).toContainEqual({ keys: '?', action: 'Show / hide this list' });
    });

    it('lists only keys the tool answers to', () => {
      press('?', true);
      const listed = rows().flatMap(keysOf);

      // The key that switches the tool off goes last, since the rest only work while it is on.
      for (const key of [...listed.filter((each) => each !== '`'), '`']) {
        expect(controller.keyPress({ key, shift: false }), `key ${key}`).toEqual({ handled: true });
      }
    });
  });

  describe('full-screen', () => {
    const press = (key: string, shift = false) => controller.keyPress({ key, shift });
    const OTHER_VIDEO = 'https://www.youtube.com/watch?v=9bZkp7q19f0';

    beforeEach(() => {
      press('`');
    });

    it('is not on until asked for', () => {
      expect(controller.view().fullscreen).toBe(false);
    });

    it('is entered and left by the F key, in either case', () => {
      expect(press('f')).toEqual({ handled: true });
      expect(controller.view().fullscreen).toBe(true);

      expect(press('F', true)).toEqual({ handled: true });
      expect(controller.view().fullscreen).toBe(false);
    });

    it('toggles once while F is held down', () => {
      press('f');

      expect(controller.keyPress({ key: 'f', shift: false, repeat: true })).toEqual({ handled: true });

      expect(controller.view().fullscreen).toBe(true);
    });

    it("doesn't touch playback", () => {
      player.moment = 12;
      player.isPaused = false;

      press('f');

      expect(player.moment).toBe(12);
      expect(player.isPaused).toBe(false);
      expect(controller.view().badge).toMatchObject({ moment: '0:12.0' });
    });

    it('is left to the site while the tool is off', () => {
      press('`');

      expect(press('f')).toEqual({ handled: false });

      press('`');
      expect(controller.view().fullscreen).toBe(false);
    });

    it('is left to the site when there is no Video to show', async () => {
      await controller.videoChanged(null);

      expect(press('f')).toEqual({ handled: false });
      expect(controller.view().fullscreen).toBe(false);
    });

    it('ends when the tool is switched off, and stays off when it is switched back on', () => {
      press('f');

      press('`');
      expect(controller.view().fullscreen).toBe(false);

      press('`');
      expect(controller.view().fullscreen).toBe(false);
    });

    it('ends when a different Video starts', async () => {
      press('f');

      await controller.videoChanged({ address: OTHER_VIDEO, player: new FakePlayer() });

      expect(controller.view().fullscreen).toBe(false);
    });

    it('ends when the Video goes away', async () => {
      press('f');

      await controller.videoChanged(null);

      expect(controller.view().fullscreen).toBe(false);
    });

    it('carries on when the site gives the same Video a new element', async () => {
      press('f');

      await controller.videoChanged({ address: YOUTUBE_VIDEO, player: new FakePlayer() });

      expect(controller.view().fullscreen).toBe(true);
    });

    it('ends when the browser leaves full-screen some other way (Esc)', () => {
      press('f');

      controller.fullscreenEnded();

      expect(controller.view().fullscreen).toBe(false);
    });

    it('can be entered again after the browser left it', () => {
      press('f');
      controller.fullscreenEnded();

      press('f');

      expect(controller.view().fullscreen).toBe(true);
    });

    it('is not entered by the browser reporting that it ended', () => {
      controller.fullscreenEnded();

      expect(controller.view().fullscreen).toBe(false);
      press('f');
      expect(controller.view().fullscreen).toBe(true);
    });

    it('stays on as the musician plays, and when the panel opens and closes', () => {
      press('f');

      press('m');
      press(' ');
      press('p');
      expect(controller.view().fullscreen).toBe(true);

      press('p');
      expect(controller.view().fullscreen).toBe(true);
    });

    it('is never on while the tool is off, even if the browser reports it ended', () => {
      press('f');
      press('`');

      controller.fullscreenEnded();

      expect(controller.view().fullscreen).toBe(false);
    });
  });

  describe('the hint on switching on', () => {
    it('shows "Press ? for keys, P for the panel" once the finder reports the Video', () => {
      controller.keyPress({ key: '`', shift: false });
      controller.videoChanged({ address: YOUTUBE_VIDEO, player });

      expect(controller.view().popup).toBe('Press ? for keys, P for the panel');
    });

    it('goes away at once if the tool is switched off again', () => {
      controller.keyPress({ key: '`', shift: false });

      controller.keyPress({ key: '`', shift: false });

      expect(controller.view().popup).toBeNull();
    });

    it('goes away after its couple of seconds', () => {
      controller.keyPress({ key: '`', shift: false });

      clock.advance(2000);
      controller.tick();

      expect(controller.view().popup).toBeNull();
    });
  });

  describe('holding a key down', () => {
    it('does not flip Space or backtick back and forth, but still keeps them from the site', () => {
      controller.keyPress({ key: '`', shift: false });

      expect(controller.keyPress({ key: ' ', shift: false })).toEqual({ handled: true });
      expect(controller.keyPress({ key: ' ', shift: false, repeat: true })).toEqual({ handled: true });
      expect(controller.keyPress({ key: ' ', shift: false, repeat: true })).toEqual({ handled: true });
      expect(player.isPaused).toBe(true);

      expect(controller.keyPress({ key: '`', shift: false, repeat: true })).toEqual({ handled: true });
      expect(controller.view().badge).not.toBeNull();
    });
  });

  describe('switching off', () => {
    const backtick = () => controller.keyPress({ key: '`', shift: false });

    it('forgets the Video, as if the finder had reported none', () => {
      backtick();
      expect(controller.view().videoId).not.toBeNull();

      backtick();

      expect(controller.view().videoId).toBeNull();
      // Back on with no report from the finder yet: there is no Video to control.
      backtick();
      expect(controller.keyPress({ key: ' ', shift: false })).toEqual({ handled: false });
      expect(controller.view().badge).toMatchObject({ moment: null });
    });

    it('still puts the Video back to normal Speed before forgetting it', () => {
      backtick();
      player.currentSpeed = 0.5;

      backtick();

      expect(player.speed()).toBe(1);
    });

    it('clears a pop-up that is showing', () => {
      backtick();
      controller.videoChanged({ address: YOUTUBE_VIDEO, player });
      expect(controller.view().popup).not.toBeNull();

      backtick();

      expect(controller.view().popup).toBeNull();
    });

    it('shows no pop-up for an export that finishes after the tool was switched off', async () => {
      backtick();
      store.holdLists = true;
      const exporting = controller.exportLibrary(() => {});
      await settle();
      backtick();

      store.heldLists.forEach((release) => release());
      await exporting;

      expect(controller.view().popup).toBeNull();
    });
  });

  describe('telling the content script when to run', () => {
    const backtick = () => controller.keyPress({ key: '`', shift: false });

    it('is not running by default, runs while the tool is on and stops when it is switched off', () => {
      expect(controller.view().on).toBe(false);

      backtick();
      expect(controller.view().on).toBe(true);

      backtick();
      expect(controller.view().on).toBe(false);
    });

    it('is running from the start when resuming after opening a Video from the Library', () => {
      const resumed = createPracticeController({ store, clock, resumeFromLibrary: true });

      expect(resumed.view().on).toBe(true);
    });

    describe('when the Active Video finder only starts on switch-on', () => {
      beforeEach(() => {
        // The finder is stopped while the tool is off, so no Video is known.
        controller.videoChanged(null);
      });

      it('waits for the finder\'s first report before saying anything about the Video', () => {
        backtick();

        expect(controller.view().popup).toBeNull();
        expect(controller.view().badge).toEqual({ moment: null, speed: null, loop: null, gap: null });
      });

      it('shows the Video\'s current moment as soon as the finder reports it, and controls it', () => {
        player.moment = 42.5;
        backtick();

        controller.videoChanged({ address: YOUTUBE_VIDEO, player });

        expect(controller.view().badge).toMatchObject({ moment: '0:42.5', speed: '100%' });
        expect(controller.view().popup).toBe('Press ? for keys, P for the panel');
        expect(controller.keyPress({ key: ' ', shift: false })).toEqual({ handled: true });
        expect(player.isPaused).toBe(true);
      });

      it('says no Video was found if the finder reports none', () => {
        backtick();

        controller.videoChanged(null);

        expect(controller.view().popup).toBe('No Video found');
      });

      it('does not say it again when a later report finds no Video', () => {
        backtick();
        controller.videoChanged({ address: YOUTUBE_VIDEO, player });
        clock.advance(2000);
        controller.tick();

        controller.videoChanged(null);

        expect(controller.view().popup).toBeNull();
      });

      it('loads the Video\'s saved Markers when the finder reports it', async () => {
        store.records.set('youtube:dQw4w9WgXcQ', {
          videoId: 'youtube:dQw4w9WgXcQ',
          address: YOUTUBE_VIDEO,
          title: null,
          lastOpened: 0,
          markers: [{ id: 'a', name: 'Intro', moment: 12 }],
          loops: [],
        });
        backtick();

        await controller.videoChanged({ address: YOUTUBE_VIDEO, player });

        controller.keyPress({ key: '1', shift: false });
        expect(player.moment).toBe(12);
      });

      it('welcomes the musician again on a later switch-on, once the finder has stopped and started again', () => {
        backtick();
        controller.videoChanged({ address: YOUTUBE_VIDEO, player });
        backtick();
        controller.videoChanged(null);
        clock.advance(2000);

        backtick();
        expect(controller.view().popup).toBeNull();
        controller.videoChanged({ address: YOUTUBE_VIDEO, player });

        expect(controller.view().popup).toBe('Press ? for keys, P for the panel');
        expect(controller.view().badge).toMatchObject({ moment: '0:00.0' });
      });

      it('drops the wait if the tool is switched off before the finder reports', () => {
        backtick();
        backtick();

        controller.videoChanged(null);

        expect(controller.view().popup).toBeNull();
      });
    });
  });

  describe('switching on with no Video to control', () => {
    beforeEach(() => {
      controller.videoChanged(null);
    });

    it('says no Video was found, but stays on', () => {
      controller.keyPress({ key: '`', shift: false });
      controller.videoChanged(null);

      expect(controller.view().popup).toBe('No Video found');
      expect(controller.view().badge).toEqual({ moment: null, speed: null, loop: null, gap: null });
    });

    it('lets the pop-up fade after a couple of seconds', () => {
      controller.keyPress({ key: '`', shift: false });
      controller.videoChanged(null);

      clock.advance(1900);
      controller.tick();
      expect(controller.view().popup).toBe('No Video found');

      clock.advance(200);
      controller.tick();
      expect(controller.view().popup).toBeNull();
    });

    it('starts controlling the next Video that appears', () => {
      controller.keyPress({ key: '`', shift: false });

      player.moment = 3;
      controller.videoChanged({ address: YOUTUBE_VIDEO, player });

      expect(controller.view().badge).toMatchObject({ moment: '0:03.0' });
      expect(controller.keyPress({ key: ' ', shift: false })).toEqual({ handled: true });
      expect(player.isPaused).toBe(true);
    });
  });

  describe('moving to another Video in the same tab', () => {
    it('stays on and controls the new Video', () => {
      controller.keyPress({ key: '`', shift: false });
      const nextPlayer = new FakePlayer();
      nextPlayer.moment = 8;

      controller.videoChanged({ address: 'https://www.youtube.com/watch?v=abcdefghijk', player: nextPlayer });

      expect(controller.view().badge).toMatchObject({ moment: '0:08.0' });
      controller.keyPress({ key: ' ', shift: false });
      expect(nextPlayer.isPaused).toBe(true);
      expect(player.isPaused).toBe(false);
    });

    it('stays on, with no "No Video found" pop-up, when the next Video has not loaded yet', () => {
      controller.keyPress({ key: '`', shift: false });
      controller.videoChanged({ address: YOUTUBE_VIDEO, player });
      clock.advance(2000);
      controller.tick();

      controller.videoChanged(null);

      expect(controller.view().badge).toMatchObject({ moment: null });
      expect(controller.view().popup).toBeNull();
    });

    it('stays off if it was off', () => {
      controller.videoChanged({ address: 'https://www.youtube.com/watch?v=abcdefghijk', player });

      expect(controller.view().badge).toBeNull();
    });
  });

  describe('recognising YouTube Videos', () => {
    const videoIdFor = (address: string) => {
      controller.videoChanged({ address, player });
      return controller.view().videoId;
    };

    it.each([
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtube.com/watch?v=dQw4w9WgXcQ',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
      'https://www.youtube.com/watch?list=PL123&v=dQw4w9WgXcQ&index=3',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ?t=42',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
    ])('maps %s to the one Video', (address) => {
      expect(videoIdFor(address)).toBe('youtube:dQw4w9WgXcQ');
    });

    it('tells different Videos apart', () => {
      expect(videoIdFor('https://www.youtube.com/watch?v=aaaaaaaaaaa')).not.toBe(
        videoIdFor('https://www.youtube.com/watch?v=bbbbbbbbbbb'),
      );
    });

    it.each([
      'https://www.youtube.com/',
      'https://www.youtube.com/feed/subscriptions',
      'https://www.youtube.com/results?search_query=guitar',
      'https://www.youtube.com/watch',
      'https://www.youtube.com/@somechannel',
      'https://www.youtube.com/playlist?list=PL123',
      'https://notyoutube.com/watch?v=dQw4w9WgXcQ',
      'not an address',
    ])('treats %s as no Video', (address) => {
      expect(videoIdFor(address)).toBeNull();
    });

    it('reports no Video, and nothing to control, when the address is not a Video', () => {
      controller.keyPress({ key: '`', shift: false });

      controller.videoChanged({ address: 'https://www.youtube.com/', player });

      expect(controller.view().badge).toMatchObject({ moment: null });
      expect(controller.keyPress({ key: ' ', shift: false })).toEqual({ handled: false });
      expect(player.isPaused).toBe(false);
    });
  });

  describe('Instagram Videos', () => {
    const REEL = 'https://www.instagram.com/reel/DgTxAcMOT4S/';
    const NEXT_REEL = 'https://www.instagram.com/reel/C0dEcOdE123/';
    const press = (key: string) => controller.keyPress({ key, shift: false });
    const slowDown = (steps: number) => {
      for (let i = 0; i < steps; i++) press('-');
    };
    const videoIdFor = (address: string) => {
      controller.videoChanged({ address, player });
      return controller.view().videoId;
    };
    it.each([
      'https://www.instagram.com/reel/DgTxAcMOT4S/',
      'https://www.instagram.com/reels/DgTxAcMOT4S/',
      'https://www.instagram.com/p/DgTxAcMOT4S/',
      'https://www.instagram.com/reel/DgTxAcMOT4S',
      'https://instagram.com/reel/DgTxAcMOT4S/',
      'https://www.instagram.com/reel/DgTxAcMOT4S/?igsh=MWx4Y2Z0&utm_source=ig_web_copy_link',
      'https://www.instagram.com/p/DgTxAcMOT4S/?img_index=1#comments',
    ])('maps %s to the one Video', (address) => {
      expect(videoIdFor(address)).toBe('instagram:DgTxAcMOT4S');
    });

    it('keeps the code exactly as written, since the codes are case-sensitive', () => {
      expect(videoIdFor('https://www.instagram.com/reel/DgTxAcMOT4S/')).not.toBe(
        videoIdFor('https://www.instagram.com/reel/dgtxacmot4s/'),
      );
    });

    it('accepts codes with an underscore or a dash', () => {
      expect(videoIdFor('https://www.instagram.com/reel/C-a_B1c2D3e/')).toBe('instagram:C-a_B1c2D3e');
    });

    it.each([
      'https://www.instagram.com/',
      'https://www.instagram.com/reels/',
      'https://www.instagram.com/reel/',
      'https://www.instagram.com/explore/',
      'https://www.instagram.com/some.musician/',
      'https://www.instagram.com/some.musician/saved/',
      'https://www.instagram.com/stories/some.musician/3000000000000000000/',
      'https://www.instagram.com/direct/inbox/',
      'https://www.instagram.com/tv/DgTxAcMOT4S/',
      'https://notinstagram.com/reel/DgTxAcMOT4S/',
      'https://instagram.com.example.com/reel/DgTxAcMOT4S/',
    ])('treats %s as no Video', (address) => {
      expect(videoIdFor(address)).toBeNull();
    });

    it('does not mix up a YouTube Video and a Reel that happen to share a code', () => {
      expect(videoIdFor('https://www.youtube.com/watch?v=DgTxAcMOT4S')).toBe('youtube:DgTxAcMOT4S');
      expect(videoIdFor('https://www.instagram.com/reel/DgTxAcMOT4S/')).toBe('instagram:DgTxAcMOT4S');
    });

    it.each([
      ['/reels/', 'https://www.instagram.com/reels/DgTxAcMOT4S/'],
      ['/p/', 'https://www.instagram.com/p/DgTxAcMOT4S/'],
    ])('shows the Markers made on /reel/ when the same Reel is opened at %s', async (_form, address) => {
      press('`');
      await controller.videoChanged({ address: REEL, player });
      player.moment = 12.5;
      press('m');
      await settle();

      const other = createPracticeController({ store, clock });
      const otherPlayer = new FakePlayer();
      await other.videoChanged({ address, player: otherPlayer });
      other.keyPress({ key: '`', shift: false });
      await settle();
      other.keyPress({ key: '1', shift: false });

      expect(otherPlayer.moment).toBe(12.5);
    });

    it('moves from one Reel to the next while the tool stays on, with that Reel\'s own Markers', async () => {
      press('`');
      await controller.videoChanged({ address: REEL, player });
      player.moment = 8;
      press('m');

      await controller.videoChanged({ address: NEXT_REEL, player });
      press('1');
      expect(controller.view().popup).toBe('No Marker 1');
      expect(controller.view().badge).not.toBeNull();

      await controller.videoChanged({ address: REEL, player });
      player.moment = 0;
      press('1');
      expect(player.moment).toBe(8);
    });

    it('returns Speed to 100% on each new Reel, even when Instagram reuses the same element', async () => {
      press('`');
      await controller.videoChanged({ address: REEL, player });
      slowDown(4);
      expect(player.currentSpeed).toBeCloseTo(0.8);

      await controller.videoChanged({ address: NEXT_REEL, player });

      expect(player.currentSpeed).toBe(1);
      expect(controller.view().badge?.speed).toBe('100%');
    });

    it('returns Speed to 100% on each new Reel when Instagram swaps the element', async () => {
      press('`');
      await controller.videoChanged({ address: REEL, player });
      slowDown(4);
      const nextPlayer = new FakePlayer();

      await controller.videoChanged({ address: NEXT_REEL, player: nextPlayer });

      expect(nextPlayer.currentSpeed).toBe(1);
      expect(player.currentSpeed).toBe(1);
    });

    it('keeps Speed when Instagram swaps the element for the same Reel', async () => {
      press('`');
      await controller.videoChanged({ address: REEL, player });
      slowDown(4);
      const swapped = new FakePlayer();

      await controller.videoChanged({ address: 'https://www.instagram.com/p/DgTxAcMOT4S/', player: swapped });

      expect(swapped.currentSpeed).toBeCloseTo(0.8);
      expect(controller.view().badge?.speed).toBe('80%');
    });

    it('lists a Reel in the Library as Instagram, with the address it was opened at', async () => {
      press('`');
      await controller.videoChanged({ address: REEL, player });
      press('m');
      press('p');
      await settle();

      expect(controller.view().library).toMatchObject({
        state: 'ready',
        entries: [{ videoId: 'instagram:DgTxAcMOT4S', platform: 'Instagram', address: REEL, markers: 1, loops: 0, current: true }],
      });
    });
  });
});
