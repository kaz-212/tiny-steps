import { beforeEach, describe, expect, it } from 'vitest';
import { FakeClock, FakePlayer, FakeStore } from './fakes';
import { createPracticeController, type PracticeController } from './practice-controller';

const YOUTUBE_VIDEO = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

describe('Practice Controller', () => {
  let player: FakePlayer;
  let clock: FakeClock;
  let controller: PracticeController;

  beforeEach(() => {
    player = new FakePlayer();
    clock = new FakeClock();
    controller = createPracticeController({ store: new FakeStore(), clock });
    controller.videoChanged({ address: YOUTUBE_VIDEO, player });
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

      expect(controller.view().badge).toEqual({ moment: '1:12.4' });
    });

    it('keeps the badge moment current as the Video plays', () => {
      controller.keyPress({ key: '`', shift: false });

      player.moment = 5.04;
      controller.tick();

      expect(controller.view().badge).toEqual({ moment: '0:05.0' });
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
      expect(controller.view().badge).toEqual({ moment: null });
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

      expect(controller.view().badge).toEqual({ moment: '0:03.0' });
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

      expect(controller.view().badge).toEqual({ moment: '0:08.0' });
      controller.keyPress({ key: ' ', shift: false });
      expect(nextPlayer.isPaused).toBe(true);
      expect(player.isPaused).toBe(false);
    });

    it('stays on, with no pop-up, when the next Video has not loaded yet', () => {
      controller.keyPress({ key: '`', shift: false });

      controller.videoChanged(null);

      expect(controller.view().badge).toEqual({ moment: null });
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

      expect(controller.view().badge).toEqual({ moment: null });
      expect(controller.keyPress({ key: ' ', shift: false })).toEqual({ handled: false });
      expect(player.isPaused).toBe(false);
    });
  });
});
