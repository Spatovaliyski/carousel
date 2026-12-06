import { useEffect, useState, type RefObject } from 'react';
import type { CarouselDebug, CarouselStats } from '../../carousel';
import { formatCount, formatIndex, formatMs, formatPercent } from '../../utils/format';
import styles from './Stats.module.scss';

export interface StatsProps {
  readonly debugRef: RefObject<CarouselDebug | null>;
}

const REFRESH_MS = 250;

interface Row {
  readonly label: string;
  readonly value: string;
  readonly note: string;
}

function rows(stats: CarouselStats): Row[] {
  const { prefetch } = stats;
  const judged = prefetch.hits + prefetch.misses;
  const range =
    stats.firstVisible === null || stats.lastVisible === null
      ? '-'
      : `${formatIndex(stats.firstVisible)}–${formatIndex(stats.lastVisible)}`;
  return [
    {
      label: 'In view',
      value: `${range} of ${formatCount(stats.items)}`,
      note: 'The photos on screen right now, by their position in the list.',
    },
    {
      label: 'Tiles in the DOM',
      value: String(stats.mounted),
      note: 'Photos actually rendered: only those on screen or just beside it. It stays this small with 12 or 10,000 photos.',
    },
    {
      label: 'Preload hit rate',
      value: formatPercent(judged === 0 ? null : prefetch.hits / judged),
      note: 'Share of photos already downloaded and decoded when they scrolled into view. 100% means none had to load while you watched.',
    },
    {
      label: 'Blank while scrolling (p95)',
      value: formatMs(stats.blankP95Ms),
      note: '95% of photos that scrolled into view were empty for at most this long. 0 ms means none was ever empty.',
    },
    {
      label: 'First screen ready',
      value: formatMs(stats.firstScreenMs),
      note: 'How long the first photos took to show after the gallery appeared. Nothing can be preloaded before them, so they are measured apart.',
    },
    {
      label: 'Ready in memory',
      value: `${prefetch.ready} / ${prefetch.readyCap}`,
      note: 'Images downloaded and decoded in advance, ready to show instantly. Capped at 60 so memory stays flat.',
    },
    {
      label: 'Recentered',
      value: `${stats.recenters}×`,
      note: 'Times the strip jumped back to the middle of its 2,000,000 px scroll track while at rest. That is how the loop never ends; nothing moves on screen.',
    },
  ];
}

export function Stats({ debugRef }: StatsProps) {
  const [stats, setStats] = useState<CarouselStats | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setStats(debugRef.current?.getStats() ?? null);
    }, REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
  }, [debugRef]);

  if (stats === null) return null;
  return (
    <section className={styles.stats} aria-labelledby="stats-title">
      <h2 id="stats-title" className={styles.title}>
        Live stats
      </h2>
      <dl className={styles.list}>
        {rows(stats).map(({ label, value, note }) => (
          <div key={label}>
            <dt className={styles.label}>{label}</dt>
            <dd className={styles.value}>{value}</dd>
            <dd className={styles.note}>{note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
