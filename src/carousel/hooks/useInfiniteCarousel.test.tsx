import { act, render, screen } from '@testing-library/react';
import { installResizeObserver } from '../../test/domMocks';
import type { CarouselSnapshot } from '../core/store';
import { BAND, useInfiniteCarousel } from './useInfiniteCarousel';

const MID = BAND / 2;

interface HarnessProps {
  ratios: readonly number[];
  gap?: number;
  onSnapshot?: (snapshot: CarouselSnapshot) => void;
}

function Harness({ ratios, gap = 0, onSnapshot }: HarnessProps) {
  const { scrollerRef, snapshot, recenter } = useInfiniteCarousel({ ratios, gap, overscan: 0 });
  onSnapshot?.(snapshot);
  return (
    <div ref={scrollerRef} data-testid="scroller" onClick={recenter}>
      {snapshot.tiles.map((t) => (
        <span key={`${t.index}:${t.loop}`} data-testid="tile" data-at={t.offset - snapshot.origin}>
          {`${t.index}:${t.loop}`}
        </span>
      ))}
    </div>
  );
}

const tileKeys = () => screen.queryAllByTestId('tile').map((t) => t.textContent);

describe('useInfiniteCarousel', () => {
  let ro: ReturnType<typeof installResizeObserver>;

  beforeEach(() => {
    ro = installResizeObserver();
    jest.useFakeTimers();
  });

  afterEach(() => {
    ro.restore();
    jest.useRealTimers();
  });

  const mount = (props: HarnessProps, size = { width: 1000, height: 100 }) => {
    const view = render(<Harness {...props} />);
    const el = screen.getByTestId('scroller');
    act(() => {
      ro.resize(el, size);
    });
    return { ...view, el };
  };

  it('starts in the middle of the scroll band', () => {
    const { el } = mount({ ratios: [1, 2, 1] });
    expect(el.scrollLeft).toBe(MID);
  });

  it('renders nothing until the container has a size', () => {
    render(<Harness ratios={[1, 2, 1]} />);
    expect(tileKeys()).toEqual([]);
  });

  it('fills the viewport around item 0, looping both ways', () => {
    mount({ ratios: [1, 2, 1] });
    expect(tileKeys()).toEqual(['2:-2', '0:-1', '1:-1', '2:-1', '0:0', '1:0', '2:0', '0:1', '1:1']);
  });

  it('reads the scroll position once per animation frame', () => {
    const { el } = mount({ ratios: [1, 2, 1] });
    el.scrollLeft = MID + 150;
    el.dispatchEvent(new Event('scroll'));
    el.dispatchEvent(new Event('scroll'));
    expect(tileKeys()[0]).toBe('2:-2');
    act(() => {
      jest.advanceTimersByTime(16);
    });
    expect(tileKeys()[0]).toBe('1:-1');
  });

  it('recenters without moving or remounting anything', () => {
    const { el } = mount({ ratios: [1, 2, 1] });
    el.scrollLeft = MID + 450;
    el.dispatchEvent(new Event('scroll'));
    act(() => {
      jest.advanceTimersByTime(16);
    });
    const screenPositions = () => screen.getAllByTestId('tile').map((t) => Number(t.dataset.at) - el.scrollLeft);
    const before = screen.getAllByTestId('tile')[0];
    const positionsBefore = screenPositions();
    act(() => {
      el.click();
    });
    expect(el.scrollLeft).toBe(MID);
    expect(screenPositions()).toEqual(positionsBefore);
    expect(screen.getAllByTestId('tile')[0]).toBe(before);
  });

  it('skips recentering when already in the middle', () => {
    const { el } = mount({ ratios: [1, 2, 1] });
    el.scrollLeft = MID + 0.5;
    act(() => {
      el.click();
    });
    expect(el.scrollLeft).toBe(MID + 0.5);
  });

  it('rebuilds the layout only when ratios or gap really change', () => {
    const layouts: CarouselSnapshot['layout'][] = [];
    const onSnapshot = (s: CarouselSnapshot) => layouts.push(s.layout);
    const { rerender } = mount({ ratios: [1, 2, 1], onSnapshot });
    const settled = layouts.at(-1);
    rerender(<Harness ratios={[1, 2, 1]} onSnapshot={onSnapshot} />);
    expect(layouts.at(-1)).toBe(settled);
    rerender(<Harness ratios={[1, 2, 1, 3]} onSnapshot={onSnapshot} />);
    expect(layouts.at(-1)!.count).toBe(4);
    const four = layouts.at(-1);
    rerender(<Harness ratios={[1, 2, 1, 4]} onSnapshot={onSnapshot} />);
    expect(layouts.at(-1)).not.toBe(four);
    const changed = layouts.at(-1);
    rerender(<Harness ratios={[1, 2, 1, 4]} gap={8} onSnapshot={onSnapshot} />);
    expect(layouts.at(-1)).not.toBe(changed);
  });

  it('cleans up observers, listeners and pending frames on unmount', () => {
    const { el, unmount } = mount({ ratios: [1, 2, 1] });
    const cancel = jest.spyOn(window, 'cancelAnimationFrame');
    el.dispatchEvent(new Event('scroll'));
    unmount();
    expect(ro.count).toBe(0);
    expect(cancel).toHaveBeenCalled();
  });
});
