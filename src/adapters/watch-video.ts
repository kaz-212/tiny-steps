import type { ActiveVideo } from './active-video';
import { createVideoPlayer } from './video-player';

const POLL_MS = 500;

export interface SiteFinder {
  /** The `<video>` being played right now, or null if there is none. */
  findElement: () => HTMLVideoElement | null;
  /** The Video's title as shown on the page, as best it can be read. */
  readTitle: () => string | undefined;
  /** Window events the site sends when it navigates, so a change is seen sooner than the next poll. */
  navigationEvents?: string[];
}

/**
 * The part every site's Active Video finder shares: watch the address and the `<video>` element,
 * and report "the Video changed" when either changes. The page is polled because most sites change
 * the address without sending any event a content script can hear. Returns a function that stops it.
 */
export function watchPage(
  { findElement, readTitle, navigationEvents = [] }: SiteFinder,
  onChange: (video: ActiveVideo | null) => void,
): () => void {
  let lastAddress: string | null = null;
  let lastElement: HTMLVideoElement | null = null;

  function check() {
    const address = location.href;
    const element = findElement();
    if (address === lastAddress && element === lastElement) return;
    lastAddress = address;
    lastElement = element;
    onChange(element ? { address, element, player: createVideoPlayer(element), title: readTitle } : null);
  }

  const events = ['popstate', ...navigationEvents];
  check();
  const timer = setInterval(check, POLL_MS);
  for (const event of events) window.addEventListener(event, check);

  return () => {
    clearInterval(timer);
    for (const event of events) window.removeEventListener(event, check);
  };
}
