import type { Player } from '../controller/ports';

/** Wraps a page's `<video>` element as a Player, keeping the browser's pitch preservation on. */
export function createVideoPlayer(video: HTMLVideoElement): Player {
  video.preservesPitch = true;

  return {
    currentTime: () => video.currentTime,
    duration: () => (Number.isFinite(video.duration) ? video.duration : 0),
    paused: () => video.paused,
    speed: () => video.playbackRate,
    setSpeed(speed) {
      video.preservesPitch = true;
      video.playbackRate = speed;
    },
    play() {
      void video.play().catch(() => {});
    },
    pause: () => video.pause(),
    jumpTo(moment) {
      // A Video that has played to its very end stops there; a Loop ending at the end must restart it.
      const wasEnded = video.ended;
      video.currentTime = moment;
      if (wasEnded) void video.play().catch(() => {});
    },
  };
}
