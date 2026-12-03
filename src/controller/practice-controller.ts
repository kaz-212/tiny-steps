import { formatAgo, formatMoment } from './format';
import { platformOf, recognizeVideo } from './video-id';
import type { Clock, Loop, Marker, Player, Store, VideoRecord } from './ports';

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

type ItemKind = 'marker' | 'loop';

/** A change the musician makes from the panel. Markers and Loops are named by their IDs. */
export type PanelCommand =
  | { type: 'rename'; item: ItemKind; id: string; name: string }
  | { type: 'delete'; item: ItemKind; id: string }
  /** Jump to a Marker. */
  | { type: 'jump'; id: string }
  /** Make a Loop the Active Loop. */
  | { type: 'activate'; id: string };

/** What the panel lists for the current Video. Times are already formatted. */
export interface PanelView {
  /** In time order. */
  markers: { id: string; name: string; moment: string; /** The number key that jumps here (1–9), if any. */ number: number | null }[];
  /** In the order they were made. */
  loops: { id: string; name: string; start: string; end: string; active: boolean }[];
}

/** One Video in the Library. */
export interface LibraryEntry {
  videoId: string;
  /** The Video's title, or its address when the title isn't known. */
  title: string;
  /** The site it is on, e.g. "YouTube". */
  platform: string;
  markers: number;
  loops: number;
  /** When it was last opened, e.g. "3 days ago". */
  lastOpened: string;
  /** Where to open it: the address it was last opened at. */
  address: string;
  /** True for the Video on the page now. */
  current: boolean;
}

/** The Library as the panel shows it: every Video with a Marker or Loop, most recently opened first. */
export interface LibraryView {
  /** `loading` until the Store answers; `failed` if it couldn't be read. */
  state: 'loading' | 'ready' | 'failed';
  entries: LibraryEntry[];
}

/** The Library written out as a file. The format is JSON so that an import can be added later. */
export interface LibraryExport {
  filename: string;
  json: string;
}

export interface ViewState {
  /** The badge on the Video; null while the tool is off. */
  badge: { moment: string | null; speed: string | null; loop: string | null; gap: string | null } | null;
  /** The current pop-up message, if any. */
  popup: string | null;
  /** The panel; null while it is closed or the tool is off. */
  panel: PanelView | null;
  /** The Library, shown in the panel; null whenever the panel is. */
  library: LibraryView | null;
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
   * Reports the Video now on the page (or none). While the tool is on, resolves once the Video's
   * saved Markers and Loops have loaded. While it is off, nothing is loaded and it resolves at once.
   */
  videoChanged(video: VideoOnPage | null): Promise<void>;
  /** Applies a change from the panel. Ignored while the tool is off. */
  panelCommand(command: PanelCommand): void;
  /**
   * Gathers every Video in the Library, Markers and Loops included, into a file for the UI to save.
   * Resolves to null (with a pop-up saying why) if there is nothing to write or the Store can't be read,
   * and to null while the tool is off.
   */
  exportLibrary(): Promise<LibraryExport | null>;
  /** Call often (every ~25ms): it keeps the badge and pop-ups current and repeats the Active Loop. */
  tick(): void;
  view(): ViewState;
}

export interface PracticeControllerDeps {
  store: Store;
  clock: Clock;
}

const POPUP_MS = 2000;
const EXPORT_FORMAT = 'tiny-steps-library';
const EXPORT_VERSION = 1;
/** Nudge sizes in seconds, by lower-cased key. Z and X take the larger step with Shift. */
const NUDGES: Record<string, (shift: boolean) => number> = {
  a: () => -0.1,
  s: () => 0.1,
  z: (shift) => (shift ? -5 : -1),
  x: (shift) => (shift ? 5 : 1),
};
const MARKER_JUMP_KEYS = /^[1-9]$/;
const PRE_ROLL = 0.05;
const LOOP_TRIM = 0.1;
/** Which edge of the Active Loop a trim key moves, and by how much. */
type LoopEdge = 'start' | 'end';
const LOOP_TRIMS: Record<string, { edge: LoopEdge; seconds: number }> = {
  ',': { edge: 'start', seconds: -LOOP_TRIM },
  '.': { edge: 'start', seconds: LOOP_TRIM },
  '<': { edge: 'end', seconds: -LOOP_TRIM },
  '>': { edge: 'end', seconds: LOOP_TRIM },
};
/** The Gap lengths `G` cycles through, in seconds. */
const GAP_SECONDS = [0, 1, 2, 3];
const NORMAL_SPEED = 1;
const SPEED_STEP_PERCENT = 5;
const MIN_SPEED_PERCENT = 25;
const MAX_SPEED_PERCENT = 150;

function speedLabel(speed: number): string {
  return `${Math.round(speed * 100)}%`;
}

/** "Marker N" or "Loop N": one more than the highest N among the auto-named items, so numbers aren't reused. */
function nextName(kind: 'Marker' | 'Loop', items: { name: string }[]): string {
  const pattern = new RegExp(`^${kind} (\\d+)$`);
  const numbers = items.map((item) => Number(pattern.exec(item.name)?.[1] ?? 0));
  return `${kind} ${Math.max(0, ...numbers) + 1}`;
}

/** The records that make up the Library: those with a Marker or Loop, most recently opened first. */
function libraryRecords(records: VideoRecord[]): VideoRecord[] {
  return records.filter((record) => record.markers.length + record.loops.length > 0).sort((a, b) => b.lastOpened - a.lastOpened);
}

function describeLoop(loop: Loop): string {
  return `${formatMoment(loop.start)}–${formatMoment(loop.end)}`;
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
  /**
   * The current Video's Markers and Loops, in the order they were added. They are read from the
   * Store only while the tool is on ("idle" otherwise), so a switched-off tool never touches it.
   */
  let markers: Marker[] = [];
  let loops: Loop[] = [];
  /** The one Loop currently repeating, if any. Not saved: a revisit starts in free play. */
  let activeLoopId: string | null = null;
  /** Where `[` was pressed (Pre-roll applied) and the moment it was pressed at, until `]` finishes the Loop. */
  let pendingStart: { start: number; marked: number } | null = null;
  /** The silent pause after each repeat of the Active Loop, in seconds (0 = none). Not saved. */
  let gapSeconds = 0;
  /** The Gap running now, until this Clock time, if any. The Video is paused for its length. */
  let runningGap: { until: number; seconds: number } | null = null;
  let savedState: 'idle' | 'loading' | 'loaded' | 'failed' = 'idle';
  let savedLoading: Promise<void> = Promise.resolve();
  /** Changes whenever a load starts or is abandoned, so a late answer can tell it is out of date. */
  let loadToken = 0;
  /** True once the Store holds a record for the current Video. */
  let hasRecord = false;
  /** The title already saved for the current Video, kept when only refreshing when it was opened. */
  let savedTitle: string | null = null;
  let popup: { message: string; until: number } | null = null;
  let panelOpen = false;
  /** The Library's records, read from the Store only while the panel is open. */
  let library: { state: LibraryView['state']; records: VideoRecord[] } | null = null;
  /** Changes whenever the Library is read or dropped, so a late answer can tell it is out of date. */
  let libraryToken = 0;

  function activeLoop(): Loop | undefined {
    return loops.find((loop) => loop.id === activeLoopId);
  }

  function showPopup(message: string) {
    popup = { message, until: clock.now() + POPUP_MS };
  }

  function expirePopup() {
    if (popup && clock.now() >= popup.until) popup = null;
  }

  function badgeMoment(): string | null {
    return player ? formatMoment(player.currentTime()) : null;
  }

  function loopLabel(): string | null {
    const loop = activeLoop();
    return loop ? `${loop.name} ${describeLoop(loop)}` : null;
  }

  function gapLabel(): string | null {
    // A running Gap shows even if the setting has since changed: it still ends the silence on its own.
    if (!runningGap) return gapSeconds === 0 ? null : `Gap ${gapSeconds}s`;
    const left = Math.max(0, runningGap.until - clock.now()) / 1000;
    // Rounded up to a tenth, so it reads 0.0s only once the Gap is over.
    return `Gap ${runningGap.seconds}s: ${(Math.ceil(left * 10 - 1e-9) / 10).toFixed(1)}s left`;
  }

  function cycleGap() {
    gapSeconds = GAP_SECONDS.find((seconds) => seconds > gapSeconds) ?? 0;
    showPopup(gapSeconds === 0 ? 'Gap off' : `Gap ${gapSeconds}s`);
  }

  /**
   * Runs the Active Loop's repeat: at its end, pauses for the Gap (if any), then restarts it.
   * The Gap is timed on the Clock, because the paused Player's own time doesn't move.
   */
  function repeatLoop(player: Player, loop: Loop) {
    if (runningGap) {
      // Moving elsewhere takes over: leave the Video where the musician put it. Playing on from
      // outside the tool (a click on the Video) ends the silence early.
      if (player.currentTime() < loop.end) runningGap = null;
      else if (!player.paused() || clock.now() >= runningGap.until) restartAfterGap(player, loop);
      return;
    }
    if (player.currentTime() < loop.end) return;
    if (gapSeconds > 0) {
      player.pause();
      runningGap = { until: clock.now() + gapSeconds * 1000, seconds: gapSeconds };
      return;
    }
    // A Video that has played to its very end stops there, so a Loop ending there must restart it.
    const stoppedAtEnd = player.paused() && player.duration() > 0 && player.currentTime() >= player.duration();
    player.jumpTo(loop.start);
    if (stoppedAtEnd) player.play();
  }

  function restartAfterGap(player: Player, loop: Loop) {
    runningGap = null;
    player.jumpTo(loop.start);
    player.play();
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

  /** Reads the Library from the Store. Keeps showing what it has meanwhile, so the list doesn't flicker. */
  function refreshLibrary() {
    if (!panelOpen) return;
    const token = ++libraryToken;
    store.list().then(
      (records) => {
        if (token === libraryToken) library = { state: 'ready', records };
      },
      () => {
        if (token === libraryToken) library = { state: 'failed', records: [] };
      },
    );
  }

  function openPanel() {
    panelOpen = true;
    library = { state: 'loading', records: [] };
    refreshLibrary();
  }

  function closePanel() {
    panelOpen = false;
    library = null;
    libraryToken++;
  }

  function libraryView(): LibraryView | null {
    if (!library) return null;
    const entries = libraryRecords(library.records).map((record) => ({
      videoId: record.videoId,
      title: record.title ?? record.address,
      platform: platformOf(record.videoId),
      markers: record.markers.length,
      loops: record.loops.length,
      lastOpened: formatAgo(record.lastOpened, clock.now()),
      address: record.address,
      current: record.videoId === videoId,
    }));
    return { state: library.state, entries };
  }

  /**
   * `freshTitle` re-reads the title from the page. Skip it when the page may not have caught up
   * with the address yet (just after navigating), keeping the title already saved.
   */
  function saveRecord({ freshTitle }: { freshTitle: boolean }) {
    if (!videoId) return;
    if (freshTitle) savedTitle = readTitle?.() ?? savedTitle;
    // A Video with nothing left leaves the Library: its record goes, not just its Markers and Loops.
    const empty = markers.length === 0 && loops.length === 0;
    hasRecord = !empty;
    const written = empty
      ? store.remove(videoId)
      : store.save({
          videoId,
          address,
          title: savedTitle,
          lastOpened: clock.now(),
          markers,
          loops,
        });
    written.then(refreshLibrary, () => showPopup("Could not save this Video's Markers and Loops"));
  }

  /** Forgets the current Video's Markers and Loops and abandons any load in flight. */
  function unloadSaved() {
    loadToken++;
    markers = [];
    loops = [];
    activeLoopId = null;
    pendingStart = null;
    runningGap = null;
    savedState = 'idle';
    savedLoading = Promise.resolve();
    hasRecord = false;
    savedTitle = null;
  }

  /** Reads the current Video's saved Markers and Loops. Resolves when the Store has answered. */
  function loadSaved(): Promise<void> {
    unloadSaved();
    if (!videoId) return savedLoading;
    const token = loadToken;
    const forVideoId = videoId;
    savedState = 'loading';
    savedLoading = (async () => {
      let record;
      try {
        record = await store.load(forVideoId);
      } catch {
        if (token === loadToken) savedState = 'failed';
        return;
      }
      // The musician may have switched off or moved on while the Store was answering.
      if (token !== loadToken) return;
      markers = record?.markers ?? [];
      loops = record?.loops ?? [];
      savedState = 'loaded';
      hasRecord = record !== undefined;
      savedTitle = record?.title ?? null;
      // Opening a practised Video counts as opening it.
      if (hasRecord) saveRecord({ freshTitle: false });
    })();
    return savedLoading;
  }

  /**
   * Runs a Marker or Loop action once the saved ones are loaded, so adding one can't overwrite them.
   * A key pressed while they are still loading waits its turn (a few milliseconds at most).
   */
  function withSaved(action: (player: Player) => void) {
    const run = () => {
      if (!player) return;
      if (savedState === 'failed') showPopup("Could not load this Video's Markers and Loops");
      else if (savedState === 'loaded') action(player);
    };
    if (savedState !== 'loading') return run();
    const token = loadToken;
    savedLoading = savedLoading.then(() => {
      if (token === loadToken) run();
    });
  }

  function addMarker(player: Player) {
    const marker = { id: crypto.randomUUID(), name: nextName('Marker', markers), moment: roundMoment(player.currentTime()) };
    markers = [...markers, marker];
    saveRecord({ freshTitle: true });
    showPopup(`${marker.name} added at ${formatMoment(marker.moment)}`);
  }

  /**
   * Switches the Active Loop off if `moment` is past its end (it would only pull the Video back to
   * the start). Returns what to tell the musician, or null if the Loop is unaffected.
   */
  function switchOffLoopIfPassed(moment: number): string | null {
    const loop = activeLoop();
    if (!loop || moment <= loop.end) return null;
    activeLoopId = null;
    return `${loop.name} switched off (moved past its end)`;
  }

  function markersInTimeOrder(): Marker[] {
    return [...markers].sort((a, b) => a.moment - b.moment);
  }

  function jumpToMarkerNumber(player: Player, number: number) {
    const marker = markersInTimeOrder()[number - 1];
    if (!marker) {
      showPopup(`No Marker ${number}`);
      return;
    }
    jumpToMarker(player, marker);
  }

  function jumpToMarker(player: Player, marker: Marker) {
    const loopNote = switchOffLoopIfPassed(marker.moment);
    player.jumpTo(marker.moment);
    showPopup([`Jumped to ${marker.name} at ${formatMoment(marker.moment)}`, loopNote].filter(Boolean).join(' · '));
  }

  function markLoopStart(player: Player) {
    const marked = roundMoment(player.currentTime());
    pendingStart = { start: roundMoment(Math.max(0, marked - PRE_ROLL)), marked };
    showPopup(`Loop start set at ${formatMoment(marked)}`);
  }

  function markLoopEnd(player: Player) {
    if (!pendingStart) {
      showPopup('Press [ first to mark where the Loop starts');
      return;
    }
    const end = roundMoment(player.currentTime());
    // The end is judged against where [ was pressed; Pre-roll only moves the start earlier after that.
    if (end <= pendingStart.marked) {
      showPopup(`The end must come after the start (${formatMoment(pendingStart.marked)})`);
      return;
    }
    const loop = { id: crypto.randomUUID(), name: nextName('Loop', loops), start: pendingStart.start, end };
    pendingStart = null;
    loops = [...loops, loop];
    activeLoopId = loop.id;
    player.jumpTo(loop.start);
    saveRecord({ freshTitle: true });
    showPopup(`${loop.name} made: ${describeLoop(loop)}`);
  }

  /** Off if one is active; otherwise the most recent Loop back on. */
  function toggleLoop() {
    const loop = activeLoop() ?? loops[loops.length - 1];
    if (!loop) {
      showPopup('No Loops yet');
      return;
    }
    const switchingOff = loop.id === activeLoopId;
    activeLoopId = switchingOff ? null : loop.id;
    showPopup(`${loop.name} ${switchingOff ? 'off' : 'on'}`);
  }

  function restartLoop(player: Player) {
    const loop = activeLoop();
    if (!loop) {
      showPopup('No Active Loop');
      return;
    }
    player.jumpTo(loop.start);
    showPopup(`Back to the start of ${loop.name} at ${formatMoment(loop.start)}`);
  }

  function trimLoop(player: Player, { edge, seconds }: { edge: LoopEdge; seconds: number }) {
    const loop = activeLoop();
    if (!loop) {
      showPopup('No Active Loop');
      return;
    }
    const length = player.duration();
    let moved = roundMoment(loop[edge] + seconds);
    // Edges stay within the Video (a length of 0 means it isn't known yet, so there is no end to stop at).
    moved = Math.max(0, length > 0 ? Math.min(length, moved) : moved);
    // The start stays before the end: an edge that would reach the other one stays put.
    const valid = edge === 'start' ? moved < loop.end : moved > loop.start;
    if (valid) {
      const trimmed = { ...loop, [edge]: moved };
      loops = loops.map((each) => (each.id === loop.id ? trimmed : each));
      saveRecord({ freshTitle: true });
    }
    showPopup(`${loop.name}: ${describeLoop(activeLoop()!)}`);
  }

  function renameItem(item: ItemKind, id: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (item === 'marker') markers = markers.map((marker) => (marker.id === id ? { ...marker, name: trimmed } : marker));
    else loops = loops.map((loop) => (loop.id === id ? { ...loop, name: trimmed } : loop));
    saveRecord({ freshTitle: true });
  }

  function deleteItem(item: ItemKind, id: string) {
    if (item === 'marker') markers = markers.filter((marker) => marker.id !== id);
    else {
      loops = loops.filter((loop) => loop.id !== id);
      if (activeLoopId === id) activeLoopId = null;
    }
    saveRecord({ freshTitle: true });
  }

  /** Makes the Loop the Active Loop (replacing any other) and starts it from its beginning. */
  function activateLoop(player: Player, id: string) {
    const loop = loops.find((each) => each.id === id);
    if (!loop) return;
    activeLoopId = loop.id;
    // A Gap running for the old Loop is over; the Video stays as it is (playing or paused).
    runningGap = null;
    player.jumpTo(loop.start);
    showPopup(`${loop.name} on`);
  }

  function applyPanelCommand(player: Player, command: PanelCommand) {
    if (command.type === 'rename') return renameItem(command.item, command.id, command.name);
    if (command.type === 'delete') return deleteItem(command.item, command.id);
    if (command.type === 'activate') return activateLoop(player, command.id);
    const marker = markers.find((each) => each.id === command.id);
    if (marker) jumpToMarker(player, marker);
  }

  function panelView(): PanelView {
    return {
      markers: markersInTimeOrder().map((marker, index) => ({
        id: marker.id,
        name: marker.name,
        moment: formatMoment(marker.moment),
        number: index < 9 ? index + 1 : null,
      })),
      loops: loops.map((loop) => ({
        id: loop.id,
        name: loop.name,
        start: formatMoment(loop.start),
        end: formatMoment(loop.end),
        active: loop.id === activeLoopId,
      })),
    };
  }

  function nudge(player: Player, seconds: number) {
    const length = player.duration();
    const target = Math.max(0, player.currentTime() + seconds);
    // A length of 0 means the Video's length isn't known yet, so there is no end to stop at.
    const bounded = length > 0 ? Math.min(length, target) : target;
    const moment = roundMoment(bounded);
    const loopNote = switchOffLoopIfPassed(moment);
    player.jumpTo(moment);
    if (loopNote) showPopup(loopNote);
  }

  return {
    keyPress({ key, shift, repeat }) {
      if (key === '`') {
        if (repeat) return { handled: true };
        on = !on;
        if (on && !player) showPopup('No Video found');
        if (!on) {
          resetSpeed(player);
          gapSeconds = 0;
          closePanel();
          unloadSaved();
        } else {
          void loadSaved();
        }
        return { handled: true };
      }
      if (on && key.toLowerCase() === 'p') {
        if (!repeat) (panelOpen ? closePanel : openPanel)();
        return { handled: true };
      }
      if (on && player && key === ' ') {
        if (repeat) return { handled: true };
        const loop = activeLoop();
        if (runningGap && loop) {
          // Cancels the Gap, leaving the Video paused at the Loop's start, ready to play it again.
          runningGap = null;
          player.jumpTo(loop.start);
        } else if (player.paused()) player.play();
        else player.pause();
        return { handled: true };
      }
      if (on && player && (key === '-' || key === '=')) {
        changeSpeed(player, key === '-' ? -SPEED_STEP_PERCENT : SPEED_STEP_PERCENT);
        return { handled: true };
      }
      if (on && player && key.toLowerCase() === 'm') {
        if (!repeat) withSaved(addMarker);
        return { handled: true };
      }
      if (on && player && MARKER_JUMP_KEYS.test(key)) {
        withSaved((target) => jumpToMarkerNumber(target, Number(key)));
        return { handled: true };
      }
      if (on && player && key === '[') {
        if (!repeat) withSaved(markLoopStart);
        return { handled: true };
      }
      if (on && player && key === ']') {
        if (!repeat) withSaved(markLoopEnd);
        return { handled: true };
      }
      if (on && player && key.toLowerCase() === 'g') {
        if (!repeat) cycleGap();
        return { handled: true };
      }
      if (on && player && key.toLowerCase() === 'l') {
        if (!repeat) withSaved(toggleLoop);
        return { handled: true };
      }
      if (on && player && key.toLowerCase() === 'r') {
        withSaved(restartLoop);
        return { handled: true };
      }
      const trim = LOOP_TRIMS[key];
      if (on && player && trim) {
        withSaved((target) => trimLoop(target, trim));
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
      if (on) return loadSaved();
      unloadSaved();
      return Promise.resolve();
    },
    panelCommand(command) {
      if (on) withSaved((target) => applyPanelCommand(target, command));
    },
    async exportLibrary() {
      if (!on) return null;
      let records: VideoRecord[];
      try {
        records = libraryRecords(await store.list());
      } catch {
        showPopup('Could not export the Library');
        return null;
      }
      if (records.length === 0) {
        showPopup('Nothing to export yet');
        return null;
      }
      const now = new Date(clock.now()).toISOString();
      showPopup(`Exported ${records.length} Video${records.length === 1 ? '' : 's'}`);
      return {
        filename: `tiny-steps-library-${now.slice(0, 10)}.json`,
        json: JSON.stringify({ format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now, videos: records }, null, 2),
      };
    },
    tick() {
      expirePopup();
      const loop = activeLoop();
      if (!on || !player || !loop) runningGap = null;
      else repeatLoop(player, loop);
    },
    view: () => ({
      badge: on
        ? { moment: badgeMoment(), speed: player ? speedLabel(player.speed()) : null, loop: loopLabel(), gap: gapLabel() }
        : null,
      popup: popup?.message ?? null,
      panel: on && panelOpen ? panelView() : null,
      library: on && panelOpen ? libraryView() : null,
      videoId,
    }),
  };
}
