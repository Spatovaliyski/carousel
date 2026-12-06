import type { ClaimOutcome } from './ImagePrefetcher';

export interface TileReporter {
  now(): number;
  claim(src: string): ClaimOutcome;
  recordBlank(ms: number, outcome: ClaimOutcome): void;
}

export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil(p * sorted.length));
  return sorted[rank - 1]!;
}

const MAX_SAMPLES = 500;

export class CarouselMetrics implements TileReporter {
  private readonly blanks: number[] = [];
  private firstScreen: number | null = null;

  constructor(
    private readonly prefetcher: { claim(src: string): ClaimOutcome },
    readonly now: () => number = () => performance.now(),
  ) {}

  claim(src: string): ClaimOutcome {
    return this.prefetcher.claim(src);
  }

  recordBlank(ms: number, outcome: ClaimOutcome): void {
    if (outcome === 'cold') {
      this.firstScreen = Math.max(this.firstScreen ?? 0, ms);
      return;
    }
    this.blanks.push(ms);
    if (this.blanks.length > MAX_SAMPLES) this.blanks.shift();
  }

  firstScreenMs(): number | null {
    return this.firstScreen;
  }

  blankP95(): number | null {
    return percentile(this.blanks, 0.95);
  }

  blankSamples(): number {
    return this.blanks.length;
  }
}
