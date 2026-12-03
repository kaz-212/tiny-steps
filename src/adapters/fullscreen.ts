import { isFromOverlay, isTypingTarget } from './event-source';

const FULLSCREEN_ATTRIBUTE = 'data-tiny-steps-fs';
const PANEL_ATTRIBUTE = 'data-tiny-steps-fs-panel';
/** Keys that scroll a page (Space is the tool's own play/pause while it is on). */
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']);

/**
 * The page's own styles, while the tool has the Video full-screen. They are scoped to an attribute
 * the tool puts on the full-screen element, so the site's own full-screen is never touched, and
 * everything is undone by removing the attribute. `visibility: hidden` (not `display: none`) also
 * stops the hidden elements catching clicks, without upsetting the site's own layout code.
 */
const pageStyle = (panelRoom: number) => `
  [${FULLSCREEN_ATTRIBUTE}] { background: #000 !important; }
  [${FULLSCREEN_ATTRIBUTE}] > :not(video):not(tiny-steps-overlay),
  [${FULLSCREEN_ATTRIBUTE}] > :not(video):not(tiny-steps-overlay) * { visibility: hidden !important; }
  [${FULLSCREEN_ATTRIBUTE}] > video { position: absolute !important; left: 0 !important; top: 0 !important;
    width: 100% !important; height: 100% !important; max-width: none !important; max-height: none !important;
    margin: 0 !important; padding: 0 !important; transform: none !important; object-fit: contain !important;
    background: #000 !important; visibility: visible !important; }
  [${FULLSCREEN_ATTRIBUTE}][${PANEL_ATTRIBUTE}] > video { width: calc(100% - ${panelRoom}px) !important; }
`;

export interface FullscreenState {
  /** Whether the controller wants the Video full-screen. */
  want: boolean;
  /** The Video on the page; its parent element is what goes full-screen. */
  video: HTMLVideoElement | null;
  /** Whether the panel is open, so the Video leaves room for it. */
  panelOpen: boolean;
}

export interface Fullscreen {
  /**
   * Brings the page in line with what the controller wants. Cheap to call often: it acts only when
   * that changes. Call it while handling the key press, as browsers only allow full-screen during a user action.
   */
  sync(state: FullscreenState): void;
}

/**
 * Puts the Video's parent element in browser full-screen, hides everything in it but the Video and
 * the tool's own UI, and keeps the page from scrolling meanwhile (so Instagram can't move to the next
 * Reel). `panelRoom` is the width the open panel needs beside the Video. `onEnded` is called when
 * the browser leaves full-screen, or won't enter it, without the controller having asked.
 */
export function createFullscreen(panelRoom: number, onEnded: () => void): Fullscreen {
  /** The element the tool holds full-screen (or is waiting on the browser to put there), while it is wanted. */
  let target: HTMLElement | null = null;
  /** An element full-screen was requested for and then dropped before the browser answered; leave it as soon as it does. */
  let abandoned: HTMLElement | null = null;
  let style: HTMLStyleElement | null = null;

  /** Puts the page back as it was and lets go of the element, which stays full-screen if the browser still has it so. */
  function drop(): HTMLElement | null {
    const dropped = target;
    if (!dropped) return null;
    target = null;
    dropped.removeAttribute(FULLSCREEN_ATTRIBUTE);
    dropped.removeAttribute(PANEL_ATTRIBUTE);
    style?.remove();
    style = null;
    if (document.fullscreenElement === dropped) void document.exitFullscreen().catch(() => {});
    // Not full-screen yet: the browser is still answering our request, so leave as soon as it does.
    else abandoned = dropped;
    return dropped;
  }

  /** Browser full-screen isn't what the controller thinks it is (or the Video's element went): tell it. */
  function ended() {
    if (drop()) onEnded();
  }

  function enter(video: HTMLVideoElement | null) {
    const parent = video?.parentElement;
    if (!parent) return onEnded();
    target = parent;
    abandoned = null;
    style = document.createElement('style');
    style.textContent = pageStyle(panelRoom);
    document.documentElement.append(style);
    parent.setAttribute(FULLSCREEN_ATTRIBUTE, '');
    try {
      parent.requestFullscreen().catch(() => {
        if (target === parent) ended();
      });
    } catch {
      ended();
    }
  }

  document.addEventListener('fullscreenchange', () => {
    const current = document.fullscreenElement;
    // Gone, or something else on top (the site's own full-screen replacing ours): either way ours is over.
    if (target && current !== target) ended();
    else if (abandoned && current === abandoned) {
      abandoned = null;
      void document.exitFullscreen().catch(() => {});
    }
  });

  // Nothing scrolls the page while full-screen: Instagram moves to the next Reel on a wheel turn or an arrow key.
  // Window listeners are passive by default, so `passive: false` is what lets preventDefault work.
  window.addEventListener(
    'wheel',
    (event) => {
      if (!target) return;
      event.stopImmediatePropagation();
      // The panel's own list still scrolls.
      if (!isFromOverlay(event)) event.preventDefault();
    },
    { capture: true, passive: false },
  );
  window.addEventListener(
    'keydown',
    (event) => {
      if (!target || !SCROLL_KEYS.has(event.key) || isTypingTarget(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true },
  );

  return {
    sync({ want, video, panelOpen }) {
      if (want && !target) enter(video);
      else if (!want) drop();
      if (!target) return;
      // Instagram may swap the Video's element: full-screen on the old one's parent no longer shows it.
      if (video && !target.contains(video)) return ended();
      if (target.hasAttribute(PANEL_ATTRIBUTE) !== panelOpen) target.toggleAttribute(PANEL_ATTRIBUTE, panelOpen);
    },
  };
}
