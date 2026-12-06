import { onScrollEnd } from './onScrollEnd';

describe('onScrollEnd', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  describe('with native scrollend', () => {
    it('calls back on scrollend and stops after cleanup', () => {
      const el = document.createElement('div');
      const callback = jest.fn();
      const stop = onScrollEnd(el, callback, true);
      el.dispatchEvent(new Event('scrollend'));
      expect(callback).toHaveBeenCalledTimes(1);
      stop();
      el.dispatchEvent(new Event('scrollend'));
      expect(callback).toHaveBeenCalledTimes(1);
    });

    it('detects support from window by default', () => {
      const el = document.createElement('div');
      const callback = jest.fn();
      onScrollEnd(el, callback);
      el.dispatchEvent(new Event('scrollend'));
      expect(callback).toHaveBeenCalledTimes(1);
    });
  });

  describe('fallback for engines without scrollend', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    it('calls back after 150 ms without scroll events', () => {
      const el = document.createElement('div');
      const callback = jest.fn();
      onScrollEnd(el, callback, false);
      el.dispatchEvent(new Event('scroll'));
      jest.advanceTimersByTime(100);
      el.dispatchEvent(new Event('scroll'));
      jest.advanceTimersByTime(149);
      expect(callback).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      expect(callback).toHaveBeenCalledTimes(1);
    });

    it('waits while a finger is on the screen, then arms on touchend', () => {
      const el = document.createElement('div');
      const callback = jest.fn();
      onScrollEnd(el, callback, false);
      el.dispatchEvent(new Event('touchstart'));
      el.dispatchEvent(new Event('scroll'));
      jest.advanceTimersByTime(500);
      expect(callback).not.toHaveBeenCalled();
      el.dispatchEvent(new Event('touchend'));
      jest.advanceTimersByTime(150);
      expect(callback).toHaveBeenCalledTimes(1);
    });

    it('removes listeners and pending timers on cleanup', () => {
      const el = document.createElement('div');
      const callback = jest.fn();
      const stop = onScrollEnd(el, callback, false);
      el.dispatchEvent(new Event('scroll'));
      stop();
      jest.advanceTimersByTime(1000);
      el.dispatchEvent(new Event('touchend'));
      jest.advanceTimersByTime(1000);
      expect(callback).not.toHaveBeenCalled();
    });
  });
});
