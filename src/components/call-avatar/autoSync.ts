import { LipSyncCheck } from './lipSync';
import { observeAudio } from './previewAudio';
import { previewTiming } from './previewTiming';
import type { startVideo } from './liveVideo';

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
  const stop = () => {
    stopped = true;
    window.clearInterval(interval);
    observer?.close();
    probe?.close();
  };
  function sample() {
    const path = session.path();
    if (stopped || !path) return;
    if (connected !== path.input) {
      observer?.close();
      connected = path.input;
      sync = new LipSyncCheck({ current: session.delay, apply: ms => {
        session.adjust(ms);
        update(session.delay());
      } });
      observer = observeAudio(path.input, path.output, sync.level);
    }
    observer?.sample();
  }
  void previewTiming(video, (time, opening) => sync?.opening(time, opening)).then(tracker => {
    if (stopped) return tracker?.close();
    if (!tracker) throw Error('Video tracking unavailable');
    probe = tracker;
    sample();
    tracker.start();
    interval = window.setInterval(sample, 24);
  }).catch(() => {
    if (!stopped) update(undefined);
    stop();
  });
  return stop;
}
