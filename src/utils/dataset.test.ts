import { DATASET_SIZES, expandDataset } from './dataset';

const base = [
  { id: 'a', author: 'A', width: 3, height: 2 },
  { id: 'b', author: 'B', width: 2, height: 3 },
  { id: 'c', author: 'C', width: 1, height: 1 },
];

describe('expandDataset', () => {
  it('offers the three sizes the brief asks about', () => {
    expect(DATASET_SIZES).toEqual([12, 1000, 10000]);
  });

  it('takes the first n photos when there are enough', () => {
    expect(expandDataset(base, 2).map((p) => p.key)).toEqual(['a', 'b']);
  });

  it('repeats the list with unique keys to reach larger sizes', () => {
    const photos = expandDataset(base, 7);
    expect(photos.map((p) => p.key)).toEqual(['a', 'b', 'c', 'a~1', 'b~1', 'c~1', 'a~2']);
    expect(photos[4]).toMatchObject({ id: 'b', author: 'B', width: 2, height: 3 });
  });

  it('returns nothing when there is nothing to repeat', () => {
    expect(expandDataset([], 12)).toEqual([]);
  });
});
