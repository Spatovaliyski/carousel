export const WIDTH_STEPS = [160, 240, 320, 480, 640, 960, 1280, 1920, 2560] as const;

const LARGEST = WIDTH_STEPS.at(-1)!;
const MAX_DPR = 2;

// Chosen here rather than through srcset, so the prefetcher and the <img> request the same file.
export function pickWidth(cssWidth: number, dpr: number): number {
  const needed = cssWidth * Math.min(dpr, MAX_DPR);
  return WIDTH_STEPS.find((w) => w >= needed) ?? LARGEST;
}
