import type { ActiveVideo } from './active-video';
import { createVideoPlayer } from './video-player';
import { visibleArea } from './visible-area';

const POLL_MS = 500;

/**
 * Finds the `<video>` playing on Instagram and reports "the Video changed" when the address or the
 * element changes. Instagram navigates without reloading, keeps several `<video>` elements on the
 * page while scrolling Reels, and may reuse an element for the next Reel or replace it, so the
 * address (which carries each Reel's own code) is what tells Videos apart, and a new element for
 * the same address is reported too. Kept separate from the controller so a change to Instagram's
 * page only touches this file.
 */
export function watchInstagramVideo(onChange: (video: ActiveVideo | null) => void): () => void {
  let lastAddress: string | null = null;
  let lastElement: HTMLVideoElement | null = null;

  function check() {
    const address = location.href;
    const element = findVideoElement();
    if (address === lastAddress && element === lastElement) return;
    lastAddress = address;
    lastElement = element;
    onChange(element ? { address, element, player: createVideoPlayer(element), title: readTitle } : null);
  }

  check();
  // Instagram changes the address with pushState, which sends no event a content script can hear.
  const timer = setInterval(check, POLL_MS);
  window.addEventListener('popstate', check);

  return () => {
    clearInterval(timer);
    window.removeEventListener('popstate', check);
  };
}

/**
 * The tab title, e.g. `Some Player on Instagram: "caption"`. Best effort: on pages that only say
 * "Instagram" there is nothing to read, and the Library falls back to the address.
 */
function readTitle(): string | undefined {
  const title = document.title.replace(/^\(\d+\+?\)\s*/, '').trim();
  return title && title !== 'Instagram' ? title : undefined;
}

/** The playing `<video>` that is on screen; failing that, the one most on screen. */
function findVideoElement(): HTMLVideoElement | null {
  let best: HTMLVideoElement | null = null;
  let bestPlaying = false;
  let bestArea = 0;
  for (const video of document.querySelectorAll('video')) {
    const area = visibleArea(video);
    if (area <= 0) continue;
    const playing = !video.paused && !video.ended;
    if (!best || (playing && !bestPlaying) || (playing === bestPlaying && area > bestArea)) {
      best = video;
      bestPlaying = playing;
      bestArea = area;
    }
  }
  return best;
}
