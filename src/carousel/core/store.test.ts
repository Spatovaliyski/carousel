import { createCarouselStore, type CarouselStore } from './store';

const BAND = 2_000_000;
const MID = BAND / 2;

function setup(overrides: { now?: () => number; overscan?: number } = {}) {
  const store = createCarouselStore({ band: BAND, overscan: overrides.overscan ?? 0, ...overrides });
  store.setItems([1.5, 0.5, 1, 3, 0.75], 8);
  store.resize({ width: 1200, height: 300 });
  return store;
}

const scrollTo = (store: CarouselStore, position: number) => {
  store.setScroll(position - store.getSnapshot().origin);
};

const centerIndex = (store: CarouselStore) => {
  const { tiles, position, viewport } = store.getSnapshot();
  const center = position + viewport / 2;
  return tiles.find((t) => t.offset <= center && center < t.offset + t.size + 8)!.index;
};

describe('createCarouselStore', () => {
  it('starts with item 0 centered and the scroll offset in the middle of the band', () => {
    const store = setup();
    const { tiles, origin, position } = store.getSnapshot();
    expect(store.initialScroll).toBe(MID);
    expect(position).toBe(225 - 600);
    expect(origin).toBe(-MID + 225 - 600);
    expect(tiles.find((t) => t.index === 0 && t.loop === 0)).toMatchObject({ offset: 0, visible: true });
    expect(centerIndex(store)).toBe(0);
  });

  it('centers item 0 whichever arrives first, the items or the size', () => {
    const store = createCarouselStore({ band: BAND, overscan: 0 });
    store.resize({ width: 1200, height: 300 });
    store.setItems([1.5, 0.5], 8);
    expect(store.getSnapshot().position).toBe(225 - 600);
  });

  it('renders nothing until the container has a size', () => {
    const store = createCarouselStore({ band: BAND, overscan: 600 });
    store.setItems([1, 1, 1], 8);
    expect(store.getSnapshot().tiles).toEqual([]);
    store.resize({ width: 1200, height: 0 });
    expect(store.getSnapshot().tiles).toEqual([]);
  });

  it('marks only tiles inside the viewport as visible, not the overscan', () => {
    const store = setup({ overscan: 600 });
    const { tiles, position } = store.getSnapshot();
    expect(tiles.some((t) => !t.visible)).toBe(true);
    for (const t of tiles.filter((x) => x.visible)) {
      expect(t.offset).toBeLessThan(position + 1200);
      expect(t.offset + t.size).toBeGreaterThan(position);
    }
  });

  it('clamps broken aspect ratios before laying out', () => {
    const store = createCarouselStore({ band: BAND, overscan: 0 });
    store.setItems([Number.NaN, 1000], 0);
    store.resize({ width: 50, height: 100 });
    expect(Array.from(store.getSnapshot().layout.sizes)).toEqual([100, 600]);
  });

  describe('scrolling', () => {
    it('notifies subscribers only when a tile enters or leaves', () => {
      const store = setup();
      const listener = jest.fn();
      store.subscribe(listener);
      store.setScroll(MID + 1);
      store.setScroll(MID + 2);
      expect(listener).not.toHaveBeenCalled();
      store.setScroll(MID + 500);
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('notifies when a tile crosses the viewport edge inside the overscan', () => {
      const store = setup({ overscan: 2000 });
      scrollTo(store, 449);
      const listener = jest.fn();
      store.subscribe(listener);
      scrollTo(store, 451);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(store.getSnapshot().tiles.find((t) => t.index === 0 && t.loop === 0)!.visible).toBe(false);
    });

    it('stops notifying after unsubscribe', () => {
      const store = setup();
      const listener = jest.fn();
      const unsubscribe = store.subscribe(listener);
      unsubscribe();
      store.setScroll(MID + 5000);
      expect(listener).not.toHaveBeenCalled();
    });

    it('tracks direction and speed from scroll samples', () => {
      let t = 0;
      const store = setup({ now: () => t });
      t = 16;
      store.setScroll(MID + 48);
      expect(store.getMotion()).toEqual({ direction: 1, speed: 900 });
      t = 32;
      store.setScroll(MID + 96);
      expect(store.getMotion().speed).toBeCloseTo(1530);
      t = 48;
      store.setScroll(MID + 48);
      expect(store.getMotion().direction).toBe(-1);
      expect(store.getSnapshot().direction).toBe(-1);
    });

    it('ignores samples with no time between them', () => {
      const t = 10;
      const store = setup({ now: () => t });
      store.setScroll(MID + 100);
      expect(store.getMotion()).toEqual({ direction: 1, speed: 0 });
    });

    it('keeps the direction when the position does not change', () => {
      let t = 0;
      const store = setup({ now: () => t });
      t = 16;
      store.setScroll(MID - 32);
      t = 32;
      store.setScroll(MID - 32);
      expect(store.getMotion().direction).toBe(-1);
    });

    it('reports zero speed once scrolling has been idle for 200 ms', () => {
      let t = 0;
      const store = setup({ now: () => t });
      t = 16;
      store.setScroll(MID + 48);
      t = 300;
      expect(store.getMotion().speed).toBe(0);
    });

    it('uses performance.now by default', () => {
      const store = setup();
      expect(store.getMotion().speed).toBe(0);
    });
  });

  describe('recentering', () => {
    it('keeps logical positions, keys and screen positions identical', () => {
      const store = setup();
      const scroll = MID + 123_456.5;
      store.setScroll(scroll);
      const before = store.getSnapshot();
      const screen = (s: typeof before, at: number) => s.tiles.map((t) => [t.index, t.loop, t.offset - s.origin - at]);
      store.shiftOrigin(123_456.5);
      const after = store.getSnapshot();
      expect(after.position).toBeCloseTo(before.position, 6);
      expect(screen(after, MID)).toEqual(screen(before, scroll));
      expect(store.getRecenters()).toBe(1);
    });
  });

  describe('relayout', () => {
    it('keeps the item under the viewport center there after a resize or rotation', () => {
      const store = setup();
      store.setScroll(MID + 50_000);
      const centered = centerIndex(store);
      store.resize({ width: 700, height: 180 });
      expect(centerIndex(store)).toBe(centered);
      store.resize({ width: 1600, height: 420 });
      expect(centerIndex(store)).toBe(centered);
    });

    it('keeps the centered item when more items are appended', () => {
      const store = setup();
      store.setScroll(MID + 9_999);
      const centered = centerIndex(store);
      store.setItems([1.5, 0.5, 1, 3, 0.75, 2, 2, 1], 8);
      expect(centerIndex(store)).toBe(centered);
    });

    it('does not count a relayout as scroll movement', () => {
      let t = 0;
      const store = setup({ now: () => t });
      t = 16;
      store.setScroll(MID + 9_999);
      const before = store.getMotion().speed;
      t = 32;
      store.setItems([2, 2, 2], 8);
      t = 48;
      store.setScroll(MID + 9_999);
      expect(store.getMotion().speed).toBeCloseTo(before * 0.7, 0);
      expect(store.getMotion().direction).toBe(1);
    });

    it('bounds mounted tiles at 10,000 items', () => {
      const store = createCarouselStore({ band: BAND, overscan: 600 });
      store.setItems(
        Array.from({ length: 10_000 }, (_, i) => 0.5 + (i % 7) / 3),
        8,
      );
      store.resize({ width: 1440, height: 300 });
      for (const p of [0, 1e5, 7.7e5, -4e5]) {
        store.setScroll(MID + p);
        expect(store.getSnapshot().tiles.length).toBeLessThan(40);
      }
    });

    it('is safe to empty the list', () => {
      const store = setup();
      store.setItems([], 8);
      expect(store.getSnapshot().tiles).toEqual([]);
    });
  });
});
