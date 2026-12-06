import { ImagePrefetcher } from './ImagePrefetcher';
import { flushPromises, installImage } from '../../test/domMocks';

describe('ImagePrefetcher', () => {
  let images: ReturnType<typeof installImage>;
  let now: number;
  const create = (concurrency = 3, maxReady = 10) => new ImagePrefetcher({ concurrency, maxReady, now: () => now });

  beforeEach(() => {
    images = installImage();
    now = 0;
  });

  afterEach(() => {
    images.restore();
  });

  it('decodes at low priority and never exceeds the concurrency limit', async () => {
    const prefetcher = create(3);
    prefetcher.setPlan(['a', 'b', 'c', 'd', 'e']);
    expect(images.pending.map((p) => p.src)).toEqual(['a', 'b', 'c']);
    expect(images.pending[0]!.fetchPriority).toBe('low');
    images.pending[0]!.resolve();
    await flushPromises();
    expect(images.pending.map((p) => p.src)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('drops queued work that a new plan no longer wants', async () => {
    const prefetcher = create(1);
    prefetcher.setPlan(['a', 'b', 'c']);
    prefetcher.setPlan(['z']);
    images.pending[0]!.resolve();
    await flushPromises();
    expect(images.pending.map((p) => p.src)).toEqual(['a', 'z']);
  });

  it('never requests a URL that is in flight or already decoded', async () => {
    const prefetcher = create(4);
    prefetcher.setPlan(['a']);
    prefetcher.setPlan(['a']);
    images.pending[0]!.resolve();
    await flushPromises();
    prefetcher.setPlan(['a']);
    expect(images.pending).toHaveLength(1);
    expect(prefetcher.isReady('a')).toBe(true);
  });

  it('counts hits, misses, failures and unused evictions', async () => {
    const prefetcher = create(4, 2);
    prefetcher.setPlan(['a', 'b', 'c', 'd']);
    images.pending[0]!.resolve();
    images.pending[1]!.resolve();
    await flushPromises();
    expect(prefetcher.claim('a')).toBe('hit');
    images.pending[2]!.resolve();
    await flushPromises();
    images.pending[3]!.reject();
    await flushPromises();
    expect(prefetcher.claim('b')).toBe('miss');
    expect(prefetcher.snapshot()).toMatchObject({
      hits: 1,
      misses: 1,
      cold: 0,
      failures: 1,
      evictedUnused: 1,
      warmed: 3,
    });
  });

  it('counts tiles that mount before any plan as a cold start, not a miss', () => {
    const prefetcher = create();
    expect(prefetcher.claim('first-screen')).toBe('cold');
    expect(prefetcher.snapshot()).toMatchObject({ cold: 1, misses: 0 });
  });

  it('does not count an evicted image that was shown as wasted', async () => {
    const prefetcher = create(4, 1);
    prefetcher.setPlan(['a', 'b']);
    images.pending[0]!.resolve();
    await flushPromises();
    prefetcher.claim('a');
    images.pending[1]!.resolve();
    await flushPromises();
    expect(prefetcher.snapshot().evictedUnused).toBe(0);
  });

  it('starts nothing while paused and resumes where it left off', () => {
    const prefetcher = create(2);
    prefetcher.setPaused(true);
    prefetcher.setPlan(['a', 'b']);
    expect(images.pending).toHaveLength(0);
    prefetcher.setPaused(false);
    expect(images.pending).toHaveLength(2);
  });

  it('reports queue and cache sizes', () => {
    const prefetcher = create(1, 7);
    prefetcher.setPlan(['a', 'b', 'c']);
    expect(prefetcher.snapshot()).toMatchObject({ inFlight: 1, queued: 2, ready: 0, readyCap: 7 });
  });

  it('measures the p90 load time once there are enough samples', async () => {
    const prefetcher = create(10, 50);
    expect(prefetcher.p90Seconds()).toBe(0.4);
    prefetcher.setPlan(['a', 'b', 'c', 'd', 'e']);
    for (const [i, image] of images.pending.entries()) {
      now = (i + 1) * 100;
      image.resolve();
      await flushPromises();
    }
    expect(prefetcher.p90Seconds()).toBe(0.5);
    expect(prefetcher.snapshot().p90Ms).toBe(500);
  });

  it('keeps only the most recent load times', async () => {
    const prefetcher = create(150, 200);
    prefetcher.setPlan(Array.from({ length: 120 }, (_, i) => `u${i}`));
    now = 1000;
    for (const image of images.pending.slice(0, 20)) image.resolve();
    await flushPromises();
    now = 10;
    for (const image of images.pending.slice(20)) image.resolve();
    await flushPromises();
    expect(prefetcher.p90Seconds()).toBe(0.01);
  });

  it('uses performance.now by default', () => {
    const prefetcher = new ImagePrefetcher({ concurrency: 1, maxReady: 1 });
    expect(prefetcher.p90Seconds()).toBe(0.4);
  });
});
