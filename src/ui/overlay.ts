import { OVERLAY_TAG } from '../adapters/event-source';
import { pluralize } from '../controller/format';
import { PANEL_MARGIN, panelPosition, type PanelPositionStore, type Point } from './panel-position';
import { createPracticeBar } from './practice-bar';
import type { LegendGroup, LibraryEntry, LibraryExport, LibraryView, PanelCommand, PanelView, ViewState } from '../controller/practice-controller';

const STYLE = `
  :host { all: initial; }
  .layer { position: fixed; z-index: 2147483647; pointer-events: none;
           font: 13px/1.3 system-ui, sans-serif; color: #fff; }
  .badge { position: absolute; top: 12px; left: 12px; padding: 4px 10px; border-radius: 999px;
           background: rgba(0, 0, 0, 0.65); border: 1px solid rgba(255, 255, 255, 0.2);
           font-variant-numeric: tabular-nums; white-space: nowrap; }
  .badge b { color: #f59e0b; margin-right: 6px; }
  .badge .speed, .badge .loop, .badge .gap { margin-left: 8px; opacity: 0.85; }
  .badge .loop, .badge .gap { color: #f59e0b; opacity: 1; }
  .badge .legend-button { margin: 0 0 0 10px; padding: 0; width: 18px; height: 18px; border-radius: 50%; border: 1px solid rgba(255, 255, 255, 0.45);
                 background: transparent; color: inherit; font: inherit; font-size: 12px; line-height: 1; cursor: pointer; pointer-events: auto; }
  .badge .legend-button:hover, .badge .legend-button.on { background: rgba(245, 158, 11, 0.4); }
  .legend { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); box-sizing: border-box;
            width: max-content; padding: 12px 16px; border-radius: 10px;
            background: rgba(0, 0, 0, 0.85); border: 1px solid rgba(255, 255, 255, 0.25); column-gap: 28px; }
  .legend .group { break-inside: avoid; margin-bottom: 10px; }
  .legend h3 { margin: 0 0 4px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; color: #f59e0b; }
  .legend .row { display: flex; gap: 10px; margin-bottom: 2px; white-space: nowrap; }
  .legend kbd { flex: none; min-width: 52px; font: inherit; font-weight: 600; color: #f59e0b; }
  .layer.badge-center .badge { left: 50%; transform: translateX(-50%); }
  .popup { position: absolute; left: 50%; bottom: 18%; transform: translateX(-50%);
           padding: 8px 14px; border-radius: 8px; background: rgba(0, 0, 0, 0.8);
           font-size: 15px; white-space: nowrap; }
  .panel { position: fixed; z-index: 2147483647; box-sizing: border-box; width: 300px;
           display: flex; flex-direction: column; border-radius: 10px; color: #fff; overflow: hidden;
           background: #181818; border: 1px solid rgba(255, 255, 255, 0.35);
           box-shadow: 0 8px 28px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(0, 0, 0, 0.6);
           font: 14px/1.3 system-ui, sans-serif; pointer-events: auto; }
  .panel .header { flex: none; display: flex; justify-content: space-between; align-items: center; padding: 6px 12px;
                   background: rgba(255, 255, 255, 0.08); border-bottom: 1px solid rgba(255, 255, 255, 0.15);
                   font-size: 12px; font-weight: 600; cursor: grab; user-select: none; touch-action: none; }
  .panel .header.dragging { cursor: grabbing; }
  .panel .header.fixed { cursor: default; }
  .panel .header .grip { letter-spacing: 2px; opacity: 0.6; }
  .panel .body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 10px 12px; }
  .panel h3 { margin: 10px 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; color: #f59e0b; }
  .panel h3:first-child { margin-top: 0; }
  .panel .empty { color: #bbb; }
  .panel .row { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
  .panel .row.active { background: rgba(245, 158, 11, 0.28); border-radius: 6px; }
  .panel .number { width: 14px; text-align: center; opacity: 0.6; }
  .panel input { flex: 1; min-width: 0; padding: 3px 6px; color: inherit; font: inherit;
                 background: transparent; border: 1px solid transparent; border-radius: 4px; }
  .panel input:hover, .panel input:focus { border-color: rgba(255, 255, 255, 0.35); outline: none; }
  .panel button { padding: 3px 7px; color: inherit; font: inherit; cursor: pointer; border-radius: 4px;
                  background: #3a3a3a; border: 1px solid transparent;
                  font-variant-numeric: tabular-nums; white-space: nowrap; }
  .panel button:hover { background: #555; }
  .panel button.delete { padding: 3px 6px; opacity: 0.7; }
  .panel .row.active button.activate { color: #f59e0b; }
  .panel .library-row { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; padding-right: 6px; border-radius: 6px;
                        background: rgba(255, 255, 255, 0.06); }
  .panel .library-row:hover { background: rgba(255, 255, 255, 0.16); }
  .panel .library-row.current { background: rgba(245, 158, 11, 0.28); }
  .panel .entry { display: block; flex: 1; min-width: 0; padding: 4px 6px; color: inherit; text-decoration: none; }
  .panel button.remove-confirm { background: #b91c1c; }
  .panel button.remove-confirm:hover { background: #dc2626; }
  .panel .entry .title { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .panel .entry .details { display: block; font-size: 12px; color: #bbb; }
  .panel .export { margin-top: 6px; }
  [hidden] { display: none; }
`;

/** How long the download's temporary address lives, so the browser has started the download. */
const DOWNLOAD_URL_MS = 1000;
const PANEL_WIDTH = 300;
const PANEL_GAP = 8;
/** Width the open panel takes beside the Video in full-screen: the panel and the gap on each side of it. */
export const FULLSCREEN_PANEL_ROOM = PANEL_WIDTH + 2 * PANEL_GAP;
/** How far the pointer must move on the panel's header before it counts as a drag, in pixels. */
const DRAG_THRESHOLD = 3;
/** Room needed under the Video to put the panel there. */
const MIN_ROOM_BELOW = 160;
/** Space the badge takes at the top of the window, kept clear when the panel has to sit over the Video. */
const BADGE_HEIGHT = 44;

/** Saves a file the controller made, as a download. Throws if the browser won't take it. */
export function downloadFile({ filename, json }: LibraryExport) {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_MS);
}

/** Where the overlay sits relative to a site's own controls, which differ from site to site. */
export interface OverlayLayout {
  /** Names the site, so the panel's position is remembered per site. */
  site: string;
  /** Where the badge sits along the top of the Video. */
  badge: 'left' | 'center';
  /** Width to leave clear at the Video's right edge when the panel sits beside it, for the site's own buttons there. */
  rightClearance: number;
  /** How far above the Video's bottom edge the full Practice Bar sits, to clear the site's own controls. */
  barOffset: number;
  /** Width to leave clear at the Video's right edge for the Practice Bar, for the site's own button there. */
  barInsetRight: number;
}

/** YouTube's own controls fill the bottom of its player (about 48px, more in full-screen). */
export const YOUTUBE_LAYOUT: OverlayLayout = { site: 'youtube', badge: 'left', rightClearance: 0, barOffset: 64, barInsetRight: 0 };
/** Instagram puts its Reels title at the top left of the Video, and its like and comment buttons just right of it. */
/** Instagram's mute button sits in the Reel's bottom right corner. */
export const INSTAGRAM_LAYOUT: OverlayLayout = { site: 'instagram', badge: 'center', rightClearance: 72, barOffset: 0, barInsetRight: 72 };

/**
 * Keeps clicks on a clickable part of the overlay from reaching the site (which would, say, pause the
 * Video), and from taking keyboard focus, so the tool's keys keep working straight afterwards.
 */
function isolateFromSite(element: HTMLElement) {
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart', 'touchend']) {
    element.addEventListener(type, (event) => {
      event.stopPropagation();
      if (type === 'mousedown' || type === 'pointerdown') event.preventDefault();
    });
  }
}

export interface Overlay {
  /** Draws the view state over `anchor` (the Video), or over the whole window if there is none. */
  render(view: ViewState, anchor: Element | null): void;
}

/** The on-page UI: draws the view state in a shadow DOM so the site's styles can't interfere. */
export function createOverlay(
  onCommand: (command: PanelCommand) => void,
  /** Called with the moment picked by clicking or dragging on the Practice Bar. */
  onScrub: (moment: number) => void,
  /** Called when the badge's `?` button is clicked. */
  onToggleLegend: () => void,
  onExport: () => void,
  /** Called when a Library entry is clicked to open it in this tab, which reloads the page. */
  onOpenEntry: () => void,
  layout: OverlayLayout,
  /** Where the musician's chosen panel position is kept. */
  positions: PanelPositionStore,
): Overlay {
  const host = document.createElement(OVERLAY_TAG);
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>${STYLE}</style>
    <div class="layer">
      <div class="badge" hidden><b>Tiny Steps</b><span class="moment"></span><span class="speed"></span><span class="loop"></span><span class="gap"></span><button class="legend-button" type="button" tabindex="-1" title="Show the keys (?)">?</button></div>
      <div class="legend" hidden></div>
      <div class="popup" hidden></div>
    </div>
    <div class="panel" hidden><div class="header" title="Drag to move the panel; double-click to put it back"><span>Tiny Steps</span><span class="grip">⋮⋮</span></div><div class="body"></div></div>`;
  // The bar goes in just before the panel, so the panel stays above it.
  const practiceBar = createPracticeBar(shadow, onScrub, shadow.querySelector('.panel'));

  const layer = shadow.querySelector<HTMLElement>('.layer')!;
  layer.classList.toggle('badge-center', layout.badge === 'center');
  const badge = shadow.querySelector<HTMLElement>('.badge')!;
  const moment = shadow.querySelector<HTMLElement>('.moment')!;
  const speed = shadow.querySelector<HTMLElement>('.speed')!;
  const loop = shadow.querySelector<HTMLElement>('.loop')!;
  const gap = shadow.querySelector<HTMLElement>('.gap')!;
  const legendButton = shadow.querySelector<HTMLElement>('.legend-button')!;
  const legend = shadow.querySelector<HTMLElement>('.legend')!;
  const popup = shadow.querySelector<HTMLElement>('.popup')!;
  const panel = shadow.querySelector<HTMLElement>('.panel')!;
  const panelHeader = shadow.querySelector<HTMLElement>('.panel .header')!;
  const panelBody = shadow.querySelector<HTMLElement>('.panel .body')!;

  // The `?` button is the badge's only clickable part, and its clicks never reach the site (Instagram would pause the Reel).
  isolateFromSite(legendButton);
  legendButton.addEventListener('click', onToggleLegend);

  // Keys typed into the panel (renaming) belong to the panel: keep them from the site's own shortcuts.
  for (const type of ['keydown', 'keyup', 'keypress']) panel.addEventListener(type, (event) => event.stopPropagation());
  /** The Video whose "×" in the Library has been clicked once and now asks "Remove?"; null if none. */
  let confirmingRemoval: string | null = null;
  // Removing a Video can't be undone, so it takes a second click. Any other click in the panel withdraws the question.
  panel.addEventListener(
    'click',
    (event) => {
      if (confirmingRemoval === null || (event.target as Element).closest('button.remove-confirm')) return;
      confirmingRemoval = null;
      drawnPanel = '';
    },
    true,
  );
  // Clicking a button shouldn't take keyboard focus, so the tool's keys keep working afterwards.
  panel.addEventListener('mousedown', (event) => {
    if ((event.target as Element).closest('button')) event.preventDefault();
  });

  /** What the Legend currently shows, so it is only rebuilt when something changed. */
  let drawnLegend = '';
  /** The Video's size the Legend was last fitted to. */
  let fittedTo = '';

  /**
   * Fits the Legend inside the Video, clear of the badge: one or two columns, whichever lets it
   * stay biggest, shrunk if it still doesn't fit (a small player). Measured only when something changed.
   */
  function fitLegend(rect: DOMRect | undefined) {
    const room = { width: (rect?.width ?? window.innerWidth) * 0.94, height: (rect?.height ?? window.innerHeight) - 2 * (BADGE_HEIGHT + PANEL_GAP) };
    const key = `${drawnLegend}|${room.width}x${room.height}`;
    if (key === fittedTo) return;
    fittedTo = key;
    let best = { columns: 1, scale: 0 };
    for (const columns of [1, 2]) {
      legend.style.columnCount = String(columns);
      const scale = Math.min(1, room.width / legend.offsetWidth, Math.max(1, room.height) / legend.offsetHeight);
      if (scale > best.scale + 0.01) best = { columns, scale };
    }
    legend.style.columnCount = String(best.columns);
    legend.style.transform = `translate(-50%, -50%) scale(${Math.max(0.4, best.scale)})`;
  }
  function renderLegend(groups: LegendGroup[]) {
    const signature = JSON.stringify(groups);
    if (signature === drawnLegend) return;
    drawnLegend = signature;
    legend.replaceChildren(
      ...groups.map(({ title, rows }) => {
        const group = document.createElement('div');
        group.className = 'group';
        const heading = document.createElement('h3');
        heading.textContent = title;
        group.append(
          heading,
          ...rows.map(({ keys, action }) => {
            const row = document.createElement('div');
            row.className = 'row';
            const key = document.createElement('kbd');
            key.textContent = keys;
            const label = document.createElement('span');
            label.textContent = action;
            row.append(key, label);
            return row;
          }),
        );
        return group;
      }),
    );
  }

  /** What the panel currently shows, so it is only rebuilt when something changed (not every tick). */
  let drawnPanel = '';
  function renderPanel(view: PanelView, library: LibraryView | null) {
    const signature = JSON.stringify([view, library]);
    // Rebuilding would throw away a name being typed; it catches up once the field loses focus.
    if (signature === drawnPanel || shadow.activeElement?.tagName === 'INPUT') return;
    drawnPanel = signature;
    panelBody.replaceChildren(
      heading('Markers'),
      ...(view.markers.length ? view.markers.map(markerRow) : [empty('No Markers yet: press M')]),
      heading('Loops'),
      ...(view.loops.length ? view.loops.map(loopRow) : [empty('No Loops yet: press [ then ]')]),
      heading('Library'),
      ...libraryRows(library),
      // Always there, as it reads the Store afresh: it also retries a Library that couldn't be read.
      button('Export', 'export', 'Save every Video, Markers and Loops included, as a JSON file', onExport),
    );
  }

  function heading(text: string): HTMLElement {
    const element = document.createElement('h3');
    element.textContent = text;
    return element;
  }

  function empty(text: string): HTMLElement {
    const element = document.createElement('div');
    element.className = 'empty';
    element.textContent = text;
    return element;
  }

  function button(label: string, className: string, title: string, onClick: () => void): HTMLButtonElement {
    const element = document.createElement('button');
    element.className = className;
    element.textContent = label;
    element.title = title;
    element.addEventListener('click', () => {
      // Clicks don't move focus, so end any rename in progress (saving it) and let the list redraw.
      (shadow.activeElement as HTMLElement | null)?.blur();
      onClick();
    });
    return element;
  }

  /** A name that is renamed by typing in it: Enter keeps the new name, Escape goes back to the old one. */
  function nameField(item: 'marker' | 'loop', id: string, name: string): HTMLInputElement {
    const input = document.createElement('input');
    input.value = name;
    input.title = 'Click to rename';
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') input.blur();
      if (event.key === 'Escape') {
        input.value = name;
        input.blur();
      }
    });
    input.addEventListener('change', () => onCommand({ type: 'rename', item, id, name: input.value }));
    // Whatever was typed is now saved or dropped, so show the controller's version again.
    input.addEventListener('blur', () => (drawnPanel = ''));
    return input;
  }

  function markerRow(marker: PanelView['markers'][number]): HTMLElement {
    const row = document.createElement('div');
    row.className = 'row';
    const number = document.createElement('span');
    number.className = 'number';
    number.textContent = marker.number === null ? '' : String(marker.number);
    row.append(
      number,
      nameField('marker', marker.id, marker.name),
      button(marker.moment, 'jump', 'Jump here', () => onCommand({ type: 'jump', id: marker.id })),
      button('×', 'delete', 'Delete', () => onCommand({ type: 'delete', item: 'marker', id: marker.id })),
    );
    return row;
  }

  function loopRow(loop: PanelView['loops'][number]): HTMLElement {
    const row = document.createElement('div');
    row.className = loop.active ? 'row active' : 'row';
    row.append(
      nameField('loop', loop.id, loop.name),
      button(`${loop.start}–${loop.end}`, 'activate', 'Make this the Active Loop', () => onCommand({ type: 'activate', id: loop.id })),
      button('×', 'delete', 'Delete', () => onCommand({ type: 'delete', item: 'loop', id: loop.id })),
    );
    return row;
  }

  function libraryRows(library: LibraryView | null): HTMLElement[] {
    if (!library || library.state === 'loading') return [empty('Loading…')];
    if (library.state === 'failed') return [empty('Could not read the Library')];
    if (library.entries.length === 0) return [empty('Videos you add a Marker or Loop to appear here')];
    return library.entries.map(libraryRow);
  }

  function libraryRow(entry: LibraryEntry): HTMLElement {
    const link = document.createElement('a');
    link.className = 'entry';
    link.href = entry.address;
    link.title = 'Open this Video';
    link.addEventListener('click', (event) => {
      // Only a plain click loads the Video in this tab; the rest open another tab or window.
      if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) onOpenEntry();
    });
    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = entry.title;
    const details = document.createElement('span');
    details.className = 'details';
    details.textContent = `${entry.platform} · ${pluralize(entry.markers, 'Marker')}, ${pluralize(entry.loops, 'Loop')} · ${entry.lastOpened}`;
    link.append(title, details);

    // A button can't go inside the link (it would open the Video), so the two sit side by side in a row.
    const row = document.createElement('div');
    row.className = entry.current ? 'library-row current' : 'library-row';
    row.append(link, removeButton(entry));
    return row;
  }

  /** "×" asks first, then "Remove?" does it: the Video's Markers and Loops are lost with it. */
  function removeButton({ videoId }: LibraryEntry): HTMLButtonElement {
    const confirming = confirmingRemoval === videoId;
    return button(
      confirming ? 'Remove?' : '×',
      confirming ? 'delete remove-confirm' : 'delete',
      confirming ? 'Click again to remove this Video, with all its Markers and Loops' : 'Remove this Video from the Library',
      () => {
        confirmingRemoval = confirming ? null : videoId;
        drawnPanel = '';
        if (confirming) onCommand({ type: 'removeVideo', videoId });
      },
    );
  }

  /** Where the musician dragged the panel to; null until they do (and after a reset). */
  let savedPosition: Point | null = null;
  /** Set once the musician has dragged or reset the panel, so a late answer from storage can't undo it. */
  let positionTouched = false;
  void positions.load().then((position) => {
    if (!positionTouched) savedPosition = position;
  });
  /** The Video's rectangle at the last render, for placing the panel while dragging between renders. */
  let lastAnchor: DOMRect | undefined;
  /** True while the tool has the Video full-screen (not the site's own full-screen), as of the last render. */
  let toolFullscreen = false;

  /** Where the musician put the panel, kept inside the window; null if automatic placement applies. */
  function manualPosition(): Point | null {
    // Nothing to measure (this runs every tick) unless the musician has chosen a position.
    if (!savedPosition) return null;
    // Measured with the tallest the panel can be on screen, so a long list doesn't push it off the bottom.
    panel.style.maxHeight = `${Math.max(120, window.innerHeight - 2 * PANEL_MARGIN)}px`;
    return panelPosition({
      saved: savedPosition,
      fullscreen: document.fullscreenElement !== null,
      panel: { width: PANEL_WIDTH, height: panel.offsetHeight },
      window: { width: window.innerWidth, height: window.innerHeight },
    });
  }

  /** Where the musician's position says, else beside the Video if there is room, else below it, so it doesn't cover it; failing both, over its right edge. */
  function placePanel(anchor: DOMRect | undefined) {
    lastAnchor = anchor;
    // Not draggable in full-screen, so don't look it.
    panelHeader.classList.toggle('fixed', document.fullscreenElement !== null);
    const manual = manualPosition();
    if (manual) {
      panel.style.left = `${manual.left}px`;
      panel.style.top = `${manual.top}px`;
      return;
    }
    if (toolFullscreen) {
      // The Video was made narrower to leave this strip, so the panel never covers it; the site's own buttons are hidden.
      panel.style.left = `${window.innerWidth - PANEL_WIDTH - PANEL_GAP}px`;
      panel.style.top = `${PANEL_GAP}px`;
      panel.style.maxHeight = `${Math.max(120, window.innerHeight - 2 * PANEL_GAP)}px`;
      return;
    }
    const roomRight = anchor ? window.innerWidth - anchor.right : 0;
    const roomBelow = anchor ? window.innerHeight - anchor.bottom : 0;
    let left: number;
    let top: number;
    if (anchor && roomRight >= layout.rightClearance + PANEL_WIDTH + 2 * PANEL_GAP) {
      left = anchor.right + layout.rightClearance + PANEL_GAP;
      top = Math.max(PANEL_GAP, anchor.top);
    } else if (anchor && roomBelow >= MIN_ROOM_BELOW) {
      left = Math.max(PANEL_GAP, anchor.right - PANEL_WIDTH);
      top = anchor.bottom + PANEL_GAP;
    } else {
      left = window.innerWidth - PANEL_WIDTH - PANEL_GAP;
      top = PANEL_GAP + BADGE_HEIGHT;
    }
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
    // Never run off the bottom of the window; the list scrolls instead.
    panel.style.maxHeight = `${Math.max(120, window.innerHeight - top - PANEL_GAP)}px`;
  }

  // The header strip moves the panel. Its clicks never reach the site, and it doesn't take focus, so the tool's keys keep working.
  let drag: { pointerId: number; startX: number; startY: number; origin: Point; moved: boolean } | null = null;
  function endDrag() {
    if (!drag) return;
    const { moved } = drag;
    drag = null;
    panelHeader.classList.remove('dragging');
    if (moved && savedPosition) void positions.save(savedPosition);
  }
  isolateFromSite(panelHeader);
  panelHeader.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || document.fullscreenElement) return;
    const rect = panel.getBoundingClientRect();
    drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, origin: { left: rect.left, top: rect.top }, moved: false };
    panelHeader.setPointerCapture(event.pointerId);
  });
  panelHeader.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    // A few pixels of jitter in a click or double-click isn't a drag.
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    drag.moved = true;
    positionTouched = true;
    panelHeader.classList.add('dragging');
    savedPosition = { left: drag.origin.left + dx, top: drag.origin.top + dy };
    savedPosition = manualPosition() ?? savedPosition;
    // Kept inside the window as it goes: carry on from where the panel actually is, so dragging against an edge
    // doesn't build up a hidden offset to drag back through.
    drag.origin = savedPosition;
    drag.startX = event.clientX;
    drag.startY = event.clientY;
    placePanel(lastAnchor);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) panelHeader.addEventListener(type, endDrag);
  panelHeader.addEventListener('dblclick', () => {
    if (document.fullscreenElement) return;
    positionTouched = true;
    savedPosition = null;
    void positions.clear();
    placePanel(lastAnchor);
  });

  // Fullscreen shows only the fullscreen element's subtree, so move the overlay inside it.
  function attach() {
    const parent = document.fullscreenElement ?? document.documentElement;
    if (host.parentNode !== parent) parent.append(host);
  }
  document.addEventListener('fullscreenchange', () => {
    endDrag();
    attach();
  });
  attach();

  // Where the mouse is, to tell whether it is over the Video (the page's own events aren't ours to stop).
  let pointer: { x: number; y: number } | null = null;
  document.addEventListener('pointermove', (event) => (pointer = { x: event.clientX, y: event.clientY }), true);
  document.documentElement.addEventListener('mouseleave', () => (pointer = null));

  return {
    render(view, anchor) {
      attach();
      toolFullscreen = view.fullscreen && document.fullscreenElement !== null;
      const rect = anchor?.getBoundingClientRect();
      layer.style.left = `${rect?.left ?? 0}px`;
      layer.style.top = `${rect?.top ?? 0}px`;
      layer.style.width = `${rect?.width ?? window.innerWidth}px`;
      layer.style.height = `${rect?.height ?? window.innerHeight}px`;

      const overVideo =
        !!rect && pointer !== null && pointer.x >= rect.left && pointer.x <= rect.right && pointer.y >= rect.top && pointer.y <= rect.bottom;
      // The site's own controls are hidden in full-screen, so the bar sits at the bottom edge with nothing to clear.
      const barPlacement = toolFullscreen ? { offset: 0, insetRight: 0 } : { offset: layout.barOffset, insetRight: layout.barInsetRight };
      practiceBar.render(view.bar, rect, barPlacement, overVideo);

      badge.hidden = !view.badge;
      moment.textContent = view.badge?.moment ?? 'no Video';
      speed.textContent = view.badge?.speed ?? '';
      loop.textContent = view.badge?.loop ?? '';
      gap.textContent = view.badge?.gap ?? '';
      legendButton.classList.toggle('on', view.legend !== null);
      legend.hidden = !view.legend;
      if (view.legend) {
        renderLegend(view.legend);
        fitLegend(rect);
      } else {
        drawnLegend = '';
        fittedTo = '';
      }
      popup.hidden = view.popup === null;
      popup.textContent = view.popup ?? '';

      panel.hidden = !view.panel;
      if (view.panel) {
        renderPanel(view.panel, view.library);
        placePanel(rect);
      } else {
        drawnPanel = '';
        confirmingRemoval = null;
      }
    },
  };
}
