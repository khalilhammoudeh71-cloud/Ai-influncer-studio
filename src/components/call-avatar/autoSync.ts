import { speechLeadIn } from './voiceDelay';
import { LipSyncCheck } from './lipSync';
import { observeAudio } from './previewAudio';
import { previewTiming } from './previewTiming';
import type { startVideo } from './liveVideo';
import { MouthStart } from './mouthStart';
import { playbackDelay } from './voiceDelaySetting';

// Only inspect the incoming performer. Rebind after interruptions replace
// the delay node. Never read the user's microphone or retain call media.
export function followSpeech(
  video: HTMLVideoElement, session: ReturnType<typeof startVideo>,
  update: (ms: number | undefined) => void,
) {
  let stopped = false;
  let probe: Awaited<ReturnType<typeof previewTiming>>;
  let observer: ReturnType<typeof observeAudio> | undefined;
  let connected: AudioNode | undefined;
  let interval: number | undefined;
  let sync: LipSyncCheck;
  let stalls = session.stalls;
  function adjust(ms: number) {
    session.adjust(ms);
    update(session.delay());
  }
  const gate = new MouthStart(ms => {
    // A temporary hold while waiting for the first frame is not a manual
    // calibration value. Keep the last usable offset on the controls.
    if (gate.waiting) session.adjust(ms);
    else adjust(ms);
  }, ms => sync?.settleOpening(ms));
  const stop = () => {
    stopped = true;
    session.onReply(undefined);
    gate.cancel();
    window.clearInterval(interval);
    observer?.close();
    probe?.close();
  };
  function sample() {
    const path = session.path();
    if (stopped || !path) return;
    if (connected !== path.input) {
      if (gate.waiting) {
        gate.cancel();
        adjust(playbackDelay());
      }
      observer?.close();
      connected = path.input;
      sync = new LipSyncCheck({ leadIn: speechLeadIn, measuredLeadIn: 0, current: session.delay, apply: ms => { if (!gate.waiting) adjust(ms); } });
      observer = observeAudio(path.input, path.output, (time, rms) => {
        if (stalls !== session.stalls) {
          stalls = session.stalls;
          sync.afterStall();
        }
        gate.sample(performance.now(), rms, time);
        if (session.stalled) return;
        sync.level(time, rms);
      });
    }
    observer?.sample();
  }
  void previewTiming(video, (time, opening, queuedMs) => {
    session.measuredMouth(time, opening);
    gate.frame(time, opening);
    sync?.opening(time, opening, queuedMs);
  }, () => gate.waiting).then(tracker => {
    if (stopped) return tracker?.close();
    if (!tracker) throw Error('Video tracking unavailable');
    probe = tracker;
    sample();
    session.onReply(() => {
      if (stopped || gate.waiting) return;
      gate.arm(performance.now());
      if (gate.waiting) sync?.beginReply();
    });
    tracker.start();
    interval = window.setInterval(sample, 24);
  }).catch(() => {
    if (!stopped) update(undefined);
    stop();
  });
  return stop;
}
