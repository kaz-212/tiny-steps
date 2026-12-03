/** The Video element being controlled. Implemented by the Video Player adapter. */
export interface Player {
  /** Current moment, in seconds. */
  currentTime(): number;
  /** Length of the Video, in seconds. */
  duration(): number;
  paused(): boolean;
  /** Playback rate relative to normal (1.0 = normal). */
  speed(): number;
  setSpeed(speed: number): void;
  play(): void;
  pause(): void;
  /** Jump to a moment, in seconds. */
  jumpTo(moment: number): void;
}

/** Everything saved for one Video. Filled in by later tickets (Markers, Loops, Library). */
export interface VideoRecord {
  videoId: string;
  address: string;
  lastOpened: number;
}

/** Persistence for per-Video records. Implemented by the Store adapter. */
export interface Store {
  load(videoId: string): Promise<VideoRecord | undefined>;
  save(record: VideoRecord): Promise<void>;
}

/** Wall-clock time. A Gap needs it because the Player's own time doesn't move while paused. */
export interface Clock {
  /** Milliseconds. */
  now(): number;
}
