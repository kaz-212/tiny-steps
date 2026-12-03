import { formatMoment } from '../controller/format';
import type { BarView } from '../controller/practice-controller';
import { momentAtPosition } from './bar-position';

// This shares a shadow root with the badge and panel, whose class names (`.loop`, `.number`...) are
// their own: name things here so they can't collide.
const STYLE = `
  .bar { position: fixed; z-index: 2147483647; box-sizing: border-box; pointer-events: none;
         font: 11px/1 system-ui, sans-serif; color: #fff; touch-action: none; user-select: none; }
  .bar.full { pointer-events: auto; cursor: pointer; }
  .track { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: rgba(255, 255, 255, 0.35); }
  .bar.full .track { bottom: 6px; height: 6px; border-radius: 3px; background: rgba(255, 255, 255, 0.3); }
  .loops { position: absolute; inset: 0; }
  .ticks { position: absolute; inset: 0; }
  .played { position: absolute; left: 0; top: 0; bottom: 0; background: rgba(255, 255, 255, 0.85); }
  .range { position: absolute; top: 0; bottom: 0; background: rgba(245, 158, 11, 0.4); box-sizing: border-box; }
  .bar.full .range { top: -3px; bottom: -3px; border-radius: 2px; }
  .range.active { background: rgba(245, 158, 11, 0.45); border: 2px solid #f59e0b; }
  .bar.mini .range:not(.active) { display: none; }
  .bar.mini .range.active { border: 0; background: #f59e0b; }
  .tick { position: absolute; bottom: 0; width: 2px; height: 8px; margin-left: -1px; background: #fff;
          box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.6); }
  .bar.full .tick { bottom: 3px; height: 14px; }
  .tick .number { display: none; position: absolute; left: 50%; bottom: 100%; transform: translateX(-50%);
                  padding-bottom: 1px; font-variant-numeric: tabular-nums; text-shadow: 0 0 3px #000, 0 0 3px #000; }
  .bar.full .tick .number { display: block; }
  .playhead { position: absolute; bottom: 0; width: 2px; height: 9px; margin-left: -1px; background: #ef4444; }
  .bar.full .playhead { bottom: 3px; height: 18px; width: 3px; margin-left: -1.5px; border-radius: 2px; box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.5); }
  .hover { display: none; position: absolute; bottom: 32px; transform: translateX(-50%); padding: 2px 6px;
           border-radius: 4px; background: rgba(0, 0, 0, 0.8); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bar.full.hovering .hover { display: block; }
  [hidden] { display: none; }
`;

/** Height of the full bar's clickable area, and of the minimal strip, in pixels. */
const FULL_HEIGHT = 36;
const MINI_HEIGHT = 3;

export interface PracticeBar {
  /**
   * Draws the bar along the bottom of `video` (null: hidden). `offset` lifts the full bar that far
   * above the Video's bottom edge, to clear a site's own controls, and stops `insetRight` short of
   * its right edge, to clear a site's own button there. The bar is full while the mouse is
   * `overVideo` (or while dragging), and a minimal strip otherwise.
   */
  render(view: BarView | null, video: DOMRect | undefined, placement: { offset: number; insetRight: number }, overVideo: boolean): void;
}

/** The tool's own bar along the bottom of a Video: a minimal strip, grown into the full bar under the mouse. */
export function createPracticeBar(shadow: ShadowRoot, onScrub: (moment: number) => void, before: Element | null): PracticeBar {
  const style = document.createElement('style');
  style.textContent = STYLE;
  const bar = document.createElement('div');
  bar.className = 'bar mini';
  bar.hidden = true;
  bar.innerHTML = `
    <div class="track"><div class="played"></div><div class="loops"></div></div>
    <div class="ticks"></div>
    <div class="playhead"></div>
    <div class="hover"></div>`;
  // Just before `before` (the panel), so whatever sits over the Video's corner stays above the bar.
  shadow.insertBefore(style, before);
  shadow.insertBefore(bar, before);

  const played = bar.querySelector<HTMLElement>('.played')!;
  const loopsLayer = bar.querySelector<HTMLElement>('.loops')!;
  const ticksLayer = bar.querySelector<HTMLElement>('.ticks')!;
  const playhead = bar.querySelector<HTMLElement>('.playhead')!;
  const hover = bar.querySelector<HTMLElement>('.hover')!;

  let shown: BarView | null = null;
  let dragging = false;
  /** Where along the bar the mouse is while it is over the bar, in pixels from its left edge. */
  let hoverX: number | null = null;

  // Nothing the bar receives reaches the site: Instagram would pause or mute on a click.
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart', 'touchend']) {
    bar.addEventListener(type, (event) => {
      event.stopPropagation();
      if (type === 'pointerdown' || type === 'mousedown') event.preventDefault();
    });
  }

  function momentAt(clientX: number, snap: boolean): number {
    const rect = bar.getBoundingClientRect();
    return momentAtPosition({ x: clientX - rect.left, width: rect.width, length: shown?.length ?? 0, markers: shown?.markers ?? [], snap });
  }

  bar.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !shown || shown.length <= 0) return;
    dragging = true;
    bar.setPointerCapture(event.pointerId);
    // Only a click snaps to a Marker; sweeping along the bar goes where the mouse goes.
    onScrub(momentAt(event.clientX, true));
  });
  bar.addEventListener('pointermove', (event) => {
    hoverX = event.clientX - bar.getBoundingClientRect().left;
    if (dragging) onScrub(momentAt(event.clientX, false));
  });
  bar.addEventListener('pointerleave', () => {
    if (!dragging) hoverX = null;
  });
  const endDrag = () => {
    dragging = false;
  };
  bar.addEventListener('pointerup', endDrag);
  bar.addEventListener('pointercancel', endDrag);
  bar.addEventListener('lostpointercapture', endDrag);

  const percent = (moment: number, length: number) => `${Math.min(100, Math.max(0, (moment / length) * 100))}%`;

  /** What the Markers and Loops currently drawn are made from, so they are only rebuilt when something changed. */
  let drawn = '';
  function drawItems(view: BarView) {
    const signature = JSON.stringify([view.length, view.markers, view.loops]);
    if (signature === drawn) return;
    drawn = signature;
    loopsLayer.replaceChildren(
      ...view.loops.map((loop) => {
        const element = document.createElement('div');
        element.className = loop.active ? 'range active' : 'range';
        // A Loop saved against a longer Video is cut off at this Video's end.
        const start = Math.min(loop.start, view.length);
        element.style.left = percent(start, view.length);
        element.style.width = `${((Math.min(loop.end, view.length) - start) / view.length) * 100}%`;
        return element;
      }),
    );
    ticksLayer.replaceChildren(
      ...view.markers.map((marker) => {
        const element = document.createElement('div');
        element.className = 'tick';
        element.style.left = percent(marker.moment, view.length);
        if (marker.number !== null) {
          const number = document.createElement('span');
          number.className = 'number';
          number.textContent = String(marker.number);
          element.append(number);
        }
        return element;
      }),
    );
  }

  return {
    render(view, video, { offset, insetRight }, overVideo) {
      shown = view;
      // Nothing to draw without a Video, or until its length is known.
      const hidden = !view || !video || view.length <= 0;
      bar.hidden = hidden;
      if (hidden) {
        dragging = false;
        hoverX = null;
        return;
      }
      const full = overVideo || dragging;
      bar.classList.toggle('full', full);
      bar.classList.toggle('mini', !full);
      const height = full ? FULL_HEIGHT : MINI_HEIGHT;
      // The strip is always at the bottom edge; only the full bar is lifted clear of the site's controls.
      const lift = full ? Math.min(offset, Math.max(0, video.height - FULL_HEIGHT)) : 0;
      bar.style.left = `${video.left}px`;
      bar.style.width = `${Math.max(0, video.width - insetRight)}px`;
      bar.style.height = `${height}px`;
      bar.style.top = `${video.bottom - lift - height}px`;

      drawItems(view);
      const position = percent(view.moment, view.length);
      played.style.width = position;
      playhead.style.left = position;

      const showHover = full && hoverX !== null;
      bar.classList.toggle('hovering', showHover);
      if (showHover) {
        const moment = momentAt(video.left + hoverX!, !dragging);
        hover.textContent = formatMoment(moment);
        hover.style.left = percent(moment, view.length);
      }
    },
  };
}
