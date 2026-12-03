import type { ViewState } from '../controller/practice-controller';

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
  .popup { position: absolute; left: 50%; bottom: 18%; transform: translateX(-50%);
           padding: 8px 14px; border-radius: 8px; background: rgba(0, 0, 0, 0.8);
           font-size: 15px; white-space: nowrap; }
  [hidden] { display: none; }
`;

export interface Overlay {
  /** Draws the view state over `anchor` (the Video), or over the whole window if there is none. */
  render(view: ViewState, anchor: Element | null): void;
}

/** The on-page UI: draws the view state in a shadow DOM so the site's styles can't interfere. */
export function createOverlay(): Overlay {
  const host = document.createElement('tiny-steps-overlay');
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>${STYLE}</style>
    <div class="layer">
      <div class="badge" hidden><b>Tiny Steps</b><span class="moment"></span><span class="speed"></span><span class="loop"></span><span class="gap"></span></div>
      <div class="popup" hidden></div>
    </div>`;

  const layer = shadow.querySelector<HTMLElement>('.layer')!;
  const badge = shadow.querySelector<HTMLElement>('.badge')!;
  const moment = shadow.querySelector<HTMLElement>('.moment')!;
  const speed = shadow.querySelector<HTMLElement>('.speed')!;
  const loop = shadow.querySelector<HTMLElement>('.loop')!;
  const gap = shadow.querySelector<HTMLElement>('.gap')!;
  const popup = shadow.querySelector<HTMLElement>('.popup')!;

  // Fullscreen shows only the fullscreen element's subtree, so move the overlay inside it.
  function attach() {
    const parent = document.fullscreenElement ?? document.documentElement;
    if (host.parentNode !== parent) parent.append(host);
  }
  document.addEventListener('fullscreenchange', attach);
  attach();

  return {
    render(view, anchor) {
      attach();
      const rect = anchor?.getBoundingClientRect();
      layer.style.left = `${rect?.left ?? 0}px`;
      layer.style.top = `${rect?.top ?? 0}px`;
      layer.style.width = `${rect?.width ?? window.innerWidth}px`;
      layer.style.height = `${rect?.height ?? window.innerHeight}px`;

      badge.hidden = !view.badge;
      moment.textContent = view.badge?.moment ?? 'no Video';
      speed.textContent = view.badge?.speed ?? '';
      loop.textContent = view.badge?.loop ?? '';
      gap.textContent = view.badge?.gap ?? '';
      popup.hidden = view.popup === null;
      popup.textContent = view.popup ?? '';
    },
  };
}
