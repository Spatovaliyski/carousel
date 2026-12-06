import { pickWidth, WIDTH_STEPS } from './pickWidth';

describe('pickWidth', () => {
  it.each([
    [300, 1, 320],
    [300, 2, 640],
    [160, 1, 160],
    [161, 1, 240],
  ])('a %p px tile at DPR %p requests the %p px bucket', (css, dpr, expected) => {
    expect(pickWidth(css, dpr)).toBe(expected);
  });

  it('caps the density at 2x', () => {
    expect(pickWidth(300, 3)).toBe(640);
  });

  it('never exceeds the largest bucket', () => {
    expect(pickWidth(5000, 2)).toBe(WIDTH_STEPS.at(-1));
  });
});
