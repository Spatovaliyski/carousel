import { createCarouselStore, type CarouselStore } from '../core/store';
import { act, render } from '@testing-library/react';
import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import type { ImagePrefetcher } from '../core/ImagePrefetcher';
import { flushPromises, installImage, installIntersectionObserver } from '../../test/domMocks';
import { usePrefetch } from './usePrefetch';

const BAND = 2_000_000;

function makeStore(count = 100) {
  const store = createCarouselStore({ band: BAND, overscan: 0, now: () => 0 });
  store.setItems(
    Array.from({ length: count }, () => 1),
    0,
  );
  store.resize({ width: 300, height: 100 });
  store.setScroll(store.initialScroll + 100);
  return store;
}

interface HarnessProps {
  store: CarouselStore;
  srcOf: ((index: number) => string) | undefined;
  minAhead?: number;
  onReady?: (value: { prefetcher: ImagePrefetcher; scroller: RefObject<HTMLDivElement | null> }) => void;
}

function Harness({ store, srcOf, minAhead = 2, onReady }: HarnessProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const { prefetcher } = usePrefetch({ store, snapshot, srcOf, minAhead, scrollerRef });
  useEffect(() => {
    onReady?.({ prefetcher, scroller: scrollerRef });
  }, [onReady, prefetcher]);
  return <div ref={scrollerRef} data-testid="scroller" />;
}

const src = (i: number) => `img-${i}`;
const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('usePrefetch', () => {
  let images: ReturnType<typeof installImage>;

  beforeEach(() => {
    images = installImage();
  });

  afterEach(() => {
    images.restore();
    setHidden(false);
    delete (navigator as { connection?: unknown }).connection;
  });

  it('does nothing without an image source', () => {
    render(<Harness store={makeStore()} srcOf={undefined} />);
    expect(images.pending).toHaveLength(0);
  });

  it('warms the next items ahead and half a viewport behind', () => {
    render(<Harness store={makeStore()} srcOf={src} />);
    expect(images.pending.map((p) => p.src)).toEqual(['img-3', 'img-4', 'img-5', 'img-99']);
  });

  it('follows the direction of travel', async () => {
    const store = makeStore();
    render(<Harness store={store} srcOf={src} />);
    images.pending.splice(0).forEach((p) => {
      p.resolve();
    });
    await act(flushPromises);
    images.pending.length = 0;
    act(() => {
      store.setScroll(BAND / 2 + 100 - 1000);
    });
    const requested = images.pending.map((p) => p.src);
    expect(requested[0]).toBe('img-89');
  });

  it('keeps only the X-item floor with Save-Data on', () => {
    (navigator as { connection?: unknown }).connection = { saveData: true };
    render(<Harness store={makeStore()} srcOf={src} minAhead={1} />);
    expect(images.pending.map((p) => p.src)).toEqual(['img-3']);
  });

  it('pauses while the tab is hidden', () => {
    let prefetcher!: ImagePrefetcher;
    render(<Harness store={makeStore()} srcOf={undefined} onReady={(v) => (prefetcher = v.prefetcher)} />);
    act(() => {
      setHidden(true);
    });
    prefetcher.setPlan(['x']);
    expect(images.pending).toHaveLength(0);
    act(() => {
      setHidden(false);
    });
    expect(images.pending.map((p) => p.src)).toEqual(['x']);
  });

  it('pauses while the carousel is off screen, where IntersectionObserver exists', () => {
    const io = installIntersectionObserver();
    let ready!: { prefetcher: ImagePrefetcher; scroller: RefObject<HTMLDivElement | null> };
    const { unmount } = render(<Harness store={makeStore()} srcOf={undefined} onReady={(v) => (ready = v)} />);
    act(() => {
      io.intersect(ready.scroller.current!, false);
    });
    ready.prefetcher.setPlan(['x']);
    expect(images.pending).toHaveLength(0);
    act(() => {
      io.intersect(ready.scroller.current!, true);
    });
    expect(images.pending).toHaveLength(1);
    unmount();
    expect(io.count).toBe(0);
    io.restore();
  });

  it('stops listening for visibility changes on unmount', () => {
    let prefetcher!: ImagePrefetcher;
    const { unmount } = render(
      <Harness store={makeStore()} srcOf={undefined} onReady={(v) => (prefetcher = v.prefetcher)} />,
    );
    unmount();
    setHidden(true);
    prefetcher.setPlan(['x']);
    expect(images.pending).toHaveLength(1);
  });
});
