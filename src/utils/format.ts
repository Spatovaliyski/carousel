const counts = new Intl.NumberFormat('en-US');

export const formatIndex = (index: number): string => `#${String(index + 1).padStart(4, '0')}`;

export const formatCount = (n: number): string => counts.format(n);

export const formatPercent = (ratio: number | null): string => (ratio === null ? '-' : `${(ratio * 100).toFixed(1)}%`);

export const formatMs = (ms: number | null): string => (ms === null ? '-' : `${Math.round(ms)} ms`);

const COMMON: readonly [number, number][] = [
  [1, 1],
  [5, 4],
  [4, 3],
  [3, 2],
  [16, 10],
  [16, 9],
  [2, 1],
  [21, 9],
  [3, 1],
];
const TOLERANCE = 0.03;

export function ratioLabel(width: number, height: number): string {
  const portrait = height > width;
  const r = portrait ? height / width : width / height;
  const match = COMMON.find(([a, b]) => Math.abs(r - a / b) / (a / b) <= TOLERANCE);
  if (match) return portrait ? `${match[1]}:${match[0]}` : `${match[0]}:${match[1]}`;
  return portrait ? `1:${r.toFixed(2)}` : `${r.toFixed(2)}:1`;
}
