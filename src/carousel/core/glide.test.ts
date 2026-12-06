import { createGlide } from './glide';

function frames() {
  let queue: { id: number; cb: FrameRequestCallback }[] = [];
  let next = 1;
  return {
    requestFrame: jest.fn((cb: FrameRequestCallback) => {
      queue.push({ id: next, cb });
      return next++;
    }),
    cancelFrame: jest.fn((id: number) => {
      queue = queue.filter((f) => f.id !== id);
    }),
    run(at: number) {
      const due = queue;
      queue = [];
      for (const f of due) f.cb(at);
    },
    get pending() {
      return queue.length;
    },
  };
}

function setup(start = 0) {
  const f = frames();
  let position = start;
  const writes: number[] = [];
  const onRest = jest.fn();
  const glide = createGlide({
    read: () => position,
    write: (p) => {
      position = p;
      writes.push(p);
    },
    onRest,
    requestFrame: f.requestFrame,
    cancelFrame: f.cancelFrame,
  });
  return { glide, f, writes, onRest, position: () => position };
}

describe('createGlide', () => {
  it('eases toward the target: a fixed share of the remaining distance per unit of time', () => {
    const { glide, f, writes } = setup();
    glide.to(1000, 0.1);
    f.run(100);
    expect(writes[0]).toBeCloseTo(1000 * (1 - Math.exp(-0.016 / 0.1)), 6);
    f.run(150);
    expect(writes[1]).toBeCloseTo(writes[0]! + (1000 - writes[0]!) * (1 - Math.exp(-0.05 / 0.1)), 6);
  });

  it('lands exactly on the target, then reports rest once', () => {
    const { glide, f, onRest, position } = setup();
    glide.to(300, 0.1);
    for (let t = 0; t < 2000 && f.pending > 0; t += 16) f.run(t);
    expect(position()).toBe(300);
    expect(onRest).toHaveBeenCalledTimes(1);
    expect(glide.active).toBe(false);
    expect(glide.target).toBeNull();
  });

  it('keeps a minimum speed, so the last pixels do not crawl', () => {
    const { glide, f, onRest, position } = setup();
    glide.to(1, 10);
    f.run(0);
    expect(position()).toBe(1);
    expect(onRest).toHaveBeenCalled();
  });

  it('moves backwards as well', () => {
    const { glide, f, position } = setup(500);
    glide.to(100, 0.1);
    f.run(0);
    expect(position()).toBeLessThan(500);
    expect(position()).toBeGreaterThan(100);
  });

  it('retargets smoothly while gliding: no jump, one frame loop', () => {
    const { glide, f, writes } = setup();
    glide.to(1000, 0.1);
    f.run(0);
    const reached = writes[0]!;
    glide.to(-1000, 0.1);
    expect(glide.target).toBe(-1000);
    expect(f.pending).toBe(1);
    f.run(16);
    expect(writes[1]).toBeLessThan(reached);
    expect(writes[1]).toBeGreaterThan(reached - 400);
  });

  it('starts from the current position when idle', () => {
    const { glide, f, writes } = setup(250);
    glide.to(250, 0.1);
    expect(glide.active).toBe(true);
    f.run(0);
    expect(writes).toEqual([250]);
    expect(glide.active).toBe(false);
  });

  it('stops without reporting rest', () => {
    const { glide, f, onRest } = setup();
    glide.to(1000, 0.1);
    glide.stop();
    expect(f.cancelFrame).toHaveBeenCalled();
    expect(f.pending).toBe(0);
    expect(glide.active).toBe(false);
    expect(onRest).not.toHaveBeenCalled();
  });

  it('uses requestAnimationFrame by default', () => {
    jest.useFakeTimers();
    let position = 0;
    const onRest = jest.fn();
    const glide = createGlide({
      read: () => position,
      write: (p) => {
        position = p;
      },
      onRest,
    });
    glide.to(50, 0.05);
    jest.advanceTimersByTime(1000);
    expect(position).toBe(50);
    expect(onRest).toHaveBeenCalledTimes(1);
    glide.to(80, 0.05);
    glide.stop();
    jest.advanceTimersByTime(1000);
    expect(position).toBe(50);
    jest.useRealTimers();
  });
});
