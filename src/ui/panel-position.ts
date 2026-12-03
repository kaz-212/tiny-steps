/** Distance kept between the panel and the window's edges. */
export const PANEL_MARGIN = 8;

export interface Point {
  left: number;
  top: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Where the musician's chosen panel position is kept, per site. It isn't part of any Video's record. */
export interface PanelPositionStore {
  /** The saved position, or null if there is none (or it can't be read). */
  load(): Promise<Point | null>;
  save(position: Point): Promise<void>;
  clear(): Promise<void>;
}

export interface PanelPositionInput {
  /** Where the musician dragged the panel to, or null if they haven't (or have reset it). */
  saved: Point | null;
  fullscreen: boolean;
  panel: Size;
  window: Size;
}

/**
 * Where the panel goes by hand: the saved position kept fully inside the window, or null when
 * automatic placement applies (nothing saved, or full-screen). The saved position isn't changed here,
 * so the panel returns to it when the window grows back.
 */
export function panelPosition({ saved, fullscreen, panel, window }: PanelPositionInput): Point | null {
  if (!saved || fullscreen) return null;
  return {
    left: clamp(saved.left, window.width - panel.width),
    top: clamp(saved.top, window.height - panel.height),
  };
}

/** `value` kept between the margin and `room` less the margin; the margin wins when there is no room. */
function clamp(value: number, room: number): number {
  return Math.max(PANEL_MARGIN, Math.min(value, room - PANEL_MARGIN));
}
