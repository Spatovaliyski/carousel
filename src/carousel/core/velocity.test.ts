import { releaseVelocity } from './velocity';

describe('releaseVelocity', () => {
  it('is zero without movement to measure', () => {
    expect(releaseVelocity([], 100)).toBe(0);
    expect(releaseVelocity([{ t: 90, x: 10 }], 100)).toBe(0);
    expect(
      releaseVelocity(
        [
          { t: 90, x: 10 },
          { t: 90, x: 30 },
        ],
        100,
      ),
    ).toBe(0);
  });

  it('is zero when the pointer was held still before release', () => {
    expect(
      releaseVelocity(
        [
          { t: 0, x: 0 },
          { t: 16, x: 50 },
        ],
        100,
      ),
    ).toBe(0);
  });

  it('measures px/s over the last 100 ms only', () => {
    const samples = [
      { t: 0, x: 0 },
      { t: 100, x: 500 },
      { t: 150, x: 500 },
      { t: 200, x: 450 },
    ];
    expect(releaseVelocity(samples, 210)).toBe(-1000);
  });
});
