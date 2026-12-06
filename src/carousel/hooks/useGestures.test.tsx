import { act, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { installResizeObserver, pointerEvent } from '../../test/domMocks';
import { nearestSnap } from '../core/snap';
import type { CarouselStore } from '../core/store';
import { useGestures } from './useGestures';
import { BAND, useInfiniteCarousel } from './useInfiniteCarousel';

const MID = BAND / 2;

const SLIDES = [4, 4, 4];

let store: CarouselStore;

function Harness({ ratios, onStore }: { ratios: readonly number[]; onStore: (s: CarouselStore) => void }) {
  const { scrollerRef, store: s, recenter } = useInfiniteCarousel({ ratios, gap: 0, overscan: 0 });
  useGestures(scrollerRef, s, recenter);
  useEffect(() => {
    onStore(s);
  }, [onStore, s]);
  return <div ref={scrollerRef} data-testid="scroller" />;
}

const keepStore = (s: CarouselStore) => {
  store = s;
};

describe('useGestures', () => {
  let ro: ReturnType<typeof installResizeObserver>;

  beforeEach(() => {
    ro = installResizeObserver();
    jest.useFakeTimers();
  });

  afterEach(() => {
    ro.restore();
    jest.useRealTimers();
  });

  const mount = (ratios: readonly number[] = SLIDES) => {
    const view = render(<Harness ratios={ratios} onStore={keepStore} />);
    const el = screen.getByTestId('scroller');
    act(() => {
      ro.resize(el, { width: 300, height: 100 });
    });
    return { ...view, el };
  };

  const position = (el: HTMLElement) => store.getSnapshot().origin + el.scrollLeft;

  const wait = (ms: number) => {
    act(() => {
      jest.advanceTimersByTime(ms);
    });
  };

  const fire = (el: HTMLElement, event: Event) => {
    act(() => {
      el.dispatchEvent(event);
    });
    return event;
  };

  const drag = (el: HTMLElement, from: number, to: number, ms: number) => {
    fire(el, pointerEvent('pointerdown', { x: from }));
    wait(ms);
    fire(el, pointerEvent('pointermove', { x: to }));
  };

  it('starts with slide 0 centered', () => {
    const { el } = mount();
    expect(position(el)).toBe(50);
  });

  describe('mouse drag', () => {
    it('moves the strip with the pointer and marks the scroller while dragging', () => {
      const { el } = mount();
      drag(el, 500, 380, 16);
      expect(position(el)).toBe(170);
      expect(el).toHaveAttribute('data-dragging');
      fire(el, pointerEvent('pointerup', { x: 380 }));
      expect(el).not.toHaveAttribute('data-dragging');
    });

    it('snaps back when released after holding still', () => {
      const { el } = mount();
      drag(el, 500, 400, 16);
      wait(100);
      fire(el, pointerEvent('pointerup', { x: 400 }));
      wait(2000);
      expect(position(el)).toBe(50);
    });

    it('settles on the slide nearest the release point when held still past halfway', () => {
      const { el } = mount();
      drag(el, 500, 250, 16);
      wait(100);
      fire(el, pointerEvent('pointerup', { x: 250 }));
      wait(2000);
      expect(position(el)).toBe(450);
    });

    it('throws a fast release onward and lands on a slide', () => {
      const { el } = mount();
      drag(el, 500, 440, 16);
      wait(16);
      fire(el, pointerEvent('pointerup', { x: 440 }));
      wait(3000);
      const p = position(el);
      expect(p).toBeGreaterThan(850);
      const { layout, viewport } = store.getSnapshot();
      expect(Math.abs(nearestSnap(layout, p, viewport)!.position - p)).toBeLessThan(1);
    });

    it('moves at least one slide on a gentle flick', () => {
      const { el } = mount();
      drag(el, 500, 480, 50);
      wait(10);
      fire(el, pointerEvent('pointerup', { x: 480 }));
      wait(2000);
      expect(position(el)).toBe(450);
    });

    it('flicks backwards across the seam', () => {
      const { el } = mount();
      drag(el, 500, 520, 50);
      wait(10);
      fire(el, pointerEvent('pointerup', { x: 520 }));
      wait(2000);
      expect(position(el)).toBe(-350);
    });

    it('keeps a bounded history of moves: a long slow drag is not a flick', () => {
      const { el } = mount();
      fire(el, pointerEvent('pointerdown', { x: 500 }));
      for (let i = 1; i <= 30; i++) {
        wait(16);
        fire(el, pointerEvent('pointermove', { x: 500 - i }));
      }
      wait(10);
      fire(el, pointerEvent('pointerup', { x: 470 }));
      wait(2000);
      expect(position(el)).toBe(50);
    });

    it('settles where it is when the drag is cancelled', () => {
      const { el } = mount();
      drag(el, 500, 440, 16);
      fire(el, pointerEvent('pointercancel', { x: 440 }));
      wait(2000);
      expect(position(el)).toBe(50);
      expect(el).not.toHaveAttribute('data-dragging');
    });

    it('swallows the click that ends a real drag, but not a plain click', () => {
      const { el } = mount();
      drag(el, 500, 400, 16);
      fire(el, pointerEvent('pointerup', { x: 400 }));
      expect(fire(el, new MouseEvent('click', { bubbles: true, cancelable: true })).defaultPrevented).toBe(true);
      wait(2000);
      fire(el, pointerEvent('pointerdown', { x: 300 }));
      fire(el, pointerEvent('pointermove', { x: 302 }));
      fire(el, pointerEvent('pointerup', { x: 302 }));
      expect(fire(el, new MouseEvent('click', { bubbles: true, cancelable: true })).defaultPrevented).toBe(false);
    });

    it('forgets an unclaimed click guard at the next press', () => {
      const { el } = mount();
      drag(el, 500, 400, 16);
      fire(el, pointerEvent('pointerup', { x: 400 }));
      wait(2000);
      fire(el, pointerEvent('pointerdown', { x: 300 }));
      fire(el, pointerEvent('pointerup', { x: 300 }));
      expect(fire(el, new MouseEvent('click', { bubbles: true, cancelable: true })).defaultPrevented).toBe(false);
    });

    it('leaves touch, pen and other mouse buttons to the browser', () => {
      const { el } = mount();
      for (const init of [{ kind: 'touch' }, { kind: 'pen' }, { button: 2 }]) {
        fire(el, pointerEvent('pointerdown', { x: 500, ...init }));
        fire(el, pointerEvent('pointermove', { x: 300, ...init }));
        fire(el, pointerEvent('pointerup', { x: 300, ...init }));
        expect(position(el)).toBe(50);
        expect(el).not.toHaveAttribute('data-dragging');
      }
    });

    it('follows only the pointer that started the drag', () => {
      const { el } = mount();
      fire(el, pointerEvent('pointerdown', { x: 500, id: 1 }));
      fire(el, pointerEvent('pointermove', { x: 300, id: 2 }));
      fire(el, pointerEvent('pointerup', { x: 300, id: 2 }));
      expect(position(el)).toBe(50);
      expect(el).toHaveAttribute('data-dragging');
    });

    it('ignores moves when no drag is in progress', () => {
      const { el } = mount();
      fire(el, pointerEvent('pointermove', { x: 300 }));
      expect(position(el)).toBe(50);
    });

    it('stops a running glide on any press, touch included', () => {
      const { el } = mount();
      fire(el, new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      wait(48);
      fire(el, pointerEvent('pointerdown', { kind: 'touch' }));
      const stopped = position(el);
      wait(1000);
      expect(position(el)).toBe(stopped);
      expect(stopped).toBeGreaterThan(50);
      expect(stopped).toBeLessThan(450);
    });
  });

  describe('wheel', () => {
    const wheel = (init: WheelEventInit) => new WheelEvent('wheel', { cancelable: true, ...init });

    it('turns one vertical notch into the next slide', () => {
      const { el } = mount();
      expect(fire(el, wheel({ deltaY: 100 })).defaultPrevented).toBe(true);
      wait(2000);
      expect(position(el)).toBe(450);
    });

    it('goes back a slide when scrolling up', () => {
      const { el } = mount();
      fire(el, wheel({ deltaY: -100 }));
      wait(2000);
      expect(position(el)).toBe(-350);
    });

    it('adds up quick notches before settling', () => {
      const { el } = mount();
      for (let i = 0; i < 6; i++) {
        fire(el, wheel({ deltaY: 100 }));
        wait(16);
      }
      wait(2000);
      expect(position(el)).toBe(850);
    });

    it('converts line deltas to pixels (16 px a line)', () => {
      const { el } = mount();
      fire(el, wheel({ deltaY: 30, deltaMode: WheelEvent.DOM_DELTA_LINE }));
      wait(2000);
      expect(position(el)).toBe(850);
    });

    it('converts page deltas to pixels (one page is the scroller width)', () => {
      const { el } = mount();
      Object.defineProperty(el, 'clientWidth', { value: 300 });
      fire(el, wheel({ deltaY: 3, deltaMode: WheelEvent.DOM_DELTA_PAGE }));
      wait(2000);
      expect(position(el)).toBe(1250);
    });

    it('leaves horizontal swipes to native scrolling and stops any glide', () => {
      const { el } = mount();
      fire(el, wheel({ deltaY: 100 }));
      wait(32);
      const event = fire(el, wheel({ deltaX: 40 }));
      expect(event.defaultPrevented).toBe(false);
      const stopped = position(el);
      wait(1000);
      expect(position(el)).toBe(stopped);
    });
  });

  describe('keyboard', () => {
    const key = (k: string) => new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });

    it('steps one slide per arrow key, chaining presses during a glide', () => {
      const { el } = mount();
      expect(fire(el, key('ArrowRight')).defaultPrevented).toBe(true);
      wait(2000);
      expect(position(el)).toBe(450);
      fire(el, key('ArrowRight'));
      wait(32);
      fire(el, key('ArrowRight'));
      wait(2000);
      expect(position(el)).toBe(1250);
      fire(el, key('ArrowLeft'));
      wait(2000);
      expect(position(el)).toBe(850);
    });

    it('ignores other keys', () => {
      const { el } = mount();
      expect(fire(el, key('Enter')).defaultPrevented).toBe(false);
      wait(1000);
      expect(position(el)).toBe(50);
    });
  });

  describe('at rest', () => {
    it('settles a native scroll (touch momentum, trackpad) on the nearest slide, then recenters', () => {
      const { el } = mount();
      el.scrollLeft += 250;
      fire(el, new Event('scroll'));
      wait(16);
      fire(el, new Event('scrollend'));
      wait(2000);
      expect(position(el)).toBe(450);
      expect(el.scrollLeft).toBe(MID);
    });

    it('recenters right away when already on a slide', () => {
      const { el } = mount();
      el.scrollLeft += 1200;
      fire(el, new Event('scrollend'));
      expect(el.scrollLeft).toBe(MID);
      expect(position(el)).toBe(1250);
    });

    it('ignores scroll end while dragging: the band is never recentered under the pointer', () => {
      const { el } = mount();
      drag(el, 500, 400, 16);
      fire(el, new Event('scrollend'));
      expect(el.scrollLeft).toBe(MID + 100);
    });

    it('ignores scroll end caused by its own glide', () => {
      const { el } = mount();
      fire(el, new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      wait(16);
      fire(el, new Event('scrollend'));
      wait(2000);
      expect(position(el)).toBe(450);
    });
  });

  describe('with no items', () => {
    it('does nothing, safely', () => {
      const { el } = mount([]);
      drag(el, 500, 400, 16);
      fire(el, pointerEvent('pointerup', { x: 400 }));
      expect(fire(el, new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true })).defaultPrevented).toBe(
        false,
      );
      fire(el, new Event('scrollend'));
      wait(1000);
      expect(el.scrollLeft).toBe(MID);
    });
  });

  it('removes every listener and stops gliding on unmount', () => {
    const { el, unmount } = mount();
    fire(el, new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    wait(16);
    unmount();
    const left = el.scrollLeft;
    wait(1000);
    el.dispatchEvent(pointerEvent('pointerdown', { x: 500 }));
    el.dispatchEvent(pointerEvent('pointermove', { x: 300 }));
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(el.scrollLeft).toBe(left);
    expect(el).not.toHaveAttribute('data-dragging');
  });
});
