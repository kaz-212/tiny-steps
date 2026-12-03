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

function findVideoElement(): HTMLVideoElement | null {
  return (
    document.querySelector<HTMLVideoElement>('video.html5-main-video') ??
    document.querySelector<HTMLVideoElement>('video')
  );
}
