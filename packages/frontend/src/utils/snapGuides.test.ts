import { describe, test, expect } from 'vitest';
import { computeWindowSnap } from './snapGuides';

describe('computeWindowSnap', () => {
  const viewport = { width: 1280, height: 780 };

  test('snaps to sibling window edge and 8px collage gutter', () => {
    const sibling = { id: 'w1', x: 100, y: 80, width: 300, height: 240 };

    // Near sibling's right edge + 8px gutter (408) and top edge (80)
    const res = computeWindowSnap(
      { x: 412, y: 83, width: 260, height: 200 },
      [sibling],
      viewport,
      6
    );
    expect(res.x).toBe(408);
    expect(res.y).toBe(80);
    expect(res.guides).toHaveLength(2);
  });

  test('snaps to viewport centerline when close', () => {
    const res = computeWindowSnap(
      { x: 492, y: 243, width: 300, height: 300 },
      [],
      viewport,
      6
    );
    expect(res.x).toBe(490);
    expect(res.y).toBe(240);
    expect(res.guides).toEqual([
      { axis: 'x', pos: 640 },
      { axis: 'y', pos: 390 },
    ]);
  });

  test('leaves coordinates unchanged when outside snap threshold', () => {
    const res = computeWindowSnap(
      { x: 215, y: 173, width: 300, height: 220 },
      [],
      viewport,
      6
    );
    expect(res.x).toBe(215);
    expect(res.y).toBe(173);
    expect(res.guides).toHaveLength(0);
  });
});
