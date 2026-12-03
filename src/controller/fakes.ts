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

  async load(videoId: string) {
    this.loads++;
    return this.records.get(videoId);
  }
  async save(record: VideoRecord) {
    this.saves++;
    this.records.set(record.videoId, record);
  }
  async remove(videoId: string) {
    this.records.delete(videoId);
  }
  async list() {
    this.lists++;
    if (this.failList) throw new Error('Store unavailable');
    return [...this.records.values()];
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
