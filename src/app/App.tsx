import { useMemo, useRef, useState } from 'react';
import type { CarouselDebug } from '../carousel';
import { formatCount } from '../utils/format';
import { Gallery } from '../components/Gallery/Gallery';
import { Stats } from '../components/Stats/Stats';
import { usePhotos } from '../hooks/usePhotos';
import { DATASET_SIZES, expandDataset, type DatasetSize } from '../utils/dataset';
import styles from './App.module.scss';

export function App() {
  const { images, status, complete, retry } = usePhotos();
  const [size, setSize] = useState<DatasetSize>(1000);
  const debugRef = useRef<CarouselDebug>(null);

  // Wait for enough photos, then freeze the list: in a loop, a list that keeps growing
  // would swap the slides to the left of #0001 while they are on screen.
  const ready = complete || images.length >= size;
  const photos = useMemo(() => (ready ? expandDataset(images, size) : []), [images, size, ready]);

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <div className={styles.intro}>
          <p className={styles.eyebrow}>Infinite carousel</p>
          <h1 className={styles.title}>Every photo at its true shape.</h1>
          <p className={styles.lede}>
            Drag, swipe, scroll or use the arrow keys. Heights match, widths follow each photo, and the row never ends.
          </p>
        </div>
        <div className={styles.sizes} role="group" aria-label="Number of photos">
          {DATASET_SIZES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={value === size}
              onClick={() => {
                setSize(value);
              }}
            >
              {formatCount(value)}
            </button>
          ))}
        </div>
      </header>

      <main className={styles.main}>
        {status === 'error' ? (
          <div role="alert" className={styles.state}>
            Photos could not be loaded.{' '}
            <button type="button" onClick={retry}>
              Try again
            </button>
          </div>
        ) : !ready ? (
          <p role="status" className={styles.state}>
            Loading photos…
          </p>
        ) : (
          <>
            <Gallery photos={photos} debugRef={debugRef} />
            <Stats debugRef={debugRef} />
          </>
        )}
      </main>
    </div>
  );
}
