import { AvatarPlayback, type RoutableReply } from '../../utils/avatarPlayback';

export interface ReplyAudio extends RoutableReply {
  stream?: MediaStream;
  waitingForTrack?: boolean;
  suppressRelay?: boolean;
  hostFinished?: boolean;
  hostSpeaking?: boolean;
  onVideoSpeech?: () => void;
  spectrum?: () => Uint8Array | undefined;
}

type Capturable = HTMLAudioElement & { captureStream?(): MediaStream; mozCaptureStream?(): MediaStream };

// Silent relay for the avatar. Only the renderer needs to analyze phonemes.
export class ReplyMeter {
  private ctx = new AudioContext({ latencyHint: 'interactive' });
  private analyser = this.ctx.createAnalyser();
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
  private relay?: AvatarPlayback;
  private workletLoaded?: Promise<void>;
  async prepareVideoOutput() {
    if (!this.ctx.audioWorklet) throw Error('This browser does not support live video audio.');
    await (this.workletLoaded ??= this.ctx.audioWorklet.addModule('/call-avatar/replies.js?v=3'));
  }
  async videoOutput() {
    await this.prepareVideoOutput();
    if (this.closed) throw Error('Call ended.');
    return new AudioWorkletNode(this.ctx, 'studio-avatar-replies', {
      numberOfOutputs: 0,
      channelCount: 1,
      channelCountMode: 'explicit',
    });
  }
  divert(output: ReplyAudio, node: AudioWorkletNode, interrupt?: () => void, pending?: () => boolean) {
    if (this.closed || this.relay) throw Error('Call audio unavailable.');
    this.analyser.connect(node);
    try {
      // A short reply can finish before the next draw in a busy or hidden tab.
      this.relay = new AvatarPlayback(output, source => this.attachPcm(source), interrupt,
        player => this.attach(player, undefined), pending);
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
    void this.ctx.resume().catch(() => {});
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
  follow(output: ReplyAudio | undefined) {
    if (this.closed) return;
    const player = output?.player;
    const audible =
      player &&
      !player.paused &&
      !player.ended &&
      ((!player.muted && player.volume > 0) || this.relay?.owns(player)) &&
      player.readyState >= 2
        ? player
        : undefined;
    // The SDK's hidden audio element can still be paused or buffering when
    // its remote track begins. Keep that track connected through readyState
    // changes. Only use the specific stream belonging to the routed player.
    const routed = player?.srcObject instanceof MediaStream && this.relay?.owns(player) ? player : audible;
    const remote = output?.stream || (routed?.srcObject instanceof MediaStream ? routed.srcObject : undefined);
    this.attach(routed, remote);
    this.pcm(output?.sources);
    if (this.unavailable && !output?.spectrum) throw Error('No audio analysis');
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.relay?.close();
    this.clearPlayer();
    this.dropBridge();
    this.analyser.disconnect();
    void this.ctx.close().catch(() => {});
  }
}
