import { describe, expect, it } from 'vitest';
import { PANEL_MARGIN, panelPosition } from './panel-position';

const panel = { width: 300, height: 400 };
const window1000x800 = { width: 1000, height: 800 };
const base = { saved: { left: 100, top: 50 }, fullscreen: false, panel, window: window1000x800 };

describe('panelPosition', () => {
  it('is the saved position when it fits in the window', () => {
    expect(panelPosition(base)).toEqual({ left: 100, top: 50 });
  });

  it('is automatic placement (null) when nothing is saved', () => {
    expect(panelPosition({ ...base, saved: null })).toBeNull();
  });

  it('ignores the saved position in full-screen', () => {
    expect(panelPosition({ ...base, fullscreen: true })).toBeNull();
  });

  it('pulls a position past the right or bottom edge back inside', () => {
    const moved = panelPosition({ ...base, saved: { left: 900, top: 700 } });

    expect(moved).toEqual({ left: 1000 - 300 - PANEL_MARGIN, top: 800 - 400 - PANEL_MARGIN });
  });

  it('pulls a position past the left or top edge back inside', () => {
    expect(panelPosition({ ...base, saved: { left: -50, top: -20 } })).toEqual({ left: PANEL_MARGIN, top: PANEL_MARGIN });
  });

  it('follows a shrinking window, and gives the saved position back when it grows again', () => {
    const saved = { left: 600, top: 300 };

    expect(panelPosition({ ...base, saved, window: { width: 800, height: 600 } })).toEqual({ left: 800 - 300 - PANEL_MARGIN, top: 600 - 400 - PANEL_MARGIN });
    expect(panelPosition({ ...base, saved })).toEqual(saved);
  });

  it('pins the panel to the top left when the window is smaller than the panel', () => {
    expect(panelPosition({ ...base, saved: { left: 100, top: 100 }, window: { width: 200, height: 300 } })).toEqual({ left: PANEL_MARGIN, top: PANEL_MARGIN });
  });
});
