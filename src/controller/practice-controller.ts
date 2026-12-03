import { formatMoment } from './format';
import { recognizeVideo } from './video-id';
import type { Clock, Marker, Player, Store } from './ports';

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

export interface VideoOnPage {
  address: string;
  player: Player;
  /** Reads the Video's title from the page, if it can; called when saving, once the page has settled. */
  title?: () => string | undefined;
}

export interface PracticeController {
  keyPress(press: KeyPress): KeyResult;
  /**
   * Reports the Video now on the page (or none). Resolves once the Video's saved Markers have
   * been loaded, which is when Marker keys start working for it.
   */
  videoChanged(video: VideoOnPage | null): Promise<void>;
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
const MARKER_JUMP_KEYS = /^[1-9]$/;
const MARKER_NAME = /^Marker (\d+)$/;
const NORMAL_SPEED = 1;
const SPEED_STEP_PERCENT = 5;
const MIN_SPEED_PERCENT = 25;
const MAX_SPEED_PERCENT = 150;

function speedLabel(speed: number): string {
  return `${Math.round(speed * 100)}%`;
}

/** "Marker N" for the smallest N not already taken by an auto-named Marker. */
function nextMarkerName(markers: Marker[]): string {
  const taken = new Set(markers.map((marker) => Number(MARKER_NAME.exec(marker.name)?.[1])));
  let number = 1;
  while (taken.has(number)) number++;
  return `Marker ${number}`;
}

/** Round off float noise (4.3 + 0.1) so moments stay tidy. */
function roundMoment(moment: number): number {
  return Math.round(moment * 1000) / 1000;
}

export function createPracticeController({ store, clock }: PracticeControllerDeps): PracticeController {
  let on = false;
  let player: Player | null = null;
  let videoId: string | null = null;
  let address = '';
  let readTitle: VideoOnPage['title'];
  /** The current Video's Markers, in the order they were added. Valid only once `markersState` is "loaded". */
  let markers: Marker[] = [];
  let markersState: 'loading' | 'loaded' | 'failed' = 'loading';
  /** True once the Store holds a record for the current Video. */
  let hasRecord = false;
  /** The title already saved for the current Video, kept when only refreshing when it was opened. */
  let savedTitle: string | null = null;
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

  /**
   * `freshTitle` re-reads the title from the page. Skip it when the page may not have caught up
   * with the address yet (just after navigating), keeping the title already saved.
   */
  function saveRecord({ freshTitle }: { freshTitle: boolean }) {
    if (!videoId) return;
    hasRecord = true;
    if (freshTitle) savedTitle = readTitle?.() ?? savedTitle;
    store
      .save({
        videoId,
        address,
        title: savedTitle,
        lastOpened: clock.now(),
        markers,
      })
      .catch(() => showPopup("Could not save this Video's Markers"));
  }

  async function loadMarkers(forVideoId: string) {
    let record;
    try {
      record = await store.load(forVideoId);
    } catch {
      if (videoId === forVideoId) markersState = 'failed';
      return;
    }
    // The musician may have moved on while the Store was answering.
    if (videoId !== forVideoId) return;
    markers = record?.markers ?? [];
    markersState = 'loaded';
    hasRecord = record !== undefined;
    savedTitle = record?.title ?? null;
    if (on && hasRecord) saveRecord({ freshTitle: false });
  }

  /** Markers need the saved ones loaded first; otherwise adding one could overwrite them. */
  function markersReady(): boolean {
    if (markersState === 'loading') showPopup("Still loading this Video's Markers");
    if (markersState === 'failed') showPopup("Could not load this Video's Markers");
    return markersState === 'loaded';
  }

  function addMarker(player: Player) {
    if (!markersReady()) return;
    const marker = { id: crypto.randomUUID(), name: nextMarkerName(markers), moment: roundMoment(player.currentTime()) };
    markers = [...markers, marker];
    saveRecord({ freshTitle: true });
    showPopup(`${marker.name} added at ${formatMoment(marker.moment)}`);
  }

  function jumpToMarker(player: Player, number: number) {
    if (!markersReady()) return;
    const ordered = [...markers].sort((a, b) => a.moment - b.moment);
    const marker = ordered[number - 1];
    if (!marker) {
      showPopup(`No Marker ${number}`);
      return;
    }
    player.jumpTo(marker.moment);
    showPopup(`Jumped to ${marker.name} at ${formatMoment(marker.moment)}`);
  }

  function nudge(player: Player, seconds: number) {
    const length = player.duration();
    const target = Math.max(0, player.currentTime() + seconds);
    // A length of 0 means the Video's length isn't known yet, so there is no end to stop at.
    const bounded = length > 0 ? Math.min(length, target) : target;
    player.jumpTo(roundMoment(bounded));
  }

  return {
    keyPress({ key, shift, repeat }) {
      if (key === '`') {
        if (repeat) return { handled: true };
        on = !on;
        if (on && !player) showPopup('No Video found');
        if (!on) resetSpeed(player);
        if (on && markersState === 'loaded' && hasRecord) saveRecord({ freshTitle: false });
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
      if (on && player && key.toLowerCase() === 'm') {
        if (!repeat) addMarker(player);
        return { handled: true };
      }
      if (on && player && MARKER_JUMP_KEYS.test(key)) {
        jumpToMarker(player, Number(key));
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
      const videoIdChanged = nextVideoId !== videoId;
      videoId = nextVideoId;
      player = nextPlayer;
      address = video?.address ?? '';
      readTitle = video?.title;
      if (!videoIdChanged) return Promise.resolve();
      markers = [];
      markersState = 'loading';
      hasRecord = false;
      savedTitle = null;
      return nextVideoId ? loadMarkers(nextVideoId) : Promise.resolve();
    },
    tick: expirePopup,
    view: () => ({
      badge: on ? { moment: badgeMoment(), speed: player ? speedLabel(player.speed()) : null } : null,
      popup: popup?.message ?? null,
      videoId,
    }),
  };
}
