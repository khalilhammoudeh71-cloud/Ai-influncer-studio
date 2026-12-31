import { AvatarPlayback, type RoutableReply } from '../../utils/avatarPlayback';
import type { HeadAudio } from '../../vendor/headaudio/headaudio.min.mjs';
import workletUrl from '../../vendor/headaudio/headworklet.min.mjs?url';
import classifierUrl from '../../vendor/headaudio/model-en-mixed.bin?url';
import { clamp, quiet, speechPose } from './motion';

export interface ReplyAudio extends RoutableReply {
  stream?: MediaStream;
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
  private peak = 0.09;
  private relay?: AvatarPlayback;
  private workletLoaded?: Promise<void>;
  async videoOutput() {
    if (!this.ctx.audioWorklet) throw Error('This browser does not support live video audio.');
    await (this.workletLoaded ??= this.ctx.audioWorklet.addModule('/call-avatar/replies.js'));
    if (this.closed) throw Error('Call ended.');
    return new AudioWorkletNode(this.ctx, 'studio-avatar-replies', {
      numberOfOutputs: 0,
      channelCount: 1,
      channelCountMode: 'explicit',
    });
  }
  divert(output: ReplyAudio, node: AudioWorkletNode, interrupt?: () => void) {
    if (this.closed || this.relay) throw Error('Call audio unavailable.');
    this.analyser.connect(node);
    try {
      // A short reply can finish before the next draw in a busy or hidden tab.
      this.relay = new AvatarPlayback(output, source => this.attachPcm(source), interrupt,
        player => this.attach(player, undefined));
    } catch (e) {
      this.analyser.disconnect(node);
      throw e;
    }
    return () => {
      this.relay?.close();
      this.relay = undefined;
      if (!this.closed) this.analyser.disconnect(node);
    };
  }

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
      visemeMinMs: 46,
      visemeRampMs: 40,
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
    for (const node of sources) this.attachPcm(node);
  }
  private attachPcm(node: AudioBufferSourceNode) {
    if (this.attached.has(node)) return;
    if (this.bridge?.context !== node.context) {
      this.dropBridge();
      this.bridge = (node.context as AudioContext).createMediaStreamDestination();
      this.mixed = this.ctx.createMediaStreamSource(this.bridge.stream);
      this.mixed.connect(this.analyser);
    }
    node.connect(this.bridge!);
    this.attached.add(node);
  }

  checkRoute(output?: ReplyAudio) {
    this.relay?.check(output);
  }
  read(output: ReplyAudio | undefined, ms: number) {
    if (this.closed) return quiet;
    const player = output?.player;
    const audible =
      player &&
      !player.paused &&
      !player.ended &&
      ((!player.muted && player.volume > 0) || this.relay?.owns(player)) &&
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
      // Keep the full FFT for phonetics. The last 8 ms of the waveform
      // give jaw onset and lip contact a faster path than the classifier.
      const count = Math.min(this.waveform.length, Math.round(this.ctx.sampleRate * 0.008));
      for (let i = this.waveform.length - count; i < this.waveform.length; i++)
        level += this.waveform[i] ** 2;
      level = Math.sqrt(level / count);
    }
    const span = Math.max(1, Math.round(bins.length / 32));
    const low = energy(bins, 0, span),
      mid = energy(bins, span, 3 * span);
    const high = energy(bins, 3 * span, Math.min(9 * span, bins.length));
    // Follow the speaker's recent level. Use a slow release, so a quiet tail
    // cannot turn into a full-strength vowel when it follows a stressed word.
    this.peak = Math.max(0.045, level, this.peak * Math.exp(-ms / 1700));
    const normalized = level < 0.002 ? 0 : (level * 0.115) / this.peak;
    return speechPose(
      normalized,
      external ? {} : this.weights,
      clamp((low - mid) * 3),
      clamp(high / (mid + 0.12)),
    );
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.relay?.close();
    this.clearPlayer();
    this.dropBridge();
    this.head?.stop();
    this.head?.port.close();
    this.analyser.disconnect();
    void this.ctx.close().catch(() => {});
  }
}
