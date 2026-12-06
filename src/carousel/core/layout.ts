export interface Layout {
  readonly count: number;
  readonly gap: number;
  readonly starts: Float64Array;
  readonly sizes: Float64Array;
  readonly loopLength: number;
}

export function createLayout(mainSizes: ArrayLike<number>, gap = 0): Layout {
  const count = mainSizes.length;
  const sizes = Float64Array.from(mainSizes);
  const starts = new Float64Array(count);
  let offset = 0;
  for (let i = 0; i < count; i++) {
    starts[i] = offset;
    offset += sizes[i]! + gap;
  }
  return { count, gap, starts, sizes, loopLength: offset };
}

export function indexAt({ starts, count }: Layout, u: number): number {
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1;
    if (starts[mid]! <= u) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function clampRatio(ratio: number, min = 0.25, max = 6): number {
  if (!Number.isFinite(ratio) || ratio <= 0) return 1;
  return Math.min(Math.max(ratio, min), max);
}
