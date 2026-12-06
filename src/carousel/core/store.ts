import { clampRatio, createLayout, type Layout } from './layout';
import { captureAnchor, getVisibleTiles, restoreAnchor, sameTiles, type Tile } from './loop';

export interface TileView extends Tile {
  readonly visible: boolean;
}

export interface CarouselSnapshot {
  readonly tiles: readonly TileView[];
  readonly origin: number;
  readonly layout: Layout;
  readonly height: number;
  readonly viewport: number;
  readonly position: number;
  readonly direction: 1 | -1;
}

export interface CarouselStoreOptions {
  readonly band: number;
  readonly overscan: number;
  readonly now?: () => number;
}

const IDLE_MS = 200;
const SMOOTHING = 0.3;
const STILL_PX = 0.5;

export function createCarouselStore({ band, overscan, now = () => performance.now() }: CarouselStoreOptions) {
  let ratios: readonly number[] = [];
  let gap = 0;
  let height = 0;
  let viewport = 0;
  let scroll = band / 2;
  let origin = -band / 2;
  let layout = createLayout([]);
  let direction: 1 | -1 = 1;
  let speed = 0;
  let lastPosition = 0;
  let lastTime = now();
  let recenters = 0;
  let snapshot: CarouselSnapshot = { tiles: [], origin, layout, height, viewport, position: 0, direction };
  const listeners = new Set<() => void>();

  const position = () => origin + scroll;

  const sameView = (a: readonly TileView[], b: readonly TileView[]) =>
    sameTiles(a, b) && a.every((tile, i) => tile.visible === b[i]!.visible);

  const emit = () => {
    const pos = position();
    const tiles = getVisibleTiles(layout, pos, viewport, overscan).map((t) => ({
      ...t,
      visible: t.offset < pos + viewport && t.offset + t.size > pos,
    }));
    const unchanged =
      snapshot.origin === origin &&
      snapshot.layout === layout &&
      snapshot.direction === direction &&
      sameView(tiles, snapshot.tiles);
    if (unchanged) return;
    snapshot = { tiles, origin, layout, height, viewport, position: pos, direction };
    listeners.forEach((notify) => {
      notify();
    });
  };

  const relayout = (apply: () => void) => {
    const anchor = layout.count > 0 ? captureAnchor(layout, position() + viewport / 2) : null;
    apply();
    layout =
      height > 0
        ? createLayout(
            ratios.map((r) => clampRatio(r) * height),
            gap,
          )
        : createLayout([]);
    if (layout.count > 0) {
      const center = anchor ? restoreAnchor(layout, anchor) : layout.sizes[0]! / 2;
      // Move the origin, not the scroll offset: a scroll write would break iOS momentum scrolling.
      origin = center - viewport / 2 - scroll;
    }
    // Otherwise the next scroll sample would read the relayout jump as speed.
    lastPosition = position();
    emit();
  };

  return {
    initialScroll: band / 2,

    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    getSnapshot: (): CarouselSnapshot => snapshot,

    setScroll: (next: number): void => {
      const t = now();
      scroll = next;
      const pos = position();
      const delta = pos - lastPosition;
      const dt = t - lastTime;
      if (Math.abs(delta) >= STILL_PX) direction = delta > 0 ? 1 : -1;
      if (dt > 0) speed = speed * (1 - SMOOTHING) + (Math.abs(delta) / dt) * 1000 * SMOOTHING;
      lastPosition = pos;
      lastTime = t;
      emit();
    },

    shiftOrigin: (delta: number): void => {
      origin += delta;
      scroll -= delta;
      recenters += 1;
      emit();
    },

    resize: (size: { width: number; height: number }): void => {
      relayout(() => {
        viewport = size.width;
        height = size.height;
      });
    },

    setItems: (nextRatios: readonly number[], nextGap: number): void => {
      relayout(() => {
        ratios = nextRatios;
        gap = nextGap;
      });
    },

    getMotion: (): { direction: 1 | -1; speed: number } => ({
      direction,
      speed: now() - lastTime > IDLE_MS ? 0 : speed,
    }),

    getRecenters: (): number => recenters,
  };
}

export type CarouselStore = ReturnType<typeof createCarouselStore>;
