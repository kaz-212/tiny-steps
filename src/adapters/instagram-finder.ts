import type { WatchVideo } from './active-video';
import { visibleArea } from './visible-area';
import { watchPage } from './watch-video';

/**
 * Finds the `<video>` playing on Instagram. Instagram navigates without reloading, keeps several
 * `<video>` elements on the page while scrolling Reels, and may reuse an element for the next Reel
 * or replace it. The address (which carries each Reel's own code) is what tells Videos apart, and
 * a new element for the same address is reported too. Kept separate from the controller so a
 * change to Instagram's page only touches this file.
 */
export const watchInstagramVideo: WatchVideo = (onChange) => {
  let titleBeforeNavigation: string | null = null;
  let titleSeen: string | null = null;

  // The tab title may not catch up with the address as the next Reel scrolls in. A title that is
  // exactly what the previous Reel had is not the new Reel's, so it is left unread.
  function readTitle(): string | undefined {
    const title = pageTitle();
    if (!title || title === 'Instagram' || title === titleBeforeNavigation) return undefined;
    return title;
  }

  let lastAddress = location.href;
  return watchPage(
    {
      findElement: () => {
        if (location.href !== lastAddress) {
          lastAddress = location.href;
          titleBeforeNavigation = titleSeen;
        }
        titleSeen = pageTitle();
        return findElement();
      },
      readTitle,
    },
    onChange,
  );
};

/** The tab title without Instagram's unread-count prefix, e.g. "(3) Instagram". */
function pageTitle(): string {
  return document.title.replace(/^\(\d+\+?\)\s*/, '').trim();
}

/** The most on-screen `<video>`; if two are equally so, the one that is playing. */
function findElement(): HTMLVideoElement | null {
  let best: HTMLVideoElement | null = null;
  let bestPlaying = false;
  let bestArea = 0;
  for (const video of document.querySelectorAll('video')) {
    const area = visibleArea(video);
    if (area <= 0) continue;
    const playing = !video.paused && !video.ended;
    if (area > bestArea || (area === bestArea && playing && !bestPlaying)) {
      best = video;
      bestPlaying = playing;
      bestArea = area;
    }
  }
  return best;
}
