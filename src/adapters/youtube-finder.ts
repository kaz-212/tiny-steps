import { createVideoPlayer } from './video-player';
import type { Player } from '../controller/ports';

export interface ActiveVideo {
  address: string;
  player: Player;
  element: HTMLVideoElement;
}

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
    onChange(element ? { address, element, player: createVideoPlayer(element) } : null);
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

function visibleArea(element: Element): number {
  const rect = element.getBoundingClientRect();
  const width = Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0);
  const height = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
  return width > 0 && height > 0 ? width * height : 0;
}
