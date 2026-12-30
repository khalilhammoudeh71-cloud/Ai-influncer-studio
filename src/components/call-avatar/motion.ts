export type SpeechPose = { open: number; round: number; wide: number; bite: number };
export const quiet: SpeechPose = { open: 0, round: 0, wide: 0, bite: 0 };
export const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));

// Jaw opening, lip protrusion, horizontal stretch and lower lip tuck, per Oculus viseme.
const shapes: Record<string, number[]> = {
  aa: [1, 0, 0, 0],
  E: [0.61, 0, 0.76, 0],
  I: [0.33, 0, 1, 0],
  O: [0.78, 0.88, 0, 0],
  U: [0.36, 1, 0, 0],
  PP: [0, 0, 0, 0],
  SS: [0.13, 0, 0.61, 0],
  TH: [0.22, 0, 0.32, 0.3],
  DD: [0.32, 0, 0.22, 0],
  FF: [0.14, 0, 0.28, 1],
  kk: [0.46, 0, 0.15, 0],
  nn: [0.23, 0, 0.24, 0],
  RR: [0.36, 0.48, 0, 0],
  CH: [0.2, 0.5, 0, 0],
};

export function speechPose(
  level: number,
  weights: Record<string, number>,
  low: number,
  high: number,
): SpeechPose {
  const strength = clamp((level - 0.003) * 18);
  if (!strength) return quiet;
  // A spectral estimate bridges the classifier's startup and ports that only supply FFT bins.
  let open = 0,
    round = 0,
    wide = 0,
    bite = 0,
    total = 0;
  for (const key in weights) {
    const shape = shapes[key],
      amount = weights[key];
    if (!shape || !amount) continue;
    total += amount;
    open += shape[0] * amount;
    round += shape[1] * amount;
    wide += shape[2] * amount;
    bite += shape[3] * amount;
  }
  const residual = Math.max(0, 0.55 - total);
  open += residual * (0.63 - high * 0.49);
  round += residual * low;
  wide += residual * high;
  const scale = Math.sqrt(strength) / (total + residual);
  return {
    open: clamp(open * scale),
    round: clamp(round * scale),
    wide: clamp(wide * scale),
    bite: clamp(bite * scale),
  };
}

export function easePose(last: SpeechPose, target: SpeechPose, ms: number): SpeechPose {
  const pose = { ...last };
  for (const key of Object.keys(pose) as (keyof SpeechPose)[]) {
    const t = 1 - Math.exp(-ms / (key === 'open' ? 31 : 43));
    pose[key] += (target[key] - pose[key]) * t;
  }
  return pose;
}
