import { formatCount, formatIndex, formatMs, formatPercent, ratioLabel } from './format';

describe('formatIndex', () => {
  it('pads to four digits, like the captions in the design', () => {
    expect(formatIndex(0)).toBe('#0001');
    expect(formatIndex(213)).toBe('#0214');
    expect(formatIndex(9999)).toBe('#10000');
  });
});

describe('ratioLabel', () => {
  it.each([
    [3000, 2000, '3:2'],
    [1920, 1080, '16:9'],
    [2000, 3000, '2:3'],
    [1000, 1000, '1:1'],
    [2100, 900, '21:9'],
    [5000, 3300, '3:2'],
  ])('%p × %p reads as %p', (w, h, label) => {
    expect(ratioLabel(w, h)).toBe(label);
  });

  it('falls back to a decimal for unusual shapes', () => {
    expect(ratioLabel(3700, 1000)).toBe('3.70:1');
    expect(ratioLabel(1000, 3700)).toBe('1:3.70');
  });
});

describe('number formats', () => {
  it('formats counts with thousands separators', () => {
    expect(formatCount(10000)).toBe('10,000');
  });

  it('formats percentages, or a dash without data', () => {
    expect(formatPercent(0.974)).toBe('97.4%');
    expect(formatPercent(null)).toBe('-');
  });

  it('formats milliseconds, or a dash without data', () => {
    expect(formatMs(63.6)).toBe('64 ms');
    expect(formatMs(null)).toBe('-');
  });
});
