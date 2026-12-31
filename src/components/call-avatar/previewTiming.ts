import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

// Optional local diagnostic for the fixed greeting. Keep only timing and
// relative aperture values, never the audio, images or landmark coordinates.
export class GreetingTiming {
  sound?: number;
  private baseline: number[] = [];
  private candidate?: number;
  private movement?: number;

  sample(time: number, aperture: number) {
    if (this.movement !== undefined || !Number.isFinite(aperture)) return;
    if (this.baseline.length < 3) {
      if (this.sound === undefined) this.baseline.push(aperture);
      return;
    }
    // Require a change of at least 5% of mouth width on two consecutive
    // frames. Ignore isolated landmark jitter and camera translation.
    const resting = [...this.baseline].sort((a, b) => a - b)[1];
    if (Math.abs(aperture - resting) < 0.05) this.candidate = undefined;
    else if (this.candidate === undefined || time - this.candidate > 150) this.candidate = time;
    else this.movement = this.candidate;
  }

  result() {
    if (this.sound === undefined || this.movement === undefined) return 'Mouth timing unavailable';
    const delta = this.movement - this.sound;
    const ms = Math.round(Math.abs(delta) / 10) * 10;
    return ms === 0 ? 'Mouth and sound started together (estimated)'
      : 'First mouth movement ~' + ms + ' ms ' + (delta < 0 ? 'before' : 'after') + ' sound';
  }
}

// A short opening syllable can last just two frames at 25–30 fps. Keep
// both while waiting for speech, then reduce the cost of landmark tracking.
export function shouldSampleFrame(last: number, time: number, waiting: boolean) {
  return time > last && (waiting || time - last >= 42);
}

export async function previewTiming(
  video: HTMLVideoElement,
  onMouth?: (time: number, aperture: number, queuedMs?: number) => void,
  waiting?: () => boolean,
) {
  if (typeof video.requestVideoFrameCallback !== 'function') return;
  const runtime = await FilesetResolver.forVisionTasks('/skin/runtime');
  const model = await FaceLandmarker.createFromOptions(runtime, {
    baseOptions: { modelAssetPath: '/skin/face_landmarker.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numFaces: 1,
  });
  const timing = new GreetingTiming();
  let handle: number | undefined;
  let lastFrame = -Infinity;
  const frame: VideoFrameRequestCallback = (_, { expectedDisplayTime: time, receiveTime }) => {
    try {
      // The browser can coalesce frames at one display deadline. The detector
      // requires strictly increasing timestamps, even when decoding catches up.
      if (!shouldSampleFrame(lastFrame, time, !onMouth || !!waiting?.())) {
        handle = video.requestVideoFrameCallback(frame);
        return;
      }
      lastFrame = time;
      const points = model.detectForVideo(video, time).faceLandmarks[0];
      if (points) {
        const distance = (a: number, b: number) => Math.hypot(
          (points[a].x - points[b].x) * video.videoWidth,
          (points[a].y - points[b].y) * video.videoHeight,
        );
        const aperture = distance(13, 14) / distance(61, 291);
        timing.sample(time, aperture);
        if (Number.isFinite(aperture)) onMouth?.(time, aperture, receiveTime === undefined ? undefined : time - receiveTime);
      }
      if (onMouth || timing.sound === undefined || time < timing.sound + 1200)
        handle = video.requestVideoFrameCallback(frame);
    } catch {
      // Diagnostics must not interrupt the preview.
    }
  };
  return {
    timing,
    start() { handle = video.requestVideoFrameCallback(frame); },
    close() {
      if (handle !== undefined) video.cancelVideoFrameCallback(handle);
      model.close();
    },
  };
}
