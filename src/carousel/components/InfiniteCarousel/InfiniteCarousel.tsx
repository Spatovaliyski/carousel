import { useImperativeHandle, useMemo, useState } from 'react';
import styles from './InfiniteCarousel.module.scss';
import { MetricsContext } from '../../context/MetricsContext';
import { CarouselMetrics } from '../../core/metrics';
import { useDevicePixelRatio } from '../../hooks/useDevicePixelRatio';
import type { InfiniteCarouselProps } from '../../types';
import { cx } from '../../utils/cx';
import { pickWidth } from '../../utils/pickWidth';
import { useGestures } from '../../hooks/useGestures';
import { useInfiniteCarousel } from '../../hooks/useInfiniteCarousel';
import { usePrefetch } from '../../hooks/usePrefetch';

export function InfiniteCarousel<T>(props: InfiniteCarouselProps<T>) {
  const {
    items,
    getKey,
    getAspectRatio,
    renderItem,
    gap = 0,
    overscan = 600,
    getImageSrc,
    prefetchAhead = 10,
    debugRef,
    className,
    style,
  } = props;
  const ratios = useMemo(() => items.map(getAspectRatio), [items, getAspectRatio]);
  const { scrollerRef, store, snapshot, band, recenter } = useInfiniteCarousel({ ratios, gap, overscan });
  useGestures(scrollerRef, store, recenter);
  const dpr = useDevicePixelRatio();
  const { tiles, origin, layout, height } = snapshot;

  const srcOf = useMemo(
    () =>
      // The layout lags one commit behind a change of items.
      getImageSrc && layout.count === items.length
        ? (index: number) => getImageSrc(items[index]!, pickWidth(layout.sizes[index]!, dpr))
        : undefined,
    [getImageSrc, items, layout, dpr],
  );
  const { prefetcher, lookahead } = usePrefetch({ store, snapshot, srcOf, minAhead: prefetchAhead, scrollerRef });
  const [metrics] = useState(() => new CarouselMetrics(prefetcher));

  useImperativeHandle(
    debugRef,
    () => ({
      getStats: () => {
        const current = store.getSnapshot();
        const visible = current.tiles.filter((t) => t.visible);
        const motion = store.getMotion();
        return {
          items: current.layout.count,
          mounted: current.tiles.length,
          visible: visible.length,
          firstVisible: visible[0]?.index ?? null,
          lastVisible: visible.at(-1)?.index ?? null,
          loop: visible[0]?.loop ?? null,
          recenters: store.getRecenters(),
          direction: motion.direction,
          speed: motion.speed,
          lookaheadPx: lookahead.current,
          prefetch: prefetcher.snapshot(),
          blankP95Ms: metrics.blankP95(),
          blankSamples: metrics.blankSamples(),
          firstScreenMs: metrics.firstScreenMs(),
        };
      },
    }),
    [store, prefetcher, metrics, lookahead],
  );

  const seen = new Set<number>();
  return (
    <MetricsContext.Provider value={metrics}>
      <div
        ref={scrollerRef}
        className={cx(styles.scroller, className)}
        role="region"
        aria-roledescription="carousel"
        aria-label={props['aria-label']}
        tabIndex={0}
        style={style}
      >
        <div className={styles.band} style={{ width: band }}>
          {tiles.map((tile) => {
            const item = items[tile.index];
            // Same lag: the list can be shorter than the layout for one commit.
            if (item === undefined) return null;
            const size = { width: tile.size, height };
            const duplicate = seen.has(tile.index);
            seen.add(tile.index);
            const src = getImageSrc ? getImageSrc(item, pickWidth(size.width, dpr)) : undefined;
            return (
              <div
                // The logical loop number keeps keys stable, so recentering never remounts a tile.
                key={`${getKey(item, tile.index)}:${tile.loop}`}
                className={styles.tile}
                role="group"
                aria-roledescription="slide"
                aria-label={`${tile.index + 1} of ${items.length}`}
                aria-hidden={duplicate || undefined}
                style={{ transform: `translate3d(${tile.offset - origin}px, 0, 0)`, width: size.width, height }}
              >
                {renderItem(item, { index: tile.index, size, visible: tile.visible, duplicate, src })}
              </div>
            );
          })}
        </div>
      </div>
    </MetricsContext.Provider>
  );
}
