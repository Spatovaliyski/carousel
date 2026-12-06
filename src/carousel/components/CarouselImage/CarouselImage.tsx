import { useContext, useEffect, useRef, useState } from 'react';
import type { ClaimOutcome } from '../../core/ImagePrefetcher';
import { MetricsContext } from '../../context/MetricsContext';
import styles from './CarouselImage.module.scss';

export interface CarouselImageProps {
  readonly src: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
  readonly visible?: boolean;
  readonly priority?: boolean;
}

type Phase = 'loading' | 'loaded' | 'waiting' | 'failed';
interface Status {
  readonly src: string;
  readonly attempt: number;
  readonly phase: Phase;
}

const MAX_RETRIES = 2;
const BASE_DELAY_MS = 500;

export function CarouselImage({ src, alt, width, height, visible = true, priority = false }: CarouselImageProps) {
  const reporter = useContext(MetricsContext);
  const [status, setStatus] = useState<Status>({ src, attempt: 0, phase: 'loading' });
  const visibleSince = useRef<number | null>(null);
  const reported = useRef(false);

  if (status.src !== src) setStatus({ src, attempt: 0, phase: 'loading' });

  // Hit or miss is judged when a tile first becomes visible, not when it mounts in the overscan.
  const claimed = useRef<string | null>(null);
  const outcome = useRef<ClaimOutcome>('cold');
  useEffect(() => {
    if (!reporter || !visible || claimed.current === src) return;
    claimed.current = src;
    outcome.current = reporter.claim(src);
  }, [reporter, src, visible]);

  useEffect(() => {
    if (status.phase !== 'waiting') return;
    const delay = BASE_DELAY_MS * 2 ** status.attempt * (0.5 + Math.random());
    const timer = setTimeout(() => {
      setStatus((s) => ({ ...s, attempt: s.attempt + 1, phase: 'loading' }));
    }, delay);
    return () => {
      clearTimeout(timer);
    };
  }, [status]);

  const loaded = status.phase === 'loaded';
  useEffect(() => {
    if (!reporter || !visible || reported.current) return;
    if (loaded) {
      reported.current = true;
      reporter.recordBlank(visibleSince.current === null ? 0 : reporter.now() - visibleSince.current, outcome.current);
    } else {
      visibleSince.current ??= reporter.now();
    }
  }, [reporter, visible, loaded]);

  if (status.phase === 'failed') {
    return (
      <div className={styles.error} role="img" aria-label={alt}>
        Image unavailable
      </div>
    );
  }
  if (status.phase === 'waiting') return <div className={styles.placeholder} aria-hidden="true" />;

  return (
    <img
      key={status.attempt}
      className={styles.image}
      src={src}
      alt={alt}
      width={Math.round(width)}
      height={Math.round(height)}
      decoding="async"
      fetchPriority={priority ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      draggable={false}
      onLoad={() => {
        setStatus((s) => ({ ...s, phase: 'loaded' }));
      }}
      onError={() => {
        setStatus((s) => ({ ...s, phase: s.attempt >= MAX_RETRIES ? 'failed' : 'waiting' }));
      }}
    />
  );
}
