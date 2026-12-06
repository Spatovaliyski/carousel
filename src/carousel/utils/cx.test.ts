import { cx } from './cx';

describe('cx', () => {
  it('joins class names, skipping missing ones', () => {
    expect(cx('a', undefined, '', 'b')).toBe('a b');
  });
});
