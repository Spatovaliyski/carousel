import fc from 'fast-check';
import { clampRatio, createLayout, indexAt } from './layout';

describe('createLayout', () => {
  it('places items back to back with a gap and reports one loop length', () => {
    const layout = createLayout([100, 50, 200], 10);
    expect(Array.from(layout.starts)).toEqual([0, 110, 170]);
    expect(Array.from(layout.sizes)).toEqual([100, 50, 200]);
    expect(layout.loopLength).toBe(380);
    expect(layout.count).toBe(3);
    expect(layout.gap).toBe(10);
  });

  it('defaults the gap to zero', () => {
    expect(createLayout([10, 20]).loopLength).toBe(30);
  });

  it('is empty for no items', () => {
    const layout = createLayout([]);
    expect(layout.count).toBe(0);
    expect(layout.loopLength).toBe(0);
  });
});

describe('indexAt', () => {
  const layout = createLayout([100, 50, 200], 10);

  it.each([
    [0, 0],
    [109.9, 0],
    [110, 1],
    [169, 1],
    [170, 2],
    [379, 2],
  ])('maps offset %p to item %p', (u, expected) => {
    expect(indexAt(layout, u)).toBe(expected);
  });

  it('agrees with a linear scan for any layout and offset', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0, max: 2000, noNaN: true }), { minLength: 1, maxLength: 200 }),
        fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }),
        (sizes, t) => {
          const l = createLayout(sizes, 4);
          const u = t * l.loopLength;
          let expected = 0;
          for (let i = 0; i < l.count; i++) if (l.starts[i]! <= u) expected = i;
          expect(indexAt(l, u)).toBe(expected);
        },
      ),
    );
  });
});

describe('clampRatio', () => {
  it.each([
    [1.5, 1.5],
    [0.25, 0.25],
    [6, 6],
  ])('keeps a sane ratio %p as is', (input, expected) => {
    expect(clampRatio(input)).toBe(expected);
  });

  it('clamps extreme panoramas and slivers', () => {
    expect(clampRatio(1000)).toBe(6);
    expect(clampRatio(0.001)).toBe(0.25);
  });

  it.each([0, -2, Number.NaN, Number.POSITIVE_INFINITY])('falls back to square for broken input %p', (input) => {
    expect(clampRatio(input)).toBe(1);
  });

  it('accepts custom bounds', () => {
    expect(clampRatio(10, 0.5, 3)).toBe(3);
  });
});
