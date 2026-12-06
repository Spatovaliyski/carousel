import { lookaheadPx, planPrefetch } from '../core/prefetch';
import type { CarouselSnapshot, CarouselStore } from '../core/store';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { ImagePrefetcher } from '../core/ImagePrefetcher';

export interface UsePrefetchOptions {
  readonly store: CarouselStore;
  readonly snapshot: CarouselSnapshot;
  readonly srcOf: ((index: number) => string) | undefined;
  readonly minAhead: number;
  readonly scrollerRef: RefObject<HTMLElement | null>;
}

const CONCURRENCY = 4;
const MAX_READY = 60;
const MAX_PLAN = 60;

const saveDataOn = () =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

export function usePrefetch({ store, snapshot, srcOf, minAhead, scrollerRef }: UsePrefetchOptions) {
  const [prefetcher] = useState(() => new ImagePrefetcher({ concurrency: CONCURRENCY, maxReady: MAX_READY }));
  const lookahead = useRef(0);

  useEffect(() => {
    if (!srcOf) return;
    const { layout, position, viewport } = snapshot;
    const { direction, speed } = store.getMotion();
    const saveData = saveDataOn();
    const aheadPx = saveData ? 0 : lookaheadPx(speed, prefetcher.p90Seconds(), viewport);
    lookahead.current = aheadPx;
    const plan = planPrefetch(layout, position, viewport, direction, {
      aheadPx,
      behindPx: saveData ? 0 : viewport / 2,
      minAhead,
      maxItems: MAX_PLAN,
    });
    prefetcher.setPlan(plan.map(srcOf));
  }, [prefetcher, store, snapshot, srcOf, minAhead]);

  useEffect(() => {
    const el = scrollerRef.current!;
    let hidden = document.hidden;
    let offscreen = false;
    const sync = () => {
      prefetcher.setPaused(hidden || offscreen);
    };
    const onVisibility = () => {
      hidden = document.hidden;
      sync();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? undefined
        : new IntersectionObserver((entries) => {
            offscreen = !entries[0]!.isIntersecting;
            sync();
          });
    observer?.observe(el);
    sync();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      observer?.disconnect();
    };
  }, [prefetcher, scrollerRef]);

  return { prefetcher, lookahead };
}
