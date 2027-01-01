// A video renderer returns its own synchronized sound. Divert only this
// call's replies while the return stream is playing. Never patch the user's
// AudioContext or touch input tracks, notifications or another call.
type Sources = ReadonlySet<AudioBufferSourceNode>;
export type RoutableReply = {
  sources?: Sources;
  player?: HTMLAudioElement | null;
  playerOwner?: object;
};
const routes = new WeakMap<object, AvatarPlayback>();
const destinations = new WeakMap<AudioBufferSourceNode, AudioNode>();

export function connectReply(sources: Sources, source: AudioBufferSourceNode, target: AudioNode) {
  destinations.set(source, target);
  const route = routes.get(sources);
  if (route) route.scheduled(source);
  else source.connect(target);
}

export function prepareReplyPlayer(owner: object, player: HTMLAudioElement) {
  routes.get(owner)?.hold(player);
}

export function routedToVideo(owner?: object | null) {
  return !!owner && routes.has(owner);
}

export function videoReplyPending(owner?: object | null) {
  return !!owner && routes.get(owner)?.pending() === true;
}

export function interruptVideoReply(owner?: object | null) {
  if (owner) routes.get(owner)?.interrupt();
}

export class AvatarPlayback {
  private player?: HTMLAudioElement;
  private volume = 1;
  private localMuted = false;
  private remote = false;
  private owners: object[] = [];
  private sources?: Sources;
  private active = true;
  constructor(
    reply: RoutableReply,
    private tap: (source: AudioBufferSourceNode) => void,
    readonly interrupt: () => void = () => {},
    private onPlaying?: (player: HTMLAudioElement) => void,
    readonly pending: () => boolean = () => false,
  ) {
    this.sources = reply.sources;
    if (reply.sources) this.owners.push(reply.sources);
    if (reply.playerOwner) this.owners.push(reply.playerOwner);
    if (!this.owners.length && !reply.player?.srcObject)
      throw Error('This call cannot provide audio for live video.');
    if (
      reply.sources?.size ||
      (reply.player && !reply.player.srcObject && !reply.player.paused && !reply.player.ended)
    )
      throw Error('Wait for the reply to finish, then start live video.');
    if (reply.player?.srcObject) this.owners.push(reply.player);
    if (reply.player) this.hold(reply.player);
    for (const owner of this.owners) routes.set(owner, this);
  }
  scheduled(source: AudioBufferSourceNode) {
    this.tap(source);
  }
  hold(player: HTMLAudioElement) {
    if (this.player === player) return;
    this.release();
    this.remote = !!player.srcObject;
    this.volume = player.volume;
    this.localMuted = player.muted;
    this.player = player;
    // Remote voice providers own the mute switch for interruptions.
    if (this.remote) {
      player.volume = 0;
      if (player.volume !== 0) {
        this.release();
        throw Error('This browser cannot switch the speaker to live video.');
      }
    } else {
      player.muted = true;
      if (this.onPlaying) player.addEventListener('playing', this.startPlayer);
    }
  }
  private startPlayer = () => {
    if (this.player && this.owns(this.player)) this.onPlaying?.(this.player);
  };
  owns(player: HTMLAudioElement) {
    return this.player === player && (this.remote ? !player.muted : !this.localMuted);
  }
  check(reply?: RoutableReply) {
    if (!reply) return;
    if (
      this.sources !== reply.sources ||
      (reply.player && reply.player !== this.player) ||
      (!reply.playerOwner && this.remote && !reply.player)
    )
      throw Error('The call changed audio devices. Start live video again.');
    if (this.player && this.remote && this.player.volume !== 0) {
      this.volume = this.player.volume;
      this.player.volume = 0;
    }
  }
  private release() {
    if (!this.player) return;
    if (this.remote) {
      if (this.player.volume === 0) this.player.volume = this.volume;
    } else {
      if (this.onPlaying) this.player.removeEventListener('playing', this.startPlayer);
      this.player.muted = this.localMuted;
    }
    this.player = undefined;
  }
  close() {
    if (!this.active) return;
    this.active = false;
    for (const owner of this.owners) routes.delete(owner);
    this.release();
    this.sources?.forEach((source) => {
      const target = destinations.get(source);
      if (target) source.connect(target);
    });
  }
}
