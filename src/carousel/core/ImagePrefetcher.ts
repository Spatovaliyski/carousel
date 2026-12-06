import { percentile } from './metrics';

export type ClaimOutcome = 'hit' | 'miss' | 'cold';

export interface PrefetcherSnapshot {
  readonly hits: number;
  readonly misses: number;
  readonly cold: number;
  readonly failures: number;
  readonly evictedUnused: number;
  readonly warmed: number;
  readonly queued: number;
  readonly inFlight: number;
  readonly ready: number;
  readonly readyCap: number;
  readonly p90Ms: number | null;
}

export interface ImagePrefetcherOptions {
  readonly concurrency: number;
  readonly maxReady: number;
  readonly now?: () => number;
}

const DEFAULT_P90_S = 0.4;
const MIN_SAMPLES = 5;
const MAX_SAMPLES = 100;

export class ImagePrefetcher {
  private queue: string[] = [];
  private readonly inflight = new Map<string, HTMLImageElement>();
  private readonly ready = new Map<string, { img: HTMLImageElement; used: boolean }>();
  private readonly durations: number[] = [];
  private paused = false;
  private planned = false;
  private hits = 0;
  private misses = 0;
  private cold = 0;
  private failures = 0;
  private evictedUnused = 0;
  private warmed = 0;
  private readonly now: () => number;

  constructor(private readonly options: ImagePrefetcherOptions) {
    this.now = options.now ?? (() => performance.now());
  }

  setPlan(urls: readonly string[]): void {
    this.planned = true;
    this.queue = urls.filter((url) => !this.ready.has(url) && !this.inflight.has(url));
    this.pump();
  }

  isReady(url: string): boolean {
    return this.ready.has(url);
  }

  claim(url: string): ClaimOutcome {
    const entry = this.ready.get(url);
    if (!entry) {
      if (!this.planned) {
        this.cold += 1;
        return 'cold';
      }
      this.misses += 1;
      return 'miss';
    }
    this.ready.delete(url);
    this.ready.set(url, { img: entry.img, used: true });
    this.hits += 1;
    return 'hit';
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.pump();
  }

  p90Seconds(): number {
    return this.durations.length < MIN_SAMPLES ? DEFAULT_P90_S : percentile(this.durations, 0.9)! / 1000;
  }

  snapshot(): PrefetcherSnapshot {
    return {
      hits: this.hits,
      misses: this.misses,
      cold: this.cold,
      failures: this.failures,
      evictedUnused: this.evictedUnused,
      warmed: this.warmed,
      queued: this.queue.length,
      inFlight: this.inflight.size,
      ready: this.ready.size,
      readyCap: this.options.maxReady,
      p90Ms: percentile(this.durations, 0.9),
    };
  }

  private pump(): void {
    while (!this.paused && this.inflight.size < this.options.concurrency && this.queue.length > 0) {
      const url = this.queue.shift()!;
      const started = this.now();
      const img = new Image();
      img.decoding = 'async';
      img.fetchPriority = 'low';
      img.src = url;
      this.inflight.set(url, img);
      img
        .decode()
        .then(() => {
          this.remember(url, img, this.now() - started);
        })
        .catch(() => {
          this.failures += 1;
        })
        .finally(() => {
          this.inflight.delete(url);
          this.pump();
        });
    }
  }

  private remember(url: string, img: HTMLImageElement, duration: number): void {
    this.warmed += 1;
    this.durations.push(duration);
    if (this.durations.length > MAX_SAMPLES) this.durations.shift();
    this.ready.set(url, { img, used: false });
    for (const [oldest, entry] of this.ready) {
      if (this.ready.size <= this.options.maxReady) break;
      if (!entry.used) this.evictedUnused += 1;
      this.ready.delete(oldest);
    }
  }
}
