import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { CarouselImage } from '../CarouselImage/CarouselImage';
import type { CarouselDebug, InfiniteCarouselProps, ItemMeta } from '../../types';
import { InfiniteCarousel } from './InfiniteCarousel';
import { pickWidth } from '../../utils/pickWidth';
import { installImage, installMatchMedia, installResizeObserver } from '../../../test/domMocks';
import { BAND } from '../../hooks/useInfiniteCarousel';

interface Photo {
  id: string;
  width: number;
  height: number;
}

const MID = BAND / 2;
const photos = (n: number): Photo[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, width: i % 2 ? 200 : 100, height: 100 }));

const metas: ItemMeta[] = [];
const baseProps = (items: Photo[]): InfiniteCarouselProps<Photo> => ({
  items,
  getKey: (p) => p.id,
  getAspectRatio: (p) => p.width / p.height,
  renderItem: (p, meta) => {
    metas.push(meta);
    return <span data-testid="item">{p.id}</span>;
  },
  overscan: 0,
  'aria-label': 'Photos',
});

describe('InfiniteCarousel', () => {
  let ro: ReturnType<typeof installResizeObserver>;
  let media: ReturnType<typeof installMatchMedia>;
  let images: ReturnType<typeof installImage>;

  beforeEach(() => {
    ro = installResizeObserver();
    media = installMatchMedia();
    images = installImage();
    jest.useFakeTimers();
    metas.length = 0;
  });

  afterEach(() => {
    ro.restore();
    media.restore();
    images.restore();
    jest.useRealTimers();
  });

  const mount = (
    props: Partial<InfiniteCarouselProps<Photo>> = {},
    items = photos(10),
    size = { width: 1000, height: 100 },
  ) => {
    const view = render(<InfiniteCarousel {...baseProps(items)} {...props} />);
    const region = screen.getByRole('region', { name: 'Photos' });
    act(() => {
      ro.resize(region, size);
    });
    return { ...view, region };
  };
  const shown = () => screen.queryAllByTestId('item').map((el) => el.textContent);

  it('renders a labelled, focusable carousel region', () => {
    const { region } = mount();
    expect(region).toHaveAttribute('aria-roledescription', 'carousel');
    expect(region).toHaveAttribute('tabindex', '0');
    expect(region).toHaveClass('scroller');
  });

  it('renders only the tiles that fill the viewport, sized by aspect ratio, item 0 centered', () => {
    mount();
    expect(shown()).toEqual(['p7', 'p8', 'p9', 'p0', 'p1', 'p2', 'p3']);
    const slide = screen.getByRole('group', { name: '2 of 10' });
    expect(slide).toHaveAttribute('aria-roledescription', 'slide');
    expect(slide).toHaveStyle({ width: '200px', height: '100px', transform: `translate3d(${MID + 550}px, 0, 0)` });
    expect(metas.at(-1)).toEqual({
      index: 3,
      size: { width: 200, height: 100 },
      visible: true,
      duplicate: false,
      src: undefined,
    });
  });

  it('mounts 600 px beyond each edge of the viewport by default', () => {
    const { overscan: _ignored, ...props } = baseProps(photos(10));
    render(<InfiniteCarousel {...props} />);
    act(() => {
      ro.resize(screen.getByRole('region'), { width: 1000, height: 100 });
    });
    expect(metas.some((m) => !m.visible)).toBe(true);
    expect(shown().length).toBeGreaterThan(7);
  });

  it('marks tiles in the overscan as not visible', () => {
    mount({ overscan: 300 });
    const hidden = metas.filter((m) => !m.visible).map((m) => m.index);
    expect(hidden).toEqual(expect.arrayContaining([4, 5, 6]));
  });

  it('keeps tiles mounted while it recenters at rest', () => {
    const { region } = mount();
    region.scrollLeft = MID + 450;
    region.dispatchEvent(new Event('scroll'));
    act(() => {
      jest.advanceTimersByTime(16);
    });
    const node = screen.getByText('p3');
    act(() => {
      region.dispatchEvent(new Event('scrollend'));
    });
    expect(region.scrollLeft).toBe(MID);
    expect(screen.getByText('p3')).toBe(node);
  });

  it('hides repeated copies of a short list from assistive tech', () => {
    mount({}, photos(2));
    const slides = screen.getAllByRole('group', { hidden: true });
    expect(slides.filter((s) => s.getAttribute('aria-hidden') === 'true')).toHaveLength(slides.length - 2);
    expect(metas.filter((m) => m.duplicate)).not.toHaveLength(0);
  });

  it('gives each tile the exact URL the prefetcher warms', () => {
    const getImageSrc = (p: Photo, width: number) => `https://img/${p.id}/${width}`;
    act(() => {
      media.setDpr(2);
    });
    mount({ getImageSrc, prefetchAhead: 2 });
    expect(metas.find((m) => m.index === 1)!.src).toBe(`https://img/p1/${pickWidth(200, 2)}`);
    expect(images.pending.map((p) => p.src)).toContain(`https://img/p5/${pickWidth(200, 2)}`);
  });

  it('moves one slide per arrow key and lands centered', () => {
    const { region } = mount();
    act(() => {
      region.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      jest.advanceTimersByTime(2000);
    });
    expect(region.scrollLeft).toBe(MID);
    expect(screen.getByRole('group', { name: '2 of 10' })).toHaveStyle({
      transform: `translate3d(${MID + 400}px, 0, 0)`,
    });
  });

  it('survives the list shrinking between commits', () => {
    const { rerender } = mount();
    rerender(<InfiniteCarousel {...baseProps(photos(3))} />);
    expect(shown().every((id) => ['p0', 'p1', 'p2'].includes(id))).toBe(true);
  });

  it('passes className and style through', () => {
    const { region } = mount({ className: 'gallery', style: { height: 300 } });
    expect(region).toHaveClass('scroller', 'gallery');
    expect(region).toHaveStyle({ height: '300px' });
  });

  it('exposes live stats for an engineering HUD', () => {
    const debugRef = createRef<CarouselDebug>();
    render(<InfiniteCarousel {...baseProps(photos(10))} debugRef={debugRef} />);
    expect(debugRef.current!.getStats()).toMatchObject({
      items: 0,
      mounted: 0,
      firstVisible: null,
      lastVisible: null,
      loop: null,
    });

    act(() => {
      ro.resize(screen.getByRole('region'), { width: 1000, height: 100 });
    });
    expect(debugRef.current!.getStats()).toMatchObject({
      items: 10,
      mounted: 7,
      visible: 7,
      firstVisible: 7,
      lastVisible: 3,
      loop: -1,
      recenters: 0,
      direction: 1,
      blankP95Ms: null,
      blankSamples: 0,
      firstScreenMs: null,
    });
    expect(debugRef.current!.getStats().prefetch).toMatchObject({ readyCap: 60 });
  });

  it('collects blank-exposure samples from the images inside it', () => {
    const debugRef = createRef<CarouselDebug>();
    mount({
      debugRef,
      getImageSrc: (p, w) => `https://img/${p.id}/${w}`,
      renderItem: (p, meta) => (
        <CarouselImage
          src={meta.src!}
          alt={p.id}
          width={meta.size.width}
          height={meta.size.height}
          visible={meta.visible}
        />
      ),
    });
    fireEvent.load(within(screen.getAllByRole('group')[0]!).getByRole('img'));
    const stats = debugRef.current!.getStats();
    expect(stats.prefetch.cold).toBeGreaterThan(0);
    expect(stats.firstScreenMs).not.toBeNull();
    expect(stats.blankSamples).toBe(0);
  });
});
