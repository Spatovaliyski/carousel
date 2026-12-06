import { act, fireEvent, render, screen } from '@testing-library/react';
import { CarouselImage } from './CarouselImage';
import { MetricsContext } from '../../context/MetricsContext';
import type { TileReporter } from '../../core/metrics';

const props = { src: 'https://img/1/640/427', alt: 'Photo 1', width: 300.4, height: 200.6 };

function reporter(start = 0) {
  let now = start;
  const value: TileReporter & { advance(ms: number): void } = {
    now: () => now,
    claim: jest.fn(() => 'miss' as const),
    recordBlank: jest.fn(),
    advance(ms) {
      now += ms;
    },
  };
  return value;
}

describe('CarouselImage', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Math, 'random').mockReturnValue(0.5);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('renders the exact URL it is given, with intrinsic size and async decoding', () => {
    render(<CarouselImage {...props} />);
    const img = screen.getByRole('img', { name: 'Photo 1' });
    expect(img).toHaveAttribute('src', props.src);
    expect(img).toHaveAttribute('width', '300');
    expect(img).toHaveAttribute('height', '201');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).toHaveAttribute('fetchpriority', 'auto');
    expect(img).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(img).toHaveAttribute('draggable', 'false');
  });

  it('asks for high priority when told to', () => {
    render(<CarouselImage {...props} priority />);
    expect(screen.getByRole('img')).toHaveAttribute('fetchpriority', 'high');
  });

  it('retries twice with exponential backoff, then shows an error tile', () => {
    render(<CarouselImage {...props} />);
    fireEvent.error(screen.getByRole('img'));
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(499);
    });
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(1);
    });
    fireEvent.error(screen.getByRole('img'));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    fireEvent.error(screen.getByRole('img'));
    expect(screen.getByRole('img', { name: 'Photo 1' })).toHaveTextContent('Image unavailable');
  });

  it('recovers when a retry succeeds', () => {
    render(<CarouselImage {...props} />);
    fireEvent.error(screen.getByRole('img'));
    act(() => {
      jest.advanceTimersByTime(500);
    });
    fireEvent.load(screen.getByRole('img'));
    expect(screen.getByRole('img')).toHaveAttribute('src', props.src);
  });

  it('cancels a pending retry on unmount', () => {
    const { unmount } = render(<CarouselImage {...props} />);
    fireEvent.error(screen.getByRole('img'));
    unmount();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('starts over when the src changes', () => {
    const { rerender } = render(<CarouselImage {...props} />);
    fireEvent.error(screen.getByRole('img'));
    rerender(<CarouselImage {...props} src="https://img/1/960/640" />);
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://img/1/960/640');
  });

  describe('inside a carousel', () => {
    const renderIn = (value: TileReporter, visible: boolean, src = props.src) => (
      <MetricsContext.Provider value={value}>
        <CarouselImage {...props} src={src} visible={visible} />
      </MetricsContext.Provider>
    );

    it('claims its URL from the prefetcher when it first becomes visible, once', () => {
      const metrics = reporter();
      const { rerender } = render(renderIn(metrics, false));
      expect(metrics.claim).not.toHaveBeenCalled();
      rerender(renderIn(metrics, true));
      rerender(renderIn(metrics, false));
      rerender(renderIn(metrics, true));
      expect(metrics.claim).toHaveBeenCalledTimes(1);
      expect(metrics.claim).toHaveBeenCalledWith(props.src);
    });

    it('claims again when a visible tile switches to a new URL', () => {
      const metrics = reporter();
      const { rerender } = render(renderIn(metrics, true));
      rerender(renderIn(metrics, true, 'https://img/1/960/640'));
      expect(metrics.claim).toHaveBeenLastCalledWith('https://img/1/960/640');
      expect(metrics.claim).toHaveBeenCalledTimes(2);
    });

    it('records how long it was visible without an image', () => {
      const metrics = reporter(1000);
      render(renderIn(metrics, true));
      metrics.advance(64);
      fireEvent.load(screen.getByRole('img'));
      expect(metrics.recordBlank).toHaveBeenCalledWith(64, 'miss');
    });

    it('records zero when the image was ready before the tile became visible', () => {
      const metrics = reporter();
      const { rerender } = render(renderIn(metrics, false));
      fireEvent.load(screen.getByRole('img'));
      expect(metrics.recordBlank).not.toHaveBeenCalled();
      rerender(renderIn(metrics, true));
      expect(metrics.recordBlank).toHaveBeenCalledWith(0, 'miss');
    });

    it('measures from the first time it became visible, and reports only once', () => {
      const metrics = reporter();
      const { rerender } = render(renderIn(metrics, true));
      metrics.advance(10);
      rerender(renderIn(metrics, false));
      rerender(renderIn(metrics, true));
      metrics.advance(30);
      fireEvent.load(screen.getByRole('img'));
      rerender(renderIn(metrics, false));
      rerender(renderIn(metrics, true));
      expect(metrics.recordBlank).toHaveBeenCalledTimes(1);
      expect(metrics.recordBlank).toHaveBeenCalledWith(40, 'miss');
    });
  });
});
