import { formatMoment } from './format';
import { recognizeVideo } from './video-id';
import type { Clock, Player, Store } from './ports';

export interface KeyPress {
  /** `KeyboardEvent.key`, e.g. `` ` ``, ` ` (Space), `m`. */
  key: string;
  shift: boolean;
  /** True for the auto-repeats sent while a key is held down. */
  repeat?: boolean;
}

export interface KeyResult {
  /** True if the tool used the key, so the key listener must keep it from the site. */
  handled: boolean;
}

export interface ViewState {
  /** The badge on the Video; null while the tool is off. */
  badge: { moment: string | null } | null;
  /** The current pop-up message, if any. */
  popup: string | null;
  /** The recognised Video, or null if the address isn't a Video. */
  videoId: string | null;
}

export interface PracticeController {
  keyPress(press: KeyPress): KeyResult;
  videoChanged(video: { address: string; player: Player } | null): void;
  /** Call regularly (every ~100ms) so the badge and pop-ups stay current. */
  tick(): void;
  view(): ViewState;
}

export interface PracticeControllerDeps {
  store: Store;
  clock: Clock;
}

const POPUP_MS = 2000;

export function createPracticeController({ clock }: PracticeControllerDeps): PracticeController {
  let on = false;
  let player: Player | null = null;
  let videoId: string | null = null;
  let popup: { message: string; until: number } | null = null;

  function showPopup(message: string) {
    popup = { message, until: clock.now() + POPUP_MS };
  }

  function expirePopup() {
    if (popup && clock.now() >= popup.until) popup = null;
  }

  function badgeMoment(): string | null {
    return player ? formatMoment(player.currentTime()) : null;
  }

  return {
    keyPress({ key, repeat }) {
      if (key === '`') {
        if (repeat) return { handled: true };
        on = !on;
        if (on && !player) showPopup('No Video found');
        return { handled: true };
      }
      if (on && player && key === ' ') {
        if (repeat) return { handled: true };
        if (player.paused()) player.play();
        else player.pause();
        return { handled: true };
      }
      return { handled: false };
    },
    videoChanged(video) {
      videoId = video ? recognizeVideo(video.address) : null;
      player = video && videoId ? video.player : null;
    },
    tick: expirePopup,
    view: () => ({
      badge: on ? { moment: badgeMoment() } : null,
      popup: popup?.message ?? null,
      videoId,
    }),
  };
}
