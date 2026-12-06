import { act, render, screen } from '@testing-library/react';
import { createRef, type RefObject } from 'react';
import type { CarouselDebug, CarouselStats } from '../../carousel';
import { Stats } from './Stats';

const stats = (
  overrides: Partial<CarouselStats> = {},
  prefetch: Partial<CarouselStats['prefetch']> = {},
): CarouselStats => ({
  items: 1000,
  mounted: 16,
  visible: 4,
  firstVisible: 211,
  lastVisible: 214,
  loop: 3,
  recenters: 14,
  direction: 1,
  speed: 0,
  lookaheadPx: 1800,
  blankP95Ms: 64,
  blankSamples: 120,
  firstScreenMs: 210,
  ...overrides,
  prefetch: {
    hits: 974,
    misses: 26,
    cold: 7,
    failures: 0,
    evictedUnused: 11,
    warmed: 100,
    queued: 9,
    inFlight: 3,
    ready: 41,
    readyCap: 60,
    p90Ms: 380,
    ...prefetch,
  },
});

const debugRefWith = (read: () => CarouselStats): RefObject<CarouselDebug | null> => ({
  current: { getStats: read },
});

const value = (label: string) => screen.getByText(label).nextElementSibling;
const note = (label: string) => value(label)!.nextElementSibling;

const tick = () => {
  act(() => {
    jest.advanceTimersByTime(250);
  });
};

describe('Stats', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows the live numbers behind the preloading and virtualization', () => {
    render(<Stats debugRef={debugRefWith(() => stats())} />);
    tick();
    expect(screen.getByRole('region', { name: 'Live stats' })).toBeInTheDocument();
    expect(value('In view')).toHaveTextContent('#0212–#0215 of 1,000');
    expect(value('Tiles in the DOM')).toHaveTextContent('16');
    expect(value('Preload hit rate')).toHaveTextContent('97.4%');
    expect(value('Blank while scrolling (p95)')).toHaveTextContent('64 ms');
    expect(value('First screen ready')).toHaveTextContent('210 ms');
    expect(value('Ready in memory')).toHaveTextContent('41 / 60');
    expect(value('Recentered')).toHaveTextContent('14×');
  });

  it('explains every number in plain words', () => {
    render(<Stats debugRef={debugRefWith(() => stats())} />);
    tick();
    expect(screen.getByRole('heading', { name: 'Live stats' })).toBeInTheDocument();
    expect(note('In view')).toHaveTextContent('on screen right now');
    expect(note('Tiles in the DOM')).toHaveTextContent('with 12 or 10,000 photos');
    expect(note('Preload hit rate')).toHaveTextContent('already downloaded and decoded');
    expect(note('Blank while scrolling (p95)')).toHaveTextContent('95% of photos');
    expect(note('First screen ready')).toHaveTextContent('Nothing can be preloaded');
    expect(note('Ready in memory')).toHaveTextContent('Capped at 60');
    expect(note('Recentered')).toHaveTextContent('nothing moves on screen');
    for (const dt of screen.getAllByRole('term')) expect(value(dt.textContent)!.nextElementSibling).not.toBeNull();
  });

  it('refreshes four times a second and stops on unmount', () => {
    let recenters = 0;
    const read = jest.fn(() => stats({ recenters }));
    const { unmount } = render(<Stats debugRef={debugRefWith(read)} />);
    tick();
    expect(value('Recentered')).toHaveTextContent('0×');
    recenters = 2;
    tick();
    expect(value('Recentered')).toHaveTextContent('2×');
    unmount();
    const calls = read.mock.calls.length;
    jest.advanceTimersByTime(1000);
    expect(read).toHaveBeenCalledTimes(calls);
  });

  it('shows dashes where there is nothing to measure yet', () => {
    render(
      <Stats
        debugRef={debugRefWith(() =>
          stats(
            { firstVisible: null, lastVisible: null, blankP95Ms: null, firstScreenMs: null },
            { hits: 0, misses: 0 },
          ),
        )}
      />,
    );
    tick();
    expect(value('In view')).toHaveTextContent('- of 1,000');
    expect(value('Preload hit rate')).toHaveTextContent('-');
    expect(value('Blank while scrolling (p95)')).toHaveTextContent('-');
    expect(value('First screen ready')).toHaveTextContent('-');
  });

  it('renders nothing until the carousel is there', () => {
    const { container } = render(<Stats debugRef={createRef<CarouselDebug>()} />);
    tick();
    expect(container).toBeEmptyDOMElement();
  });
});
