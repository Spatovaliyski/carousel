import { indexAt, type Layout } from './layout';

export interface Tile {
  readonly index: number;
  readonly loop: number;
  readonly offset: number;
  readonly size: number;
}

export function split(loopLength: number, x: number): { loop: number; u: number } {
  let loop = Math.floor(x / loopLength);
  let u = x - loop * loopLength;
  // Float rounding at a seam can leave u slightly negative. It can also round up to exactly
  // loopLength, which indexAt correctly maps to the last item.
  if (u < 0) {
    loop -= 1;
    u += loopLength;
  }
  return { loop, u };
}

export function getVisibleTiles(layout: Layout, position: number, viewport: number, overscan = 0): Tile[] {
  const { count, loopLength, starts, sizes } = layout;
  if (count === 0 || loopLength <= 0) return [];

  const from = position - overscan;
  const to = position + viewport + overscan;
  const start = split(loopLength, from);
  let loop = start.loop;
  let index = indexAt(layout, start.u);

  const tiles: Tile[] = [];
  let offset = loop * loopLength + starts[index]!;
  while (offset < to) {
    tiles.push({ index, loop, offset, size: sizes[index]! });
    index += 1;
    if (index === count) {
      index = 0;
      loop += 1;
    }
    offset = loop * loopLength + starts[index]!;
  }
  return tiles;
}

export function sameTiles(a: readonly Tile[], b: readonly Tile[]): boolean {
  return a.length === b.length && a[0]?.index === b[0]?.index && a[0]?.loop === b[0]?.loop;
}

export interface Anchor {
  readonly index: number;
  readonly loop: number;
  readonly fraction: number;
}

export function captureAnchor(layout: Layout, position: number): Anchor {
  const { loop, u } = split(layout.loopLength, position);
  const index = indexAt(layout, u);
  const fraction = (u - layout.starts[index]!) / (layout.sizes[index]! + layout.gap);
  // Rounding must not push the anchor into the next slot.
  return { index, loop, fraction: Math.min(fraction, 1 - Number.EPSILON) };
}

export function restoreAnchor(layout: Layout, { index, loop, fraction }: Anchor): number {
  const i = Math.min(index, layout.count - 1);
  return loop * layout.loopLength + layout.starts[i]! + fraction * (layout.sizes[i]! + layout.gap);
}
