const VELOCITY_WINDOW_MS = 100;
const STILL_MS = 50;

export interface Sample {
  readonly t: number;
  readonly x: number;
}

export function releaseVelocity(samples: readonly Sample[], now: number): number {
  const recent = samples.filter((s) => now - s.t <= VELOCITY_WINDOW_MS);
  const first = recent[0];
  const last = recent.at(-1);
  if (!first || !last || last.t <= first.t || now - last.t > STILL_MS) return 0;
  return ((last.x - first.x) / (last.t - first.t)) * 1000;
}
