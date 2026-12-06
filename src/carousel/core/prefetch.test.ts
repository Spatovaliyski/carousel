import fc from 'fast-check';
import { createLayout } from './layout';
import { getVisibleTiles } from './loop';
import { lookaheadPx, planPrefetch } from './prefetch';

const sizesArb = fc.array(fc.double({ min: 20, max: 2000, noNaN: true }), { minLength: 1, maxLength: 300 });
const positionArb = fc.double({ min: -1e7, max: 1e7, noNaN: true });
const directionArb = fc.constantFrom<1 | -1>(1, -1);
const optionsArb = fc.record({
  aheadPx: fc.double({ min: 0, max: 8000, noNaN: true }),
  behindPx: fc.double({ min: 0, max: 4000, noNaN: true }),
  minAhead: fc.integer({ min: 0, max: 20 }),
  maxItems: fc.integer({ min: 0, max: 60 }),
});
const uniform = (n: number) =>
  createLayout(
    Array.from({ length: n }, () => 300),
    8,
  );

describe('planPrefetch', () => {
  it('returns nothing for an empty layout', () => {
    expect(
      planPrefetch(createLayout([]), 0, 1000, 1, { aheadPx: 1000, behindPx: 0, minAhead: 5, maxItems: 10 }),
    ).toEqual([]);
  });

  it('never repeats an item, never includes a visible one, respects the cap (property)', () => {
    fc.assert(
      fc.property(sizesArb, positionArb, directionArb, optionsArb, (sizes, position, direction, options) => {
        const layout = createLayout(sizes, 8);
        const visible = new Set(getVisibleTiles(layout, position, 1200).map((t) => t.index));
        const plan = planPrefetch(layout, position, 1200, direction, options);
        expect(new Set(plan).size).toBe(plan.length);
        expect(plan.some((i) => visible.has(i))).toBe(false);
        expect(plan.length).toBeLessThanOrEqual(options.maxItems);
      }),
    );
  });

  it('starts with the next items in the direction of travel, across the seam (property)', () => {
    fc.assert(
      fc.property(sizesArb, positionArb, directionArb, (sizes, position, direction) => {
        const layout = createLayout(sizes, 8);
        const tiles = getVisibleTiles(layout, position, 1200);
        const edge = direction === 1 ? tiles.at(-1)! : tiles[0]!;
        const visible = new Set(tiles.map((t) => t.index));
        const expected: number[] = [];
        for (let k = 1; k <= layout.count && expected.length < 5; k++) {
          const i = (((edge.index + direction * k) % layout.count) + layout.count) % layout.count;
          if (!visible.has(i) && !expected.includes(i)) expected.push(i);
        }
        const plan = planPrefetch(layout, position, 1200, direction, {
          aheadPx: 0,
          behindPx: 0,
          minAhead: 5,
          maxItems: 5,
        });
        expect(plan).toEqual(expected);
      }),
    );
  });

  it('keeps the "X items ahead" floor even with zero pixel lookahead', () => {
    expect(
      planPrefetch(uniform(1000), 0, 1200, 1, { aheadPx: 0, behindPx: 0, minAhead: 10, maxItems: 50 }),
    ).toHaveLength(10);
  });

  it('covers the pixel lookahead when it reaches further than the floor', () => {
    const plan = planPrefetch(uniform(1000), 0, 1200, 1, { aheadPx: 3000, behindPx: 0, minAhead: 1, maxItems: 50 });
    expect(plan[0]).toBe(4);
    expect(plan.length).toBeGreaterThanOrEqual(9);
  });

  it('prefetches the end of the list when moving backwards from the start', () => {
    const plan = planPrefetch(uniform(1000), 0, 1200, -1, { aheadPx: 1500, behindPx: 0, minAhead: 0, maxItems: 50 });
    expect(plan.slice(0, 3)).toEqual([999, 998, 997]);
  });

  it('warms items behind the viewport after the ones ahead', () => {
    const plan = planPrefetch(uniform(1000), 3080, 1200, 1, { aheadPx: 0, behindPx: 300, minAhead: 1, maxItems: 50 });
    expect(plan).toEqual([14, 9]);
  });

  it('never asks a short list for more items than it has', () => {
    const plan = planPrefetch(createLayout([300, 400, 500], 8), 0, 200, 1, {
      aheadPx: 1e6,
      behindPx: 1e6,
      minAhead: 50,
      maxItems: 50,
    });
    expect(plan.sort()).toEqual([1, 2]);
  });
});

describe('lookaheadPx', () => {
  it('is one viewport at rest', () => {
    expect(lookaheadPx(0, 0.4, 1000)).toBe(1000);
  });

  it('is speed × slow load time × 1.5 in between', () => {
    expect(lookaheadPx(3000, 0.4, 1000)).toBeCloseTo(1800);
  });

  it('never exceeds four viewports', () => {
    expect(lookaheadPx(50_000, 2, 1000)).toBe(4000);
  });

  it('ignores the sign of the speed', () => {
    expect(lookaheadPx(-3000, 0.4, 1000)).toBeCloseTo(1800);
  });
});
