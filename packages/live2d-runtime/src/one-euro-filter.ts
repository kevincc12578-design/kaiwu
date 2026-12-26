export interface OneEuroOptions {
  minCutoff: number;
  beta: number;
  dCutoff: number;
}

function alpha(cutoff: number, dt: number) {
  return 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
}

/** Scalar One-Euro. Frequencies in Hz, elapsed time in seconds, beta per input unit. */
export function createOneEuroFilter({ minCutoff, beta, dCutoff }: OneEuroOptions) {
  if (![minCutoff, beta, dCutoff].every(Number.isFinite) || minCutoff <= 0 || beta < 0 || dCutoff <= 0)
    throw new RangeError('INVALID_ONE_EURO_OPTIONS');
  let raw: number | undefined, filtered = 0, velocity = 0;
  function reset(value?: number) {
    raw = value;
    filtered = value ?? 0;
    velocity = 0;
  }
  function filter(value: number, dtSec: number) {
    if (!Number.isFinite(value)) return filtered;
    if (raw === undefined) reset(value);
    else if (Number.isFinite(dtSec) && dtSec > 0) {
      velocity += alpha(dCutoff, dtSec) * ((value - raw) / dtSec - velocity);
      raw = value;
      filtered += alpha(minCutoff + beta * Math.abs(velocity), dtSec) * (value - filtered);
    }
    return filtered;
  }
  return { filter, reset };
}

// Tracker inputs are normalized. Estimate velocity in degrees, then attenuate
// sub-pixel residuals near rest without delaying a turn by another frame.
function channel(minCutoff: number, beta: number, degrees: number, noise: number) {
  const euro = createOneEuroFilter({ minCutoff, beta, dCutoff: 1 });
  let output: number | undefined;
  return {
    filter(value: number, dtSec: number): number {
      const next = euro.filter(value * degrees, dtSec) / degrees;
      if (output === undefined) return output = next;
      const delta = next - output;
      output += delta * Math.min(1, (delta / noise) ** 2);
      return output;
    },
    reset(value?: number) {
      output = value;
      euro.reset(value === undefined ? undefined : value * degrees);
    },
  };
}

/** Independent normalized axes. Optional gaze providers can feed eyeX/Y directly. */
export function createHeadTrackFilterBank() {
  const head = () => channel(1.2, .08, 30, .04);
  const eye = () => channel(2.8, .25, 15, .05);
  const axes = { headX: head(), headY: head(), headZ: head(), eyeX: eye(), eyeY: eye() };
  return {
    ...axes,
    reset(value?: number) {
      for (const axis of Object.values(axes)) axis.reset(value);
    },
  };
}
