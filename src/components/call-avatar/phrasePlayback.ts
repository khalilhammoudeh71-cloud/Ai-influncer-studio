import { PhraseSync } from './phraseSync';
import { observeAudio } from './previewAudio';
import { previewTiming } from './previewTiming';
import { trackedResult } from './liveTimingCheck';
import type { Sample } from './lipSync';
import type { delayPicture } from './pictureDelay';

type SpeakerPath = { input: AudioNode; output: AudioNode };

// Measure the unshifted performer, never the microphone or delayed canvas.
// A silent analysis branch emphasises voiced syllables. It has no connection
// to the speakers, and changing the picture never re-routes the sound.
function speechMeter(path: SpeakerPath, level: (at: number, rms: number) => void) {
  const { input, output } = path;
  const high = input.context.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 350;
  const low = input.context.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 3000;
  high.connect(low);
  const meter = observeAudio(low, output, level);
  input.connect(high);
  return {
    input, sample: meter.sample,
    close() {
      try { input.disconnect(high); } catch { /* Speaker interrupted. */ }
      high.disconnect();
      low.disconnect();
      meter.close();
    },
  };
}

export function followPhrases(
  video: HTMLVideoElement, picture: ReturnType<typeof delayPicture>,
  path: () => SpeakerPath | undefined,
  { onDelay, onMouth, stalled, check }: {
    onDelay?: (ms: number) => void;
    onMouth?: (at: number, opening: number) => void;
    stalled?: () => boolean;
    check?: boolean;
  },
) {
  const sync = new PhraseSync();
  const controller = new AbortController();
  let timer: number | undefined;
  let meter: ReturnType<typeof speechMeter> | undefined;
  let lastFrame = -Infinity, lastReport = -Infinity;
  let failed = false, matched = false;
  // Explicit preview checks measure the picture that was actually painted.
  // Exclude held, dropped or pre-interruption frames from the result.
  const sound: Sample[] = [], lips: Sample[] = [];
  let since = -Infinity;
  function collect(samples: Sample[], time: number, value: number) {
    if (!check) return;
    samples.push([time, value]);
    since = Math.max(since, time - 10000);
    while (samples.length && samples[0][0] < since) samples.shift();
  }

  function reset() {
    sync.reset();
    lastFrame = -Infinity;
    meter?.close();
    meter = undefined;
    // Stop moving toward a target from an interrupted reply.
    picture.easeTo(picture.applied());
  }
  function close() {
    controller.abort();
    window.clearInterval(timer);
    reset();
  }
  function unavailable() {
    if (controller.signal.aborted) return;
    failed = true;
    close();
  }
  function sample() {
    const current = path();
    if (!current || stalled?.() || performance.now() - lastFrame > 250) {
      if (meter) reset();
      return;
    }
    if (meter?.input !== current.input) {
      if (meter) reset();
      // Start a new window on resume, preserving the last full one at EOF.
      since = performance.now();
      try {
        meter = speechMeter(current, (time, value) => {
          collect(sound, time, value);
          const target = sync.level(time, value);
          if (target === undefined) return;
          matched = true;
          picture.easeTo(target);
          if (time - lastReport >= 200) {
            onDelay?.(-picture.applied());
            lastReport = time;
          }
        });
      } catch { unavailable(); return; }
    }
    meter.sample();
  }
  void previewTiming(video, (time, aperture) => {
    lastFrame = time;
    collect(lips, time, aperture);
    sync.opening(time, aperture);
    onMouth?.(time, aperture);
  }, undefined, controller.signal, undefined, true).then(tracker => {
    if (controller.signal.aborted) return;
    if (!tracker) return unavailable();
    tracker.start();
    timer = window.setInterval(sample, 16);
  }).catch(unavailable);
  return {
    close, reset,
    active: () => !!meter,
    result: () => check ? {
      message: trackedResult(sound, lips, -picture.applied(), since, picture.paintedAt),
    } : undefined,
    report: () => (matched ? 'Phrase sync' : 'No phrase match') + ' · ' + picture.report(),
    status: () => failed || !picture.applied() ? 'Tracking unavailable'
      : !meter ? 'Waiting for lip movement' : matched ? 'Following speech' : 'Listening for speech',
  };
}
