import fc from 'fast-check';
import { createLayout } from './layout';
import { captureAnchor, getVisibleTiles, restoreAnchor, sameTiles, split } from './loop';

const sizesArb = fc.array(fc.double({ min: 1, max: 2000, noNaN: true }), { minLength: 1, maxLength: 200 });
const positionArb = fc.double({ min: -1e7, max: 1e7, noNaN: true });
const viewportArb = fc.double({ min: 1, max: 3000, noNaN: true });

describe('split', () => {
  it('splits a position into loop number and offset inside the loop', () => {
    expect(split(100, 250)).toEqual({ loop: 2, u: 50 });
    expect(split(100, -30)).toEqual({ loop: -1, u: 70 });
  });

  it('steps back one loop when rounding leaves the offset just below zero', () => {
    // -5e-324 / 2 underflows to -0, so floor() picks loop 0 and u comes out negative.
    expect(split(2, -5e-324)).toEqual({ loop: -1, u: 2 });
  });
});

describe('getVisibleTiles', () => {
  it('returns nothing for an empty layout', () => {
    expect(getVisibleTiles(createLayout([]), 0, 1000)).toEqual([]);
  });

  it('returns nothing when every size and gap is zero', () => {
    expect(getVisibleTiles(createLayout([0, 0]), 0, 1000)).toEqual([]);
  });

  it('wraps around the seam into the next loop', () => {
    const layout = createLayout([100, 100, 100]);
    const tiles = getVisibleTiles(layout, 250, 100);
    expect(tiles.map((t) => [t.index, t.loop, t.offset])).toEqual([
      [2, 0, 200],
      [0, 1, 300],
    ]);
    expect(tiles[0]!.size).toBe(100);
  });

  it('extends the window by the overscan on both sides', () => {
    const layout = createLayout([100, 100, 100]);
    expect(getVisibleTiles(layout, 0, 100, 100).map((t) => t.offset)).toEqual([-100, 0, 100]);
  });

  it('repeats items when the list is shorter than the viewport', () => {
    const layout = createLayout([100, 100]);
    const tiles = getVisibleTiles(layout, 0, 450);
    expect(tiles.map((t) => `${t.index}:${t.loop}`)).toEqual(['0:0', '1:0', '0:1', '1:1', '0:2']);
  });

  it('covers the viewport in order with no gaps or overlaps (property)', () => {
    fc.assert(
      fc.property(sizesArb, positionArb, viewportArb, (sizes, position, viewport) => {
        const layout = createLayout(sizes);
        const tiles = getVisibleTiles(layout, position, viewport);
        const last = tiles.at(-1)!;
        expect(tiles[0]!.offset).toBeLessThanOrEqual(position);
        expect(last.offset + last.size).toBeGreaterThanOrEqual(position + viewport);
        for (let i = 1; i < tiles.length; i++) {
          const prev = tiles[i - 1]!;
          expect(tiles[i]!.offset).toBeCloseTo(prev.offset + prev.size, 6);
        }
      }),
    );
  });

  it('gives every tile a unique index:loop key (property)', () => {
    fc.assert(
      fc.property(sizesArb, positionArb, viewportArb, (sizes, position, viewport) => {
        const tiles = getVisibleTiles(createLayout(sizes, 8), position, viewport, 400);
        expect(new Set(tiles.map((t) => `${t.index}:${t.loop}`)).size).toBe(tiles.length);
      }),
    );
  });
});

describe('sameTiles', () => {
  const layout = createLayout([100, 100, 100]);

  it('is true for the same window', () => {
    expect(sameTiles(getVisibleTiles(layout, 10, 150), getVisibleTiles(layout, 20, 150))).toBe(true);
  });

  it('is false when a tile enters or leaves', () => {
    expect(sameTiles(getVisibleTiles(layout, 10, 150), getVisibleTiles(layout, 60, 150))).toBe(false);
    expect(sameTiles(getVisibleTiles(layout, 0, 100), getVisibleTiles(layout, 100, 100))).toBe(false);
  });

  it('compares loops, not just indices', () => {
    expect(sameTiles(getVisibleTiles(layout, 0, 50), getVisibleTiles(layout, 300, 50))).toBe(false);
  });

  it('treats two empty windows as equal', () => {
    expect(sameTiles([], [])).toBe(true);
  });
});

describe('captureAnchor', () => {
  it('records the item, loop and how far into its slot the position is', () => {
    const layout = createLayout([100, 100], 0);
    expect(captureAnchor(layout, 450)).toEqual({ index: 0, loop: 2, fraction: 0.5 });
  });

  it('keeps the fraction strictly inside the slot', () => {
    const layout = createLayout([1, 1], 8);
    expect(captureAnchor(layout, -5e-323).fraction).toBeLessThan(1);
  });
});

describe('restoreAnchor', () => {
  it('round-trips when the layout is unchanged (property)', () => {
    fc.assert(
      fc.property(sizesArb, positionArb, (sizes, position) => {
        const layout = createLayout(sizes, 8);
        expect(restoreAnchor(layout, captureAnchor(layout, position))).toBeCloseTo(position, 3);
      }),
    );
  });

  it('keeps the same item at the viewport start after a resize (property)', () => {
    fc.assert(
      fc.property(sizesArb, positionArb, fc.double({ min: 0.25, max: 4, noNaN: true }), (sizes, position, scale) => {
        const anchor = captureAnchor(createLayout(sizes, 8), position);
        // A position on a slot boundary belongs to both neighbours: skip sub-nanopixel ties.
        fc.pre(anchor.fraction > 1e-9 && anchor.fraction < 1 - 1e-9);
        const after = createLayout(
          sizes.map((s) => s * scale),
          8,
        );
        expect(getVisibleTiles(after, restoreAnchor(after, anchor), 1)[0]!.index).toBe(anchor.index);
      }),
    );
  });

  it('clamps to the last item when the list shrank', () => {
    const layout = createLayout([100, 100], 0);
    expect(restoreAnchor(layout, { index: 5, loop: 0, fraction: 0 })).toBe(100);
  });
});
