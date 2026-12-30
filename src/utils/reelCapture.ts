import { audioBufferToWavBlob } from './audioUtils';
import { getActiveStorageUserId } from './accountStorage';

// Hand off only on "Turn into video". Never put recordings in history, URLs or synchronized storage.
let handoff: { file: File; persona: string; owner: string | null } | undefined;
export function passRecording(file: File, persona: string) {
  const next = { file, persona, owner: getActiveStorageUserId() };
  handoff = next;
  setTimeout(() => {
    if (handoff === next) handoff = undefined;
  }, 60000);
}
export function incomingRecording(persona: string) {
  if (handoff?.persona === persona && handoff.owner === getActiveStorageUserId()) return handoff.file;
}
export function clearRecording(file: File) {
  if (handoff?.file === file) handoff = undefined;
}

// Recording uses a parallel, silent audio graph. Leave the live player and SDK microphone alone.
export class ReelCapture {
  private ctx = new AudioContext({ sampleRate: 24000 });
  private mic = this.ctx.createGain();
  private input = this.ctx.createGain();
  private ownMicrophone?: MediaStream;
  private worklet?: AudioWorkletNode;
  private chunks: Float32Array[] = [];
  private size = 0;
  private closed = false;
  private buses = new Map<BaseAudioContext, MediaStreamAudioDestinationNode>();
  private attached = new Set<AudioBufferSourceNode>();
  private events = new AbortController();

  constructor(
    private stop: () => void,
    private warn: (text: string) => void
  ) {}
  mute(value: boolean) {
    this.mic.gain.value = value ? 0 : 1;
  }
  private receive(stream: MediaStream, gain = this.input) {
    this.ctx.createMediaStreamSource(stream).connect(gain);
  }
  async start(mic: MediaStream | null, remote?: MediaStream) {
    const ctx = this.ctx;
    await ctx.resume();
    if (this.closed) return;
    await ctx.audioWorklet.addModule('/voice-capture.worklet.js');
    if (this.closed) return;
    if (remote) {
      this.receive(remote);
      remote.getAudioTracks()[0].addEventListener('ended', this.stop, { signal: this.events.signal });
      // The hosted SDK doesn't expose its mic. Only open this tap with the caller's consent.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (this.closed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mic = this.ownMicrophone = stream;
    }
    if (!mic?.getAudioTracks().some((t) => t.readyState === 'live'))
      throw Error('Wait for the call microphone to connect, then try again.');
    this.receive(mic, this.mic);
    this.mic.connect(this.input);
    const tap = (this.worklet = new AudioWorkletNode(ctx, 'voice-capture', {
      channelCount: 1,
      channelCountMode: 'explicit',
    }));
    const silent = ctx.createGain();
    silent.gain.value = 0;
    this.input.connect(tap).connect(silent).connect(ctx.destination);
    tap.port.onmessage = (event) => {
      if (this.closed) return;
      this.chunks.push(event.data);
      this.size += event.data.length;
      if (this.size >= ctx.sampleRate * 600) this.stop();
    };
  }
  // Studio PCM scheduling and HTML audio are separate playback paths.
  pcm(source: AudioBufferSourceNode) {
    if (this.closed || this.attached.has(source)) return;
    try {
      let bus = this.buses.get(source.context);
      if (!bus) {
        bus = (source.context as AudioContext).createMediaStreamDestination();
        this.buses.set(source.context, bus);
        this.receive(bus.stream);
      }
      source.connect(bus);
      this.attached.add(source);
      source.addEventListener('ended', () => this.attached.delete(source), {
        once: true,
        signal: this.events.signal,
      });
    } catch {
      this.warn('A reply could not be recorded. Check the audio before exporting.');
    }
  }
  player(audio: HTMLAudioElement) {
    const capture = () => {
      if (this.closed) return;
      try {
        const stream = (audio as HTMLAudioElement & { captureStream: () => MediaStream }).captureStream();
        if (!stream.getAudioTracks().length) throw Error();
        const node = this.ctx.createMediaStreamSource(stream);
        node.connect(this.input);
        const release = () => {
          this.events.signal.removeEventListener('abort', release);
          node.disconnect();
          stream.getTracks().forEach((t) => t.stop());
        };
        audio.addEventListener('pause', release, { once: true, signal: this.events.signal });
        this.events.signal.addEventListener('abort', release, { once: true });
      } catch {
        this.warn('This browser could not record the reply. Use the saved transcript or try desktop Chrome.');
      }
    };
    if (audio.paused) audio.addEventListener('playing', capture, { once: true, signal: this.events.signal });
    else capture();
  }
  finish(keep: boolean) {
    if (this.closed) return;
    this.closed = true;
    this.events.abort();
    this.ownMicrophone?.getTracks().forEach((t) => t.stop());
    for (const node of this.attached) {
      try {
        node.disconnect(this.buses.get(node.context)!);
      } catch {
        /* playback finished */
      }
    }
    for (const bus of this.buses.values()) bus.stream.getTracks().forEach((t) => t.stop());
    this.worklet?.port.close();
    void this.ctx.close().catch(() => {});
    if (!keep || !this.size) return;
    const rate = this.ctx.sampleRate;
    const out = new AudioBuffer({
      length: Math.min(this.size, rate * 600),
      sampleRate: rate,
      numberOfChannels: 1,
    });
    const samples = out.getChannelData(0);
    let cursor = 0;
    for (const chunk of this.chunks) {
      samples.set(chunk.subarray(0, samples.length - cursor), cursor);
      cursor += chunk.length;
    }
    this.chunks = [];
    if (!samples.some((v) => Math.abs(v) > 0.001)) return;
    return new File([audioBufferToWavBlob(out)], 'Studio call.wav', { type: 'audio/wav' });
  }
}
