import { gesture } from './performance.json';
import { clamp, type SpeechPose } from './motion';

// Pose and expression trajectories measured at 8 Hz from the studio's
// generated-talking demo. Only relative motion is used. Sample smoothly across
// the end of the track, with a clock paced by the current speaker's phrasing.
function track(clock: number, channel: number) {
  const n = gesture.length,
    i = Math.floor(clock),
    t = clock - i;
  const read = (di: number) => gesture[(i + di + n) % n][channel] * 0.001;
  const a = read(-1),
    b = read(0),
    c = read(1),
    d = read(2);
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
function follow(v: number, to: number, dt: number, attack: number, release = attack) {
  return v + (to - v) * (1 - Math.exp(-dt / (v < to ? attack : release)));
}

export function createExpression() {
  let last: number | undefined,
    clock = 0,
    phrase = 0,
    presence = 0,
    stress = 0,
    baseline = 0,
    smile = 0;
  let blinkAt = 0,
    lookAt = 0,
    side = 0,
    vertical = 0,
    gaze = 0,
    gazeY = 0,
    beats = 0;
  return (pose: SpeechPose, time: number, still = false) => {
    const dt = last === undefined ? 1 / 60 : clamp(time - last, 0, 0.09);
    last = time;
    const voice = pose.voice;
    // The lower face articulates individual sounds while the head, eyes and
    // brows react at syllable and phrase timescales.
    phrase = follow(phrase, clamp(voice * 3.8), dt, 0.032, 0.185);
    presence = follow(presence, phrase, dt, 0.16, 0.54);
    baseline = follow(baseline, voice, dt, 0.29);
    stress = follow(stress, clamp((voice - baseline) * 1.65), dt, 0.068, 0.21);
    smile = follow(smile, clamp(pose.wide * 0.78 + phrase * 0.12 - pose.round * 0.2), dt, 0.092, 0.22);
    clock += dt * (2.7 + 5.0 * presence + 2.3 * stress);
    if (!blinkAt) blinkAt = time + 1.62;
    if (time > blinkAt + 0.2) blinkAt = time + 2.25 + 1.12 * (1 + Math.sin(time * 3.79));
    const blinkT = time - blinkAt;
    const close =
      blinkT < 0 || blinkT > 0.196
        ? 0
        : Math.sin(Math.PI * 0.5 * (blinkT < 0.068 ? blinkT / 0.068 : (0.196 - blinkT) / 0.128)) ** 2;
    if (time >= lookAt) {
      beats++;
      side = beats % 2 ? 0 : Math.sin(beats * 4.3) * 0.048;
      vertical = beats % 2 ? 0 : Math.cos(beats * 2.81) * 0.022;
      lookAt = time + (beats % 2 ? 1.8 + 0.7 * Math.cos(beats) : 0.32 + 0.22 * Math.sin(beats));
    }
    gaze = follow(gaze, side, dt, 0.043);
    gazeY = follow(gazeY, vertical, dt, 0.06);
    const amount = still ? 0 : 0.39 + 0.53 * presence;
    const listen = still
      ? 0
      : (1 - presence) * Math.max(0, Math.sin(time * 1.23 + 0.5 * Math.sin(time * 1.6))) ** 8;
    const breath = still ? 0 : Math.sin(time * 1.53 + 0.21 * Math.sin(time * 0.72));
    return {
      yaw: amount * track(clock, 0) * 1.46,
      pitch: amount * (track(clock, 1) + 0.044 * stress) + 0.05 * listen,
      roll: amount * track(clock, 2) * 0.91,
      x: amount * track(clock, 3) * 1.12,
      y: amount * (track(clock, 4) * 1.03 + 0.027 * stress) + breath * 0.004 + 0.027 * listen,
      scale: 1 + amount * track(clock, 5) * 0.68,
      brow: amount * (track(clock, 6) * 1.62 + 0.65 * stress),
      shoulder: breath * 0.014 + amount * (track(clock, 4) * 0.24 - 0.008 * stress),
      blink: still ? 0 : close,
      gaze: still ? 0 : gaze,
      gazeY: still ? 0 : gazeY,
      speaking: clamp(phrase * 1.7 + pose.seal),
      smile: still ? 0 : smile,
    };
  };
}
