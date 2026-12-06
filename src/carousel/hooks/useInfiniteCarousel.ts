import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { createCarouselStore } from '../core/store';

export const BAND = 2_000_000;

export interface UseInfiniteCarouselOptions {
  readonly ratios: readonly number[];
  readonly gap: number;
  readonly overscan: number;
}

const sameNumbers = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((value, i) => value === b[i]);

export function useInfiniteCarousel({ ratios, gap, overscan }: UseInfiniteCarouselOptions) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [store] = useState(() => createCarouselStore({ band: BAND, overscan }));
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const applied = useRef<{ ratios: readonly number[]; gap: number } | null>(null);

  // No dependency list on purpose: ratios are compared by value, as callers may pass a new array each render.
  useLayoutEffect(() => {
    const previous = applied.current;
    if (previous?.gap === gap && sameNumbers(previous.ratios, ratios)) return;
    applied.current = { ratios, gap };
    store.setItems(ratios, gap);
  });

  useLayoutEffect(() => {
    const el = scrollerRef.current!;
    const observer = new ResizeObserver((entries) => {
      const { width, height } = entries[0]!.contentRect;
      store.resize({ width, height });
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [store]);

  useEffect(() => {
    const el = scrollerRef.current!;
    el.scrollLeft = store.initialScroll;
    store.setScroll(el.scrollLeft);

    let frame = 0;
    const onScroll = () => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        store.setScroll(el.scrollLeft);
      });
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [store]);

  // Call at rest only: iOS ignores or reverts scroll writes during momentum and drags.
  const recenter = useCallback(() => {
    const el = scrollerRef.current!;
    const offset = el.scrollLeft;
    const delta = offset - store.initialScroll;
    if (Math.abs(delta) < 1) return;
    // Tiles must commit at their new coordinates in the same task as the scroll reset, or they jump.
    flushSync(() => {
      store.setScroll(offset);
      store.shiftOrigin(delta);
    });
    el.scrollLeft = store.initialScroll;
  }, [store]);

  return { scrollerRef, store, snapshot, band: BAND, recenter };
}
