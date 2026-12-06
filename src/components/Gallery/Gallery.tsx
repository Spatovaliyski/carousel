import type { Ref } from 'react';
import { CarouselImage, InfiniteCarousel, type CarouselDebug, type ItemMeta } from '../../carousel';
import { formatIndex, ratioLabel } from '../../utils/format';
import { picsumSrc } from '../../services/picsum';
import type { Photo } from '../../utils/dataset';
import styles from './Gallery.module.scss';

export interface GalleryProps {
  readonly photos: readonly Photo[];
  readonly debugRef: Ref<CarouselDebug>;
}

const keyOf = (photo: Photo) => photo.key;
const ratioOf = (photo: Photo) => photo.width / photo.height;

function renderPhoto(photo: Photo, meta: ItemMeta) {
  return (
    <figure className={styles.photo}>
      <CarouselImage
        src={meta.src!}
        alt={`Photo by ${photo.author}`}
        width={meta.size.width}
        height={meta.size.height}
        visible={meta.visible}
        priority={meta.visible}
      />
      <figcaption className={styles.caption}>
        <span className={styles.index}>{formatIndex(meta.index)}</span>
        <span className={styles.ratio}>{ratioLabel(photo.width, photo.height)}</span>
      </figcaption>
    </figure>
  );
}

export function Gallery({ photos, debugRef }: GalleryProps) {
  return (
    <InfiniteCarousel
      items={photos}
      getKey={keyOf}
      getAspectRatio={ratioOf}
      getImageSrc={picsumSrc}
      renderItem={renderPhoto}
      gap={12}
      debugRef={debugRef}
      className={styles.gallery!}
      aria-label="Photo gallery"
    />
  );
}
