import type { Player } from '../controller/ports';

/** What an Active Video finder reports: the Video on the page, and what it takes to control it. */
export interface ActiveVideo {
  address: string;
  player: Player;
  element: HTMLVideoElement;
  /** The Video's title as shown on the page, as best we can read it. */
  title: () => string | undefined;
}

/** Watches a site for the Video being played and calls `onChange` when it changes; returns a stop function. */
export type WatchVideo = (onChange: (video: ActiveVideo | null) => void) => () => void;
