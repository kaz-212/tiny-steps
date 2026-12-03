import type { WatchVideo } from './active-video';
import { visibleArea } from './visible-area';
import { watchPage } from './watch-video';

/**
 * Finds the `<video>` playing on YouTube (which navigates without reloading). Kept separate from
 * the controller so a change to YouTube's page only touches this file.
 */
export const watchYouTubeVideo: WatchVideo = (onChange) =>
  watchPage({ findElement, readTitle, navigationEvents: ['yt-navigate-finish'] }, onChange);

/** YouTube puts the title in the tab title, e.g. "(2) Blackbird lesson - YouTube". Best effort. */
function readTitle(): string | undefined {
  const title = document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube$/, '').trim();
  return title || undefined;
}

/** The Shorts feed keeps several `<video>` elements, so pick the one most on screen. */
function findElement(): HTMLVideoElement | null {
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
