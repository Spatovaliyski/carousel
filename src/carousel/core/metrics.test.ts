import { CarouselMetrics, percentile } from './metrics';

describe('CarouselMetrics', () => {
  const prefetcher = () => ({ claim: jest.fn(() => 'hit' as const) });

  it('forwards newly visible tiles to the prefetcher and returns its verdict', () => {
    const target = prefetcher();
    expect(new CarouselMetrics(target).claim('https://img/1')).toBe('hit');
    expect(target.claim).toHaveBeenCalledWith('https://img/1');
  });

  it('reports the p95 blank exposure while scrolling and the sample count', () => {
    const metrics = new CarouselMetrics(prefetcher());
    expect(metrics.blankP95()).toBeNull();
    for (let i = 1; i <= 20; i++) metrics.recordBlank(i * 10, i % 2 ? 'hit' : 'miss');
    expect(metrics.blankP95()).toBe(190);
    expect(metrics.blankSamples()).toBe(20);
  });

  it('keeps only the most recent 500 samples', () => {
    const metrics = new CarouselMetrics(prefetcher());
    for (let i = 0; i < 100; i++) metrics.recordBlank(1000, 'miss');
    for (let i = 0; i < 500; i++) metrics.recordBlank(0, 'hit');
    expect(metrics.blankSamples()).toBe(500);
    expect(metrics.blankP95()).toBe(0);
  });

  it('keeps the first screen apart: it cannot be prefetched', () => {
    const metrics = new CarouselMetrics(prefetcher());
    expect(metrics.firstScreenMs()).toBeNull();
    metrics.recordBlank(120, 'cold');
    metrics.recordBlank(310, 'cold');
    metrics.recordBlank(5, 'hit');
    expect(metrics.firstScreenMs()).toBe(310);
    expect(metrics.blankSamples()).toBe(1);
    expect(metrics.blankP95()).toBe(5);
  });

  it('uses an injected clock, or performance.now by default', () => {
    expect(new CarouselMetrics(prefetcher(), () => 42).now()).toBe(42);
    expect(typeof new CarouselMetrics(prefetcher()).now()).toBe('number');
  });
});

describe('percentile', () => {
  it('returns null when there is nothing to measure', () => {
    expect(percentile([], 0.9)).toBeNull();
  });

  it('uses the nearest-rank method', () => {
    const values = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    expect(percentile(values, 0.9)).toBe(90);
    expect(percentile(values, 0.95)).toBe(100);
    expect(percentile(values, 0.5)).toBe(50);
  });

  it('does not depend on input order and does not mutate it', () => {
    const values = [3, 1, 2];
    expect(percentile(values, 1)).toBe(3);
    expect(values).toEqual([3, 1, 2]);
  });

  it('returns the minimum for p = 0', () => {
    expect(percentile([5, 1, 9], 0)).toBe(1);
  });
});
