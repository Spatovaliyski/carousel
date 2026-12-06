import { indexAt, type Layout } from './layout';
import { split } from './loop';

export interface SnapPoint {
  readonly index: number;
  readonly loop: number;
  readonly position: number;
}

export function centeredPosition(layout: Layout, index: number, loop: number, viewport: number): number {
  return loop * layout.loopLength + layout.starts[index]! + layout.sizes[index]! / 2 - viewport / 2;
}

function neighbour(layout: Layout, index: number, loop: number, step: 1 | -1): { index: number; loop: number } {
  const next = index + step;
  if (next === layout.count) return { index: 0, loop: loop + 1 };
  if (next < 0) return { index: layout.count - 1, loop: loop - 1 };
  return { index: next, loop };
}

export function nearestSnap(layout: Layout, position: number, viewport: number): SnapPoint | null {
  if (layout.count === 0) return null;
  const center = position + viewport / 2;
  const { loop, u } = split(layout.loopLength, center);
  const index = indexAt(layout, u);
  // With the center in a gap or near the edge of a wide slide, a neighbour can be closer.
  const candidates = [neighbour(layout, index, loop, -1), { index, loop }, neighbour(layout, index, loop, 1)];
  let best: SnapPoint | null = null;
  for (const c of candidates) {
    const at = centeredPosition(layout, c.index, c.loop, viewport);
    if (best === null || Math.abs(at - position) < Math.abs(best.position - position)) {
      best = { index: c.index, loop: c.loop, position: at };
    }
  }
  return best;
}

export function stepSnap(
  layout: Layout,
  from: { readonly index: number; readonly loop: number },
  direction: 1 | -1,
  viewport: number,
): SnapPoint {
  const { index, loop } = neighbour(layout, from.index, from.loop, direction);
  return { index, loop, position: centeredPosition(layout, index, loop, viewport) };
}
