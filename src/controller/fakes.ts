import type { Clock, Player, Store, VideoRecord } from './ports';

export class FakePlayer implements Player {
  moment = 0;
  length: number;
  isPaused = false;
  currentSpeed = 1;

  constructor(length = 60) {
    this.length = length;
  }

  currentTime() {
    return this.moment;
  }
  duration() {
    return this.length;
  }
  paused() {
    return this.isPaused;
  }
  speed() {
    return this.currentSpeed;
  }
  setSpeed(speed: number) {
    this.currentSpeed = speed;
  }
  play() {
    this.isPaused = false;
  }
  pause() {
    this.isPaused = true;
  }
  jumpTo(moment: number) {
    this.moment = moment;
  }
}

export class FakeStore implements Store {
  records = new Map<string, VideoRecord>();
  /** How many times the Store has been asked to load, save or list, to check it is left alone. */
  loads = 0;
  saves = 0;
  lists = 0;
  /** Makes `list` fail, as a broken Store would. */
  failList = false;
  /** Makes `remove` fail, as a broken Store would. */
  failRemove = false;
  /** When true, saves and removes wait in `heldWrites` until the test lets them through, as a slow Store would. */
  holdWrites = false;
  heldWrites: (() => void)[] = [];
  /** When true, `list` answers only when the test calls its entry in `heldLists`, with the records as they were when asked. */
  holdLists = false;
  heldLists: (() => void)[] = [];

  async load(videoId: string) {
    this.loads++;
    return this.records.get(videoId);
  }
  save(record: VideoRecord) {
    this.saves++;
    return this.write(() => this.records.set(record.videoId, record));
  }
  remove(videoId: string) {
    if (this.failRemove) return Promise.reject(new Error('Store unavailable'));
    return this.write(() => this.records.delete(videoId));
  }
  async list() {
    this.lists++;
    const records = [...this.records.values()];
    if (this.holdLists) await new Promise<void>((resolve) => this.heldLists.push(resolve));
    if (this.failList) throw new Error('Store unavailable');
    return records;
  }

  private write(apply: () => void): Promise<void> {
    if (!this.holdWrites) {
      apply();
      return Promise.resolve();
    }
    return new Promise((resolve) =>
      this.heldWrites.push(() => {
        apply();
        resolve();
      }),
    );
  }
}

export class FakeClock implements Clock {
  ms = 0;

  now() {
    return this.ms;
  }
  advance(ms: number) {
    this.ms += ms;
  }
}
