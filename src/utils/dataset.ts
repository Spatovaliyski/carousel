import type { PicsumImage } from '../services/picsum';

export const DATASET_SIZES = [12, 1000, 10000] as const;
export type DatasetSize = (typeof DATASET_SIZES)[number];

export interface Photo extends PicsumImage {
  readonly key: string;
}

export function expandDataset(images: readonly PicsumImage[], size: number): Photo[] {
  if (images.length === 0) return [];
  return Array.from({ length: size }, (_, i) => {
    const image = images[i % images.length]!;
    const cycle = Math.floor(i / images.length);
    return { ...image, key: cycle === 0 ? image.id : `${image.id}~${cycle}` };
  });
}
