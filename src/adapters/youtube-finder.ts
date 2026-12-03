import { createVideoPlayer } from './video-player';
import { visibleArea } from './visible-area';
import type { ActiveVideo } from './active-video';

const POLL_MS = 500;

/**
 * Finds the `<video>` playing on YouTube and reports "the Video changed" when the address or the
 * element changes (YouTube navigates without reloading). Kept separate from the controller so a
 * change to YouTube's page only touches this file.
 */
export function watchYouTubeVideo(onChange: (video: ActiveVideo | null) => void): () => void {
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
  const timer = setInterval(check, POLL_MS);
  window.addEventListener('yt-navigate-finish', check);
  window.addEventListener('popstate', check);

  return () => {
    clearInterval(timer);
    window.removeEventListener('yt-navigate-finish', check);
    window.removeEventListener('popstate', check);
  };
}

/** YouTube puts the title in the tab title, e.g. "(2) Blackbird lesson - YouTube". Best effort. */
function readTitle(): string | undefined {
  const title = document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube$/, '').trim();
  return title || undefined;
}

/** The Shorts feed keeps several `<video>` elements, so pick the one most on screen. */
function findVideoElement(): HTMLVideoElement | null {
  let best: HTMLVideoElement | null = null;
  let bestArea = 0;
  for (const video of document.querySelectorAll('video')) {
    const area = visibleArea(video);
    if (area > bestArea) {
      best = video;
      bestArea = area;
    }
  }
  return best ?? document.querySelector('video.html5-main-video');
}
