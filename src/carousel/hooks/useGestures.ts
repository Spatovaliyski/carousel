import { useEffect, type RefObject } from 'react';
import { createGlide } from '../core/glide';
import { releaseVelocity, type Sample } from '../core/velocity';
import { onScrollEnd } from '../utils/onScrollEnd';
import { nearestSnap, stepSnap } from '../core/snap';
import type { CarouselStore } from '../core/store';

const THROW_S = 0.3;
const FLICK_PX_S = 300;
const SETTLE_S = 0.15;
const WHEEL_S = 0.1;
const KEY_S = 0.15;
const CLICK_SLOP_PX = 5;
const MAX_SAMPLES = 20;
const ALIGNED_PX = 1;
const LINE_PX = 16;

export function useGestures(
  scrollerRef: RefObject<HTMLElement | null>,
  store: CarouselStore,
  recenter: () => void,
): void {
  useEffect(() => {
    const el = scrollerRef.current!;
    const read = () => store.getSnapshot().origin + el.scrollLeft;
    const write = (position: number) => {
      el.scrollLeft = position - store.getSnapshot().origin;
    };

    let drag: { id: number; startX: number; startScroll: number; moved: boolean; samples: Sample[] } | null = null;
    let restDirection: -1 | 0 | 1 = 0;

    const settle = (direction: -1 | 0 | 1) => {
      const { layout, viewport } = store.getSnapshot();
      const position = read();
      let snap = nearestSnap(layout, position, viewport);
      if (snap && direction !== 0 && direction * (snap.position - position) < -ALIGNED_PX) {
        snap = stepSnap(layout, snap, direction, viewport);
      }
      if (snap && Math.abs(snap.position - position) > ALIGNED_PX) glide.to(snap.position, SETTLE_S);
      else recenter();
    };

    const glide = createGlide({
      read,
      write,
      onRest: () => {
        const direction = restDirection;
        restDirection = 0;
        settle(direction);
      },
    });

    const release = (velocity: number) => {
      const { layout, viewport } = store.getSnapshot();
      const position = read();
      let snap = nearestSnap(layout, position + velocity * THROW_S, viewport);
      if (!snap) return;
      const direction = velocity > 0 ? 1 : -1;
      // A flick must never land back on, or behind, the slide it started from.
      if (Math.abs(velocity) > FLICK_PX_S && direction * (snap.position - position) <= 0) {
        snap = stepSnap(layout, snap, direction, viewport);
      }
      glide.to(snap.position, THROW_S);
    };

    const swallowClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const onPointerDown = (e: PointerEvent) => {
      glide.stop();
      restDirection = 0;
      // A drag released outside the strip fires no click, which would leave the swallower armed.
      el.removeEventListener('click', swallowClick, true);
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      el.dataset.dragging = '';
      const t = performance.now();
      drag = {
        id: e.pointerId,
        startX: e.clientX,
        startScroll: el.scrollLeft,
        moved: false,
        samples: [{ t, x: e.clientX }],
      };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.startX;
      if (Math.abs(dx) > CLICK_SLOP_PX) drag.moved = true;
      el.scrollLeft = drag.startScroll - dx;
      drag.samples.push({ t: performance.now(), x: e.clientX });
      if (drag.samples.length > MAX_SAMPLES) drag.samples.shift();
    };

    const endDrag = (e: PointerEvent, throwIt: boolean) => {
      if (drag?.id !== e.pointerId) return;
      const velocity = throwIt ? -releaseVelocity(drag.samples, performance.now()) : 0;
      // The click that ends a drag must not activate whatever is under the pointer.
      if (drag.moved) el.addEventListener('click', swallowClick, { capture: true, once: true });
      drag = null;
      delete el.dataset.dragging;
      release(velocity);
    };
    const onPointerUp = (e: PointerEvent) => {
      endDrag(e, true);
    };
    const onPointerCancel = (e: PointerEvent) => {
      endDrag(e, false);
    };

    const onWheel = (e: WheelEvent) => {
      const unit =
        e.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? LINE_PX
          : e.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? el.clientWidth
            : 1;
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      if (Math.abs(dy) <= Math.abs(dx)) {
        glide.stop();
        return;
      }
      e.preventDefault();
      restDirection = dy > 0 ? 1 : -1;
      glide.to((glide.target ?? read()) + dy, WHEEL_S);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const direction = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (direction === 0) return;
      const { layout, viewport } = store.getSnapshot();
      const from = nearestSnap(layout, glide.target ?? read(), viewport);
      if (!from) return;
      e.preventDefault();
      restDirection = 0;
      glide.to(stepSnap(layout, from, direction, viewport).position, KEY_S);
    };

    const stopScrollEnd = onScrollEnd(el, () => {
      if (drag === null && !glide.active) settle(0);
    });

    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerCancel);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('keydown', onKeyDown);
    return () => {
      glide.stop();
      stopScrollEnd();
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerCancel);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('keydown', onKeyDown);
      el.removeEventListener('click', swallowClick, true);
      delete el.dataset.dragging;
    };
  }, [scrollerRef, store, recenter]);
}
