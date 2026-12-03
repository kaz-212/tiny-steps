import { describe, expect, it } from 'vitest';
import { momentAtPosition } from './bar-position';

// A 600px bar over a 60s Video: 10px per second.
const bar = { width: 600, length: 60, markers: [{ moment: 20 }, { moment: 30 }] };

describe('momentAtPosition', () => {
  it('turns a position along the bar into a moment', () => {
    expect(momentAtPosition({ ...bar, snap: true, x: 0 })).toBe(0);
    expect(momentAtPosition({ ...bar, snap: true, x: 123 })).toBeCloseTo(12.3);
    expect(momentAtPosition({ ...bar, snap: true, x: 600 })).toBe(60);
  });

  it('stays within the Video when the position is outside the bar', () => {
    expect(momentAtPosition({ ...bar, snap: true, x: -40 })).toBe(0);
    expect(momentAtPosition({ ...bar, snap: true, x: 900 })).toBe(60);
  });

  it('lands exactly on a Marker when the position is within a few pixels of its tick', () => {
    expect(momentAtPosition({ ...bar, snap: true, x: 196 })).toBe(20);
    expect(momentAtPosition({ ...bar, snap: true, x: 204 })).toBe(20);
  });

  it('does not snap beyond a few pixels', () => {
    expect(momentAtPosition({ ...bar, snap: true, x: 190 })).toBe(19);
  });

  it('snaps to the nearer Marker when two ticks are close', () => {
    const close = { ...bar, snap: true, markers: [{ moment: 20 }, { moment: 20.6 }] };

    expect(momentAtPosition({ ...close, x: 202 })).toBe(20);
    expect(momentAtPosition({ ...close, x: 204 })).toBe(20.6);
  });

  it('can skip snapping, as while dragging', () => {
    expect(momentAtPosition({ ...bar, x: 204, snap: false })).toBeCloseTo(20.4);
  });

  it('is moment 0 while the Video\'s length or the bar\'s width is unknown', () => {
    expect(momentAtPosition({ ...bar, snap: true, length: 0, x: 100 })).toBe(0);
    expect(momentAtPosition({ ...bar, snap: true, width: 0, x: 100 })).toBe(0);
  });
});
