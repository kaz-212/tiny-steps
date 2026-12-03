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
  badge: { moment: string | null; speed: string | null } | null;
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
/** Nudge sizes in seconds, by lower-cased key. Z and X take the larger step with Shift. */
const NUDGES: Record<string, (shift: boolean) => number> = {
  a: () => -0.1,
  s: () => 0.1,
  z: (shift) => (shift ? -5 : -1),
  x: (shift) => (shift ? 5 : 1),
};
const NORMAL_SPEED = 1;
const SPEED_STEP_PERCENT = 5;
const MIN_SPEED_PERCENT = 25;
const MAX_SPEED_PERCENT = 150;

function speedLabel(speed: number): string {
  return `${Math.round(speed * 100)}%`;
}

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

  function resetSpeed(target: Player | null) {
    target?.setSpeed(NORMAL_SPEED);
  }

  function changeSpeed(player: Player, stepPercent: number) {
    const percent = Math.round(player.speed() * 100) + stepPercent;
    const clamped = Math.min(MAX_SPEED_PERCENT, Math.max(MIN_SPEED_PERCENT, percent));
    player.setSpeed(clamped / 100);
    showPopup(`Speed ${clamped}%`);
  }

  function nudge(player: Player, seconds: number) {
    const length = player.duration();
    const target = Math.max(0, player.currentTime() + seconds);
    // A length of 0 means the Video's length isn't known yet, so there is no end to stop at.
    const bounded = length > 0 ? Math.min(length, target) : target;
    // Round off float noise (4.3 + 0.1) so moments stay tidy.
    player.jumpTo(Math.round(bounded * 1000) / 1000);
  }

  return {
    keyPress({ key, shift, repeat }) {
      if (key === '`') {
        if (repeat) return { handled: true };
        on = !on;
        if (on && !player) showPopup('No Video found');
        if (!on) resetSpeed(player);
        return { handled: true };
      }
      if (on && player && key === ' ') {
        if (repeat) return { handled: true };
        if (player.paused()) player.play();
        else player.pause();
        return { handled: true };
      }
      if (on && player && (key === '-' || key === '=')) {
        changeSpeed(player, key === '-' ? -SPEED_STEP_PERCENT : SPEED_STEP_PERCENT);
        return { handled: true };
      }
      const nudgeSeconds = NUDGES[key.toLowerCase()]?.(shift);
      if (on && player && nudgeSeconds !== undefined) {
        nudge(player, nudgeSeconds);
        return { handled: true };
      }
      return { handled: false };
    },
    videoChanged(video) {
      const nextVideoId = video ? recognizeVideo(video.address) : null;
      const nextPlayer = video && nextVideoId ? video.player : null;
      // The finder wraps the element afresh on every report, so compare Videos, not Players.
      if (on && nextVideoId !== videoId) {
        // Speed isn't saved: each Video starts at normal Speed.
        resetSpeed(player);
        if (nextPlayer !== player) resetSpeed(nextPlayer);
      }
      videoId = nextVideoId;
      player = nextPlayer;
    },
    tick: expirePopup,
    view: () => ({
      badge: on ? { moment: badgeMoment(), speed: player ? speedLabel(player.speed()) : null } : null,
      popup: popup?.message ?? null,
      videoId,
    }),
  };
}
