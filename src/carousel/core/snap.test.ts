import fc from 'fast-check';
import { createLayout } from './layout';
import { centeredPosition, nearestSnap, stepSnap } from './snap';

const layout = createLayout([100, 200, 100], 10);
const VIEWPORT = 300;

describe('centeredPosition', () => {
  it('is the viewport start that puts the slide center in the viewport center', () => {
    expect(centeredPosition(layout, 1, 0, VIEWPORT)).toBe(210 - 150);
    expect(centeredPosition(layout, 0, 2, VIEWPORT)).toBe(860 + 50 - 150);
  });
});

describe('nearestSnap', () => {
  it('returns null for an empty layout', () => {
    expect(nearestSnap(createLayout([]), 0, VIEWPORT)).toBeNull();
  });

  it('picks the slide whose center is closest to the viewport center', () => {
    expect(nearestSnap(layout, 0, VIEWPORT)).toEqual({ index: 1, loop: 0, position: 60 });
  });

  it('picks the previous slide when the center sits early in a wide slot', () => {
    expect(nearestSnap(layout, 115 - 150, VIEWPORT)).toMatchObject({ index: 0, loop: 0 });
  });

  it('works across the seam, in earlier loops', () => {
    expect(nearestSnap(layout, -200, VIEWPORT)).toEqual({ index: 2, loop: -1, position: -60 - 150 });
  });

  it('works with a single slide', () => {
    const one = createLayout([100], 10);
    expect(nearestSnap(one, 300, VIEWPORT)).toEqual({ index: 0, loop: 4, position: 440 + 50 - 150 });
  });

  it('is stable: snapping a snapped position changes nothing (property)', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 1, max: 2000, noNaN: true }), { minLength: 1, maxLength: 50 }),
        fc.double({ min: -1e6, max: 1e6, noNaN: true }),
        fc.double({ min: 1, max: 3000, noNaN: true }),
        (sizes, position, viewport) => {
          const l = createLayout(sizes, 8);
          const snap = nearestSnap(l, position, viewport)!;
          expect(nearestSnap(l, snap.position, viewport)).toMatchObject({ index: snap.index, loop: snap.loop });
        },
      ),
    );
  });

  it('never picks a slide farther from the center than one of its neighbours (property)', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 1, max: 2000, noNaN: true }), { minLength: 1, maxLength: 50 }),
        fc.double({ min: -1e6, max: 1e6, noNaN: true }),
        (sizes, position) => {
          const l = createLayout(sizes, 8);
          const snap = nearestSnap(l, position, VIEWPORT)!;
          const distance = (p: number) => Math.abs(p - position);
          expect(distance(snap.position)).toBeLessThanOrEqual(distance(stepSnap(l, snap, 1, VIEWPORT).position) + 1e-6);
          expect(distance(snap.position)).toBeLessThanOrEqual(
            distance(stepSnap(l, snap, -1, VIEWPORT).position) + 1e-6,
          );
        },
      ),
    );
  });
});

describe('stepSnap', () => {
  it('moves to the next slide, into the next loop after the last one', () => {
    expect(stepSnap(layout, { index: 2, loop: 0 }, 1, VIEWPORT)).toEqual({
      index: 0,
      loop: 1,
      position: 430 + 50 - 150,
    });
  });

  it('moves to the previous slide, into the previous loop before the first one', () => {
    expect(stepSnap(layout, { index: 0, loop: 0 }, -1, VIEWPORT)).toEqual({
      index: 2,
      loop: -1,
      position: -430 + 370 - 150,
    });
  });

  it('moves within a loop', () => {
    expect(stepSnap(layout, { index: 0, loop: 3 }, 1, VIEWPORT)).toMatchObject({ index: 1, loop: 3 });
  });
});
