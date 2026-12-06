import type { CSSProperties, ReactNode, Ref } from 'react';
import type { PrefetcherSnapshot } from './core/ImagePrefetcher';

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface ItemMeta {
  readonly index: number;
  readonly size: Size;
  readonly visible: boolean;
  readonly duplicate: boolean;
  readonly src: string | undefined;
}

export interface CarouselStats {
  readonly items: number;
  readonly mounted: number;
  readonly visible: number;
  readonly firstVisible: number | null;
  readonly lastVisible: number | null;
  readonly loop: number | null;
  readonly recenters: number;
  readonly direction: 1 | -1;
  readonly speed: number;
  readonly lookaheadPx: number;
  readonly prefetch: PrefetcherSnapshot;
  readonly blankP95Ms: number | null;
  readonly blankSamples: number;
  readonly firstScreenMs: number | null;
}

export interface CarouselDebug {
  getStats(): CarouselStats;
}

export interface InfiniteCarouselProps<T> {
  readonly items: readonly T[];
  readonly getKey: (item: T, index: number) => string | number;
  readonly getAspectRatio: (item: T) => number;
  readonly renderItem: (item: T, meta: ItemMeta) => ReactNode;
  readonly gap?: number;
  readonly overscan?: number;
  readonly getImageSrc?: (item: T, width: number) => string;
  readonly prefetchAhead?: number;
  readonly debugRef?: Ref<CarouselDebug>;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly 'aria-label': string;
}
