import { beforeEach, describe, expect, it } from 'vitest';
import { FakeClock, FakePlayer, FakeStore } from './fakes';
import { createPracticeController, type PracticeController } from './practice-controller';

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
    const switchOn = async () => {
      press('`');
      await settle();
    };

    /** A fresh controller with the tool off, as after a page reload, sharing the same Store. */
    async function reload(address = YOUTUBE_VIDEO, sharedStore: FakeStore = store) {
      const reloaded = createPracticeController({ store: sharedStore, clock });
      const reloadedPlayer = new FakePlayer();
      await reloaded.videoChanged({ address, player: reloadedPlayer });
      const switchOnAgain = async () => {
        reloaded.keyPress({ key: '`', shift: false });
        await settle();
      };
      return { controller: reloaded, player: reloadedPlayer, switchOn: switchOnAgain };
    }

    it("saves the Video's record automatically when a Marker is added", async () => {
      clock.ms = 5000;
      await switchOn();
      player.moment = 12.5;
      press('m');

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
      expect(recordFor('youtube:dQw4w9WgXcQ')?.title).toBe('Blackbird lesson');

      await controller.videoChanged({ address: OTHER_VIDEO, player, title: () => undefined });
      press('m');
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

      expect(broken.controller.view().popup).toBe("Could not load this Video's Markers");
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

      expect(broken.controller.view().popup).toBe("Could not save this Video's Markers");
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

  describe('switching on with no Video to control', () => {
    beforeEach(() => {
      controller.videoChanged(null);
    });

    it('says no Video was found, but stays on', () => {
      controller.keyPress({ key: '`', shift: false });

      expect(controller.view().popup).toBe('No Video found');
      expect(controller.view().badge).toEqual({ moment: null, speed: null });
    });

    it('lets the pop-up fade after a couple of seconds', () => {
      controller.keyPress({ key: '`', shift: false });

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

    it('stays on, with no pop-up, when the next Video has not loaded yet', () => {
      controller.keyPress({ key: '`', shift: false });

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
      'https://www.instagram.com/reel/C0dEcOdE123/',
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
});
