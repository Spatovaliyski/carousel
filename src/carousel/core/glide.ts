export interface GlideOptions {
  readonly read: () => number;
  readonly write: (position: number) => void;
  readonly onRest: () => void;
  readonly requestFrame?: (callback: FrameRequestCallback) => number;
  readonly cancelFrame?: (id: number) => void;
}

const FIRST_FRAME_MS = 16;
const MIN_SPEED = 120;

export function createGlide({
  read,
  write,
  onRest,
  requestFrame = (cb) => requestAnimationFrame(cb),
  cancelFrame = (id) => {
    cancelAnimationFrame(id);
  },
}: GlideOptions) {
  let target: number | null = null;
  let tau = 0.1;
  let current = 0;
  let last: number | null = null;
  let frame = 0;

  const step = (time: number) => {
    frame = 0;
    const goal = target!;
    const dt = (last === null ? FIRST_FRAME_MS : time - last) / 1000;
    last = time;
    const remaining = goal - current;
    const eased = Math.abs(remaining) * (1 - Math.exp(-dt / tau));
    const distance = Math.max(eased, MIN_SPEED * dt);
    current = distance >= Math.abs(remaining) ? goal : current + Math.sign(remaining) * distance;
    // Position is tracked here, not read back: browsers may round scroll offsets to whole pixels.
    write(current);
    if (current === goal) {
      target = null;
      onRest();
      return;
    }
    frame = requestFrame(step);
  };

  return {
    to(next: number, seconds: number): void {
      if (target === null) {
        current = read();
        last = null;
      }
      target = next;
      tau = seconds;
      if (frame === 0) frame = requestFrame(step);
    },

    stop(): void {
      cancelFrame(frame);
      frame = 0;
      target = null;
    },

    get active(): boolean {
      return target !== null;
    },

    get target(): number | null {
      return target;
    },
  };
}

export type Glide = ReturnType<typeof createGlide>;
