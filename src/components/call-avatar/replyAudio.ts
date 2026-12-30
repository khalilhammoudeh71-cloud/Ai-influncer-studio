import type { HeadAudio } from '../../vendor/headaudio/headaudio.min.mjs';
import workletUrl from '../../vendor/headaudio/headworklet.min.mjs?url';
import classifierUrl from '../../vendor/headaudio/model-en-mixed.bin?url';
import { clamp, quiet, speechPose } from './motion';

export interface ReplyAudio {
  player?: HTMLAudioElement | null;
  stream?: MediaStream;
  sources?: ReadonlySet<AudioBufferSourceNode>;
  spectrum?: () => Uint8Array | undefined;
}

type Capturable = HTMLAudioElement & { captureStream?(): MediaStream; mozCaptureStream?(): MediaStream };

function energy(bins: Uint8Array, from: number, to: number) {
  let sum = 0;
  for (let i = from; i < to; i++) sum += bins[i];
  return sum / (to - from) / 255;
}

// An opt-in, silent branch of reply playback. No capture of the user's mic, no second
// path to the speakers and no createMediaElementSource that could take over a live player.
export class ReplyMeter {
  private ctx = new AudioContext({ latencyHint: 'interactive' });
  private analyser = this.ctx.createAnalyser();
  private waveform = new Float32Array(1024);
  private bins = new Uint8Array(512);
  private head?: HeadAudio;
  private weights: Record<string, number> = {};
  private bridge?: MediaStreamAudioDestinationNode;
  private mixed?: MediaStreamAudioSourceNode;
  private attached = new Set<AudioBufferSourceNode>();
  private source?: AudioNode;
  private captured?: MediaStream;
  private player?: HTMLAudioElement;
  private remote?: MediaStream;
  private url = '';
  private decoded?: AudioBufferSourceNode;
  private generation = 0;
  private closed = false;
  private unavailable = false;

  constructor() {
    this.analyser.fftSize = this.waveform.length;
    this.analyser.smoothingTimeConstant = 0.28;
    void this.ctx.resume().catch(() => {});
    void this.load().catch(() => {
      /* The analyser still tracks speech without AudioWorklet. */
    });
  }

  private async load() {
    const [module] = await Promise.all([
      import('../../vendor/headaudio/headaudio.min.mjs'),
      this.ctx.audioWorklet.addModule(workletUrl),
    ]);
    if (this.closed) return;
    const node: HeadAudio = (this.head = new module.HeadAudio(this.ctx, {
      visemeMinMs: 42,
      visemeRampMs: 42,
    }));
    await node.loadModel(classifierUrl);
    if (this.closed) return;
    node.onvalue = (key, value) => {
      this.weights[key.slice(7)] = value;
    };
    this.analyser.connect(node);
  }

  private clearPlayer() {
    this.generation++;
    this.source?.disconnect();
    this.source = undefined;
    this.captured?.getTracks().forEach((track) => track.stop());
    this.captured = undefined;
    this.decoded?.stop();
    this.decoded = undefined;
    this.remote = this.player = undefined;
    this.url = '';
    this.unavailable = false;
    this.weights = {};
  }

  // Safari buffers these local clips. Mirror their clock in a silent analysis buffer.
  private async localBuffer(player: HTMLAudioElement, url: string, generation: number) {
    try {
      if (!/^(blob:|data:audio\/)/i.test(url)) throw Error();
      const bytes = await (await fetch(url)).arrayBuffer();
      if (generation !== this.generation) return;
      const buffer = await this.ctx.decodeAudioData(bytes);
      if (generation !== this.generation || player.paused || player.ended) return;
      const node = this.ctx.createBufferSource();
      node.buffer = buffer;
      node.playbackRate.value = player.playbackRate;
      node.connect(this.analyser);
      this.decoded = node;
      this.source = node;
      node.start(0, player.currentTime);
    } catch {
      if (generation === this.generation) this.unavailable = true;
    }
  }

  private attach(player: Capturable | undefined, stream: MediaStream | undefined) {
    const url = player?.currentSrc || player?.src || '';
    if (this.remote === stream && this.player === player && this.url === url) return;
    this.clearPlayer();
    this.remote = stream;
    this.player = player;
    this.url = url;
    try {
      if (!stream && player) {
        this.captured = stream = player.captureStream?.() ?? player.mozCaptureStream?.();
        if (!stream?.getAudioTracks().length) throw Error();
      }
      if (stream) {
        this.source = this.ctx.createMediaStreamSource(stream);
        this.source.connect(this.analyser);
      }
    } catch {
      if (player) void this.localBuffer(player, url, this.generation);
      else this.unavailable = true;
    }
  }

  private dropBridge() {
    this.mixed?.disconnect();
    for (const source of this.attached) {
      try {
        source.disconnect(this.bridge!);
      } catch {
        /* Already ended. */
      }
    }
    this.attached.clear();
    this.bridge?.stream.getTracks().forEach((t) => t.stop());
    this.bridge = this.mixed = undefined;
  }

  private pcm(sources?: ReadonlySet<AudioBufferSourceNode>) {
    for (const old of this.attached) {
      if (sources?.has(old)) continue;
      try {
        old.disconnect(this.bridge!);
      } catch {
        /* Already ended. */
      }
      this.attached.delete(old);
    }
    if (!sources?.size) return;
    for (const node of sources) {
      if (this.attached.has(node)) continue;
      if (this.bridge?.context !== node.context) {
        this.dropBridge();
        this.bridge = (node.context as AudioContext).createMediaStreamDestination();
        this.mixed = this.ctx.createMediaStreamSource(this.bridge.stream);
        this.mixed.connect(this.analyser);
      }
      node.connect(this.bridge!);
      this.attached.add(node);
    }
  }

  read(output: ReplyAudio | undefined, ms: number) {
    if (this.closed) return quiet;
    const player = output?.player;
    const audible =
      player &&
      !player.paused &&
      !player.ended &&
      !player.muted &&
      player.volume > 0 &&
      player.readyState >= 2
        ? player
        : undefined;
    const remote =
      output?.stream || (audible?.srcObject instanceof MediaStream ? audible.srcObject : undefined);
    this.attach(audible, remote);
    this.pcm(output?.sources);
    if (this.unavailable && !output?.spectrum) throw Error('No audio analysis');
    this.head?.update(ms);
    const active = this.source || this.attached.size;
    const external = !active ? output?.spectrum?.() : undefined;
    if (!active && !external?.length) return quiet;
    const bins = external || this.bins;
    let level = 0;
    if (external) {
      level = energy(bins, 0, bins.length) * 0.4;
    } else {
      this.analyser.getFloatTimeDomainData(this.waveform);
      this.analyser.getByteFrequencyData(this.bins);
      for (const v of this.waveform) level += v * v;
      level = Math.sqrt(level / this.waveform.length);
    }
    const span = Math.max(1, Math.round(bins.length / 32));
    const low = energy(bins, 0, span),
      mid = energy(bins, span, 3 * span);
    const high = energy(bins, 3 * span, Math.min(9 * span, bins.length));
    return speechPose(level, this.weights, clamp((low - mid) * 3), clamp(high / (mid + 0.12)));
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.clearPlayer();
    this.dropBridge();
    this.head?.stop();
    this.head?.port.close();
    this.analyser.disconnect();
    void this.ctx.close().catch(() => {});
  }
}
