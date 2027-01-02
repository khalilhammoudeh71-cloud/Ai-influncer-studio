type Receiver = Pick<RTCRtpReceiver, 'getStats' | 'jitterBufferTarget'>;
type Inbound = RTCInboundRtpStreamStats;

async function read(receiver: Receiver, kind: 'audio' | 'video') {
  const report = await receiver.getStats();
  let stream: Inbound | undefined;
  report.forEach(stat => {
    if (stat.type === 'inbound-rtp' && stat.kind === kind) stream = stat;
  });
  return stream;
}

// WebRTC counters are cumulative. Measure only the last sampling interval.
function interval(before?: Inbound, after?: Inbound) {
  if (!before || !after || before.ssrc !== after.ssrc) return;
  const emitted = Number(after.jitterBufferEmittedCount) - Number(before.jitterBufferEmittedCount);
  const delay = Number(after.jitterBufferDelay) - Number(before.jitterBufferDelay);
  const ms = Math.round(1000 * delay / emitted);
  if (!(emitted > 0) || !Number.isFinite(ms) || ms < 0) return;
  const healthy = Number(after.jitter) <= .025 && Number(after.packetsLost) === before.packetsLost &&
    after.concealedSamples === before.concealedSamples && after.framesDropped === before.framesDropped;
  return { ms, healthy };
}

// This is a hint for a synchronized WebRTC pair. It never changes Studio's
// voice or picture offsets. Only try it once, on a consistently clean route
// where BOTH receivers are holding at least four packets' worth of media.
export function receiveBuffer(audio: Receiver, video: Receiver, quick: boolean, idle: () => boolean) {
  let previous: [Inbound | undefined, Inbound | undefined] = [undefined, undefined];
  let last: { audioMs: number; videoMs: number } | undefined;
  let busy = false, closed = false, eligible = quick, applied = false, clean = 0;
  function restore() {
    eligible = false;
    if (!applied) return;
    for (const track of [audio, video]) {
      try {
        if (track.jitterBufferTarget === 20) track.jitterBufferTarget = null;
      } catch { /* The receiver may already be gone. */ }
    }
    applied = false;
  }
  return {
    stats: () => last,
    stall: restore,
    close() { closed = true; restore(); },
    async sample() {
      if (closed || busy) return;
      busy = true;
      try {
        const next = await Promise.all([read(audio, 'audio'), read(video, 'video')]);
        if (closed) return;
        const a = interval(previous[0], next[0]), v = interval(previous[1], next[1]);
        previous = next;
        last = a && v ? { audioMs: a.ms, videoMs: v.ms } : undefined;
        if (!a?.healthy || !v?.healthy) {
          clean = 0;
          if (applied) restore();
          return;
        }
        if (!eligible) return;
        clean = Math.min(a.ms, v.ms) >= 80 ? clean + 1 : 0;
        if (clean < 2 || !idle() || audio.jitterBufferTarget !== null || video.jitterBufferTarget !== null) return;
        eligible = false;
        applied = true;
        audio.jitterBufferTarget = 20;
        video.jitterBufferTarget = 20;
        if (audio.jitterBufferTarget !== 20 || video.jitterBufferTarget !== 20) restore();
      } catch {
        last = undefined;
        restore();
        closed = true;
      } finally {
        busy = false;
      }
    },
  };
}
