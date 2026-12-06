import { indexAt, type Layout } from './layout';
import { getVisibleTiles, split } from './loop';

function* walk(layout: Layout, from: number, dir: 1 | -1) {
  const { loop, u } = split(layout.loopLength, from);
  let index = indexAt(layout, u);
  let base = loop * layout.loopLength;
  for (;;) {
    const start = base + layout.starts[index]!;
    const end = start + layout.sizes[index]!;
    yield { index, distance: dir === 1 ? Math.max(0, start - from) : Math.max(0, from - end) };
    index += dir;
    if (index === layout.count) {
      index = 0;
      base += layout.loopLength;
    } else if (index < 0) {
      index = layout.count - 1;
      base -= layout.loopLength;
    }
  }
}

export interface PrefetchOptions {
  readonly aheadPx: number;
  readonly behindPx: number;
  readonly minAhead: number;
  readonly maxItems: number;
}

export function planPrefetch(
  layout: Layout,
  position: number,
  viewport: number,
  direction: 1 | -1,
  options: PrefetchOptions,
): number[] {
  if (layout.count === 0) return [];
  const seen = new Set(getVisibleTiles(layout, position, viewport).map((t) => t.index));
  const plan: number[] = [];

  const take = (from: number, dir: 1 | -1, px: number, min: number) => {
    let added = 0;
    let steps = 0;
    for (const { index, distance } of walk(layout, from, dir)) {
      // The step count stops the walk on lists too short to ever fill the plan.
      if (plan.length >= options.maxItems || steps++ > layout.count) return;
      if (distance >= px && added >= min) return;
      if (seen.has(index)) continue;
      seen.add(index);
      plan.push(index);
      added += 1;
    }
  };

  const leading = direction === 1 ? position + viewport : position;
  const trailing = direction === 1 ? position : position + viewport;
  take(leading, direction, options.aheadPx, options.minAhead);
  take(trailing, direction === 1 ? -1 : 1, options.behindPx, 0);
  return plan;
}

export function lookaheadPx(speedPxPerS: number, p90LoadS: number, viewport: number): number {
  const wanted = Math.abs(speedPxPerS) * p90LoadS * 1.5;
  return Math.min(Math.max(wanted, viewport), viewport * 4);
}
