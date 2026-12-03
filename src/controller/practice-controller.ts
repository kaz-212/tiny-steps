import { formatMoment, pluralize } from './format';
import { exportFile, libraryEntries, type LibraryExport, type LibraryView } from './library';
import { recognizeVideo } from './video-id';
import type { Clock, Loop, Marker, Player, Store, VideoRecord } from './ports';

export type { LibraryEntry, LibraryExport, LibraryView } from './library';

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

/** A change the musician makes from the panel to the current Video. Markers and Loops are named by their IDs. */
type VideoCommand =
  | { type: 'rename'; item: ItemKind; id: string; name: string }
  | { type: 'delete'; item: ItemKind; id: string }
  /** Jump to a Marker. */
  | { type: 'jump'; id: string }
  /** Make a Loop the Active Loop. */
  | { type: 'activate'; id: string };

/** A change the musician makes from the panel to the Library. */
type LibraryCommand =
  /** Take a Video out of the Library for good, with every Marker and Loop saved for it. Works whether or not that Video is on the page. */
  | { type: 'removeVideo'; videoId: string };

export type PanelCommand = VideoCommand | LibraryCommand;

/** What the panel lists for the current Video. Times are already formatted. */
export interface PanelView {
  /** In time order. */
  markers: { id: string; name: string; moment: string; /** The number key that jumps here (1–9), if any. */ number: number | null }[];
  /** In the order they were made. */
  loops: { id: string; name: string; start: string; end: string; active: boolean }[];
}

/** What the Practice Bar draws, in seconds: it has no rules of its own, only positions to place. */
export interface BarView {
  /** The Video's length; 0 while it isn't known yet. */
  length: number;
  /** The current moment. */
  moment: number;
  /** In time order. */
  markers: { moment: number; /** The number key that jumps here (1–9), if any. */ number: number | null }[];
  /** In the order they were made. */
  loops: { start: number; end: number; active: boolean }[];
}

/** One line of the Legend: the key(s) as the musician reads them, and what they do. */
export interface LegendRow {
  keys: string;
  action: string;
}

/** The Legend's rows under one heading. */
export interface LegendGroup {
  title: string;
  rows: LegendRow[];
}

export interface ViewState {
  /**
   * True while the tool is on. The content script runs its tick and the Active Video finder only
   * while this is true, so a switched-off tool is idle. Switching off makes the controller forget the
   * Video; the finder, once started, reports the current one (or none) straight away.
   */
  on: boolean;
  /** The badge on the Video; null while the tool is off. */
  badge: { moment: string | null; speed: string | null; loop: string | null; gap: string | null } | null;
  /** The current pop-up message, if any. */
  popup: string | null;
  /** The Practice Bar; null while the tool is off or there is no Video. */
  bar: BarView | null;
  /** The Legend of every key; null while it is hidden or the tool is off. */
  legend: LegendGroup[] | null;
  /** The panel; null while it is closed or the tool is off. */
  panel: PanelView | null;
  /** The Library, shown in the panel; null whenever the panel is. */
  library: LibraryView | null;
  /** True while the Video is to be shown full-screen with only the tool's own UI over it; false while the tool is off. */
  fullscreen: boolean;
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
  /**
   * Applies a change from the panel. Ignored while the tool is off. Removing a Video from the Library
   * also works with no Video on the page, or before the page's Video has loaded.
   */
  panelCommand(command: PanelCommand): void;
  /**
   * Writes every record in the Store, Markers and Loops included, into a file and hands it to `save`
   * (the download), then confirms with a pop-up. If there is nothing to write, or the Store or `save`
   * fails, a pop-up says so instead. Does nothing while the tool is off.
   */
  exportLibrary(save: (file: LibraryExport) => void | Promise<void>): Promise<void>;
  /**
   * Moves to a moment picked on the Practice Bar, with the same rules as a jump: kept within the
   * Video, and switching the Active Loop off if it lands past the Loop's end. Ignored while the
   * tool is off or there is no Video.
   */
  scrubTo(moment: number): void;
  /** Shows or hides the Legend, like the `?` key (for the badge's `?` button). Ignored while the tool is off. */
  toggleLegend(): void;
  /**
   * The browser left full-screen without the tool asking (`Esc`, or it refused the request): clears
   * the full-screen flag so the view matches.
   */
  fullscreenEnded(): void;
  /** Call often (every ~25ms): it keeps the badge and pop-ups current and repeats the Active Loop. */
  tick(): void;
  view(): ViewState;
}

export interface PracticeControllerDeps {
  store: Store;
  clock: Clock;
  /**
   * Start as the musician left things when they opened a Video from the Library: the tool on and
   * the panel open. Off and closed if omitted.
   */
  resumeFromLibrary?: boolean;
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

/** The number key (1–9) that jumps to the Marker at this place in time order, if it has one. */
function markerKeyNumber(index: number): number | null {
  return index < 9 ? index + 1 : null;
}

function describeLoop(loop: Loop): string {
  return `${formatMoment(loop.start)}–${formatMoment(loop.end)}`;
}

/** Round off float noise (4.3 + 0.1) so moments stay tidy. */
function roundMoment(moment: number): number {
  return Math.round(moment * 1000) / 1000;
}

/** The Legend's headings, in the order they are shown. */
type KeyGroup = 'Playback' | 'Markers' | 'Loops' | 'View';

/**
 * One entry of the keymap. The keys the tool answers to and the Legend's rows both come from these,
 * so the Legend can't drift from what the keys do.
 */
interface KeyBinding {
  group: KeyGroup;
  /** The key(s) as the Legend shows them. */
  keys: string;
  action: string;
  matches(key: string): boolean;
  /** True for the key that works while the tool is off. */
  alwaysOn?: boolean;
  /** True if it needs a Video on the page to act on. */
  needsVideo?: boolean;
  /** True if holding the key down keeps acting, rather than acting once. */
  repeats?: boolean;
  run(press: KeyPress, player: Player | null): void;
}

/** Matches a key typed in either case (letters), or exactly (symbols). */
const keyIs = (...keys: string[]) => (key: string) => keys.includes(key.length === 1 ? key.toLowerCase() : key);

export function createPracticeController({ store, clock, resumeFromLibrary = false }: PracticeControllerDeps): PracticeController {
  let on = resumeFromLibrary;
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
  let legendOpen = false;
  let fullscreen = false;
  /**
   * True from switching on until the finder next reports. The finder only runs while the tool is on,
   * so it is that report that says whether there is a Video, and the switch-on pop-up waits for it.
   */
  let awaitingFirstReport = false;
  /** The Library's records, read from the Store only while the panel is open. */
  let library: { state: 'loading' } | { state: 'failed' } | { state: 'ready'; records: VideoRecord[] } | null = null;
  /** Changes whenever the Library is read or dropped, so a late answer can tell it is out of date. */
  let libraryToken = 0;
  /** The Store writes, one after another, so they land in the order they were made. Never rejects. */
  let writes: Promise<void> = Promise.resolve();

  function activeLoop(): Loop | undefined {
    return loops.find((loop) => loop.id === activeLoopId);
  }

  function showPopup(message: string) {
    // Nothing expires a pop-up while off (the tick is stopped), so a late one (an export finishing) is dropped.
    if (!on) return;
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

  /** Runs a Store write once the earlier ones have finished, whether they worked or not. */
  function write(operation: () => Promise<void>): Promise<void> {
    const written = writes.then(operation);
    writes = written.catch(() => {});
    return written;
  }

  /** Reads every record once the writes made so far have landed. */
  function listRecords(): Promise<VideoRecord[]> {
    return writes.then(() => store.list());
  }

  /** Reads the Library from the Store. Keeps showing what it has meanwhile, so the list doesn't flicker. */
  function refreshLibrary() {
    if (!panelOpen) return;
    const token = ++libraryToken;
    listRecords().then(
      (records) => {
        if (token === libraryToken) library = { state: 'ready', records };
      },
      () => {
        if (token === libraryToken) library = { state: 'failed' };
      },
    );
  }

  function openPanel() {
    panelOpen = true;
    library = { state: 'loading' };
    refreshLibrary();
  }

  function closePanel() {
    panelOpen = false;
    library = null;
    libraryToken++;
  }

  function libraryView(): LibraryView | null {
    if (library?.state !== 'ready') return library;
    return { state: 'ready', entries: libraryEntries(library.records, { now: clock.now(), currentVideoId: videoId }) };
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
    const forVideoId = videoId;
    const record = { videoId, address, title: savedTitle, lastOpened: clock.now(), markers, loops };
    write(() => (empty ? store.remove(forVideoId) : store.save(record)))
      .catch(() => showPopup("Could not save this Video's Markers and Loops"))
      .finally(refreshLibrary);
  }

  /**
   * Takes a Video out of the Library: its record goes from the Store, Markers and Loops with it. If it
   * is the Video on the page, what the tool holds for it goes too, so nothing saves it back.
   */
  function removeVideo(removedId: string) {
    if (removedId === videoId) {
      unloadSaved();
      // Nothing is saved for it now, so it is as good as loaded: a new Marker starts it afresh.
      savedState = 'loaded';
    }
    // The row goes at once; the refresh below puts it back if the Store could not remove it.
    if (library?.state === 'ready') {
      const remaining = library.records.filter((record) => record.videoId !== removedId);
      library = { state: 'ready', records: remaining };
    }
    write(() => store.remove(removedId))
      .catch(() => {
        showPopup('Could not remove the Video from the Library');
        // The page let go of the Video's Markers and Loops, but the Store still has them: read them back, so the two match.
        return writes.then(() => (removedId === videoId ? loadSaved() : undefined));
      })
      .finally(refreshLibrary);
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

  function applyPanelCommand(player: Player, command: VideoCommand) {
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
        number: markerKeyNumber(index),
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

  /** Moves to `target` seconds, kept within the Video, switching the Active Loop off if that is past its end. */
  function moveWithinVideo(player: Player, target: number) {
    const length = player.duration();
    const floored = Math.max(0, target);
    // A length of 0 means the Video's length isn't known yet, so there is no end to stop at.
    const bounded = length > 0 ? Math.min(length, floored) : floored;
    const moment = roundMoment(bounded);
    const loopNote = switchOffLoopIfPassed(moment);
    player.jumpTo(moment);
    if (loopNote) showPopup(loopNote);
  }

  function nudge(player: Player, seconds: number) {
    moveWithinVideo(player, player.currentTime() + seconds);
  }

  function barView(): BarView | null {
    if (!player) return null;
    return {
      length: player.duration(),
      moment: player.currentTime(),
      markers: markersInTimeOrder().map((marker, index) => ({ moment: marker.moment, number: markerKeyNumber(index) })),
      loops: loops.map((loop) => ({ start: loop.start, end: loop.end, active: loop.id === activeLoopId })),
    };
  }

  function toggleTool() {
    on = !on;
    awaitingFirstReport = false;
    if (!on) {
      resetSpeed(player);
      gapSeconds = 0;
      legendOpen = false;
      fullscreen = false;
      popup = null;
      closePanel();
      unloadSaved();
      // The finder stops with the tool, so no Video is known until it starts again.
      forgetVideo();
      return;
    }
    // The finder starts with the tool and reports straight away: that report decides the pop-up.
    awaitingFirstReport = true;
    void loadSaved();
  }

  function forgetVideo() {
    player = null;
    videoId = null;
    address = '';
    readTitle = undefined;
  }

  function togglePanel() {
    (panelOpen ? closePanel : openPanel)();
  }

  function togglePlayback(player: Player) {
    const loop = activeLoop();
    if (runningGap && loop) {
      // Cancels the Gap, leaving the Video paused at the Loop's start, ready to play it again.
      runningGap = null;
      player.jumpTo(loop.start);
    } else if (player.paused()) player.play();
    else player.pause();
  }

  const runNudge = ({ key, shift }: KeyPress, target: Player | null) => nudge(target!, NUDGES[key.toLowerCase()]!(shift));
  const runTrim = ({ key }: KeyPress) => withSaved((target) => trimLoop(target, LOOP_TRIMS[key]!));

  /** In the order the Legend shows them, grouped. Keys act only while the tool is on, except the one that switches it on. */
  const keymap: KeyBinding[] = [
    { group: 'Playback', keys: '`', action: 'Tool on / off', matches: keyIs('`'), alwaysOn: true, run: toggleTool },
    {
      group: 'Playback', keys: 'Space', action: 'Play / pause (also cancels a running Gap)', matches: keyIs(' '), needsVideo: true,
      run: (_, target) => togglePlayback(target!),
    },
    {
      group: 'Playback', keys: 'A / S', action: 'Nudge −0.1s / +0.1s', matches: keyIs('a', 's'), needsVideo: true, repeats: true,
      run: runNudge,
    },
    {
      group: 'Playback', keys: 'Z / X', action: 'Nudge −1s / +1s (Shift: 5s)', matches: keyIs('z', 'x'), needsVideo: true, repeats: true,
      run: runNudge,
    },
    {
      group: 'Playback', keys: '- / =', action: 'Speed −5% / +5%', matches: keyIs('-', '='), needsVideo: true, repeats: true,
      run: ({ key }, target) => changeSpeed(target!, key === '-' ? -SPEED_STEP_PERCENT : SPEED_STEP_PERCENT),
    },
    { group: 'Markers', keys: 'M', action: 'Add a Marker here', matches: keyIs('m'), needsVideo: true, run: () => withSaved(addMarker) },
    {
      group: 'Markers', keys: '1–9', action: 'Jump to Marker 1–9', matches: (key) => MARKER_JUMP_KEYS.test(key), needsVideo: true, repeats: true,
      run: ({ key }) => withSaved((target) => jumpToMarkerNumber(target, Number(key))),
    },
    {
      group: 'Loops', keys: '[ / ]', action: 'Set Loop start / end', matches: keyIs('[', ']'), needsVideo: true,
      run: ({ key }) => withSaved(key === '[' ? markLoopStart : markLoopEnd),
    },
    {
      group: 'Loops', keys: 'L', action: 'Active Loop off, or the latest Loop back on', matches: keyIs('l'), needsVideo: true,
      run: () => withSaved(toggleLoop),
    },
    {
      group: 'Loops', keys: 'R', action: 'Back to the start of the Active Loop', matches: keyIs('r'), needsVideo: true, repeats: true,
      run: () => withSaved(restartLoop),
    },
    {
      group: 'Loops', keys: ', / .', action: "Move the Active Loop's start −0.1s / +0.1s", matches: keyIs(',', '.'), needsVideo: true, repeats: true,
      run: runTrim,
    },
    {
      group: 'Loops', keys: '< / >', action: "Move the Active Loop's end −0.1s / +0.1s", matches: keyIs('<', '>'), needsVideo: true, repeats: true,
      run: runTrim,
    },
    { group: 'Loops', keys: 'G', action: 'Gap: none → 1 → 2 → 3s → none', matches: keyIs('g'), needsVideo: true, run: cycleGap },
    { group: 'View', keys: 'P', action: 'Show / hide the panel', matches: keyIs('p'), run: togglePanel },
    { group: 'View', keys: '?', action: 'Show / hide this list', matches: keyIs('?'), run: flipLegend },
    { group: 'View', keys: 'F', action: 'Full-screen on / off', matches: keyIs('f'), needsVideo: true, run: flipFullscreen },
  ];

  /** The Legend: the keymap's rows under their headings, in the keymap's order. */
  function legendView(): LegendGroup[] {
    const groups: LegendGroup[] = [];
    for (const { group, keys, action } of keymap) {
      let entry = groups.find((each) => each.title === group);
      if (!entry) groups.push((entry = { title: group, rows: [] }));
      entry.rows.push({ keys, action });
    }
    return groups;
  }

  function flipLegend() {
    legendOpen = !legendOpen;
  }

  function flipFullscreen() {
    fullscreen = !fullscreen;
  }

  if (resumeFromLibrary) openPanel();

  return {
    keyPress(press) {
      const binding = keymap.find((each) => each.matches(press.key));
      if (!binding || (!on && !binding.alwaysOn)) return { handled: false };
      if (binding.needsVideo && !player) return { handled: false };
      if (!press.repeat || binding.repeats) binding.run(press, player);
      return { handled: true };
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
      // The site gave the same Video a new element (Instagram does as it scrolls), which starts at normal Speed.
      if (on && !videoIdChanged && player && nextPlayer && nextPlayer !== player && nextPlayer.speed() !== player.speed()) {
        nextPlayer.setSpeed(player.speed());
      }
      // Full-screen belongs to one Video: a different one (or none) leaves it.
      if (videoIdChanged) fullscreen = false;
      videoId = nextVideoId;
      player = nextPlayer;
      address = video?.address ?? '';
      readTitle = video?.title;
      if (on && awaitingFirstReport) {
        awaitingFirstReport = false;
        showPopup(player ? 'Press ? for keys, P for the panel' : 'No Video found');
      }
      if (!videoIdChanged) return Promise.resolve();
      if (on) return loadSaved();
      unloadSaved();
      return Promise.resolve();
    },
    panelCommand(command) {
      if (!on) return;
      if (command.type === 'removeVideo') removeVideo(command.videoId);
      else withSaved((target) => applyPanelCommand(target, command));
    },
    async exportLibrary(save) {
      if (!on) return;
      try {
        const records = await listRecords();
        if (records.length === 0) return showPopup('Nothing to export yet');
        await save(exportFile(records, clock.now()));
        showPopup(`Exported ${pluralize(records.length, 'Video')}`);
      } catch {
        showPopup('Could not export the Library');
      }
    },
    scrubTo(moment) {
      if (on && player) moveWithinVideo(player, moment);
    },
    toggleLegend() {
      if (on) flipLegend();
    },
    fullscreenEnded() {
      fullscreen = false;
    },
    tick() {
      expirePopup();
      const loop = activeLoop();
      if (!on || !player || !loop) runningGap = null;
      else repeatLoop(player, loop);
    },
    view: () => ({
      on,
      badge: on
        ? { moment: badgeMoment(), speed: player ? speedLabel(player.speed()) : null, loop: loopLabel(), gap: gapLabel() }
        : null,
      popup: popup?.message ?? null,
      bar: on ? barView() : null,
      legend: on && legendOpen ? legendView() : null,
      panel: on && panelOpen ? panelView() : null,
      library: on && panelOpen ? libraryView() : null,
      fullscreen: on && fullscreen,
      videoId,
    }),
  };
}
