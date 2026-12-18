// Ten-millisecond RMS windows. Delay by four windows to keep initial consonants
// while rejecting isolated clicks. Never send audio samples to the UI thread.
export const nearMicProcessor = `
class NearMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = Math.round(sampleRate / 100);
    this.ring = new Float32Array(this.size * 4);
    this.pos = this.energy = this.count = this.attack = this.hold = this.run = 0;
    this.gain = 0;
    this.floor = 0.007;
    this.port.onmessage = () => {
      this.ring.fill(0);
      this.floor = 0.007;
      this.pos = this.energy = this.count = this.attack = this.hold = this.run = this.gain = 0;
    };
  }
  process(inputs, outputs) {
    const input = inputs[0]?.[0], out = outputs[0][0];
    for (let i=0; i<out.length; i++) {
      const x = input?.[i] || 0;
      this.energy += x*x;
      if (++this.count === this.size) {
        const level = Math.sqrt(this.energy / this.size);
        this.energy = this.count = 0;
        // Learn only between phrases. Follow falling noise faster than
        // rising noise so a caller does not have to shout after a change.
        const threshold = Math.min(0.038, Math.max(0.018, this.floor * 2.6));
        if (!this.hold && level < threshold) {
          this.floor += (level - this.floor) * (level < this.floor ? 0.08 : 0.025);
        }
        this.attack = level >= threshold ? this.attack + 1 : 0;
        if (this.attack >= 3 || (this.hold && level >= threshold * 0.58)) this.hold = 24;
        else if (this.hold) this.hold--;
        this.run = this.hold ? this.run + 1 : 0;
        if (this.run === 7) this.port.postMessage('near');
        if (!this.run && this.gain > 0.9) this.port.postMessage('quiet');
      }
      this.gain += ((this.hold ? 1 : 0) - this.gain) * 0.03;
      out[i] = this.ring[this.pos] * this.gain;
      this.ring[this.pos] = x;
      this.pos = (this.pos + 1) % this.ring.length;
    }
    return true;
  }
}
registerProcessor('near-mic', NearMic);`;

const rawInputs = new WeakMap<MediaStream, () => void>();
export function muteInput(stream: MediaStream | null | undefined, muted: boolean) {
  if (!stream) return;
  stream.getAudioTracks().forEach(track => { track.enabled = !muted; });
  rawInputs.get(stream)?.();
}

export async function nearMic(signal: AbortSignal, onSpeech?: (active: boolean) => void) {
  const context = new AudioContext();
  let raw: MediaStream | undefined, output: MediaStream | undefined;
  const close = () => {
    raw?.getTracks().forEach(t => t.stop());
    output?.getTracks().forEach(t => t.stop());
    if (context.state !== 'closed') void context.close();
  };
  signal.addEventListener('abort', close, {once:true});
  const url = URL.createObjectURL(new Blob([nearMicProcessor], {type:'application/javascript'}));
  try {
    signal.throwIfAborted();
    await context.resume();
    await context.audioWorklet.addModule(url);
    signal.throwIfAborted();
    raw = await navigator.mediaDevices.getUserMedia({audio:{
      echoCancellation:true, noiseSuppression:true, autoGainControl:false, channelCount:1
    }});
    signal.throwIfAborted();
    const node = new AudioWorkletNode(context, 'near-mic', {outputChannelCount:[1]});
    const sink = context.createMediaStreamDestination();
    output = sink.stream;
    rawInputs.set(output, () => {
      raw?.getAudioTracks().forEach(track => { track.enabled = !!output?.getAudioTracks()[0]?.enabled; });
      node.port.postMessage('reset');
    });
    node.port.onmessage = ({data}) => {
      if (!signal.aborted && output?.getAudioTracks()[0]?.enabled) onSpeech?.(data === 'near');
    };
    node.onprocessorerror = () => raw?.getTracks().forEach(t => t.stop());
    context.createMediaStreamSource(raw).connect(node).connect(sink);
    return output;
  } catch (error) {
    signal.removeEventListener('abort', close);
    close();
    throw error;
  } finally { URL.revokeObjectURL(url); }
}
