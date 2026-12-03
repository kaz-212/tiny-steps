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

/** A named single moment in a Video. */
export interface Marker {
  id: string;
  name: string;
  /** Seconds from the start of the Video. */
  moment: number;
}

/** A named section of a Video that repeats while it is the Active Loop. */
export interface Loop {
  id: string;
  name: string;
  /** Seconds from the start of the Video. Always before `end`. */
  start: number;
  end: number;
}

/** Everything saved for one Video. */
export interface VideoRecord {
  videoId: string;
  /** The address the Video was last opened at. */
  address: string;
  /** The Video's title as read from the page; null if it couldn't be read. */
  title: string | null;
  /** When the Video was last opened, in milliseconds (Clock time). */
  lastOpened: number;
  markers: Marker[];
  loops: Loop[];
}

/** Persistence for per-Video records. Implemented by the Store adapter. */
export interface Store {
  load(videoId: string): Promise<VideoRecord | undefined>;
  save(record: VideoRecord): Promise<void>;
  /** Forgets a Video's record. Does nothing if there isn't one. */
  remove(videoId: string): Promise<void>;
  /** Every saved record, in no particular order. */
  list(): Promise<VideoRecord[]>;
}

/** Wall-clock time. A Gap needs it because the Player's own time doesn't move while paused. */
export interface Clock {
  /** Milliseconds. */
  now(): number;
}
