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

  async load(videoId: string) {
    return this.records.get(videoId);
  }
  async save(record: VideoRecord) {
    this.records.set(record.videoId, record);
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
