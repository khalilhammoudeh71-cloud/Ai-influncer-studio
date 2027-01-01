import type { CallReactions } from './callReactions';
import { Room, RoomEvent, VideoQuality, type RemoteTrackPublication } from 'livekit-client';
import { getAuthHeaders } from '../../services/apiService';
import type { ReplyAudio, ReplyMeter } from './replyAudio';
import { onVideoAdvancing, watchVideoDelivery } from './videoReady';
import { avatarSpeaker, pairedPlaybackStream } from './voiceDelay';
import { delayPicture } from './pictureDelay';
import { playbackDelay, readAutoSync, readPictureDelay, readSyncMode, watchDelay } from './voiceDelaySetting';
import { frameGeometry, VideoTurn } from './videoTurn';

function photoFrame(photo: HTMLCanvasElement) {
  const canvas = document.createElement('canvas');
  const { width, height, aspect } = frameGeometry(photo.width, photo.height);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(photo, (width - photo.width) / 2, (height - photo.height) / 2);
  return { aspect, image: canvas.toDataURL('image/jpeg', 0.94).split(',')[1] };
}

type Settings = {
  reactions?: CallReactions;
  owner?: string;
  photo: HTMLCanvasElement;
  video: HTMLVideoElement;
  previewContext?: AudioContext;
  meter: ReplyMeter;
  output: () => ReplyAudio | undefined;
  ready: () => void;
  playing: (value: boolean) => void;
  error: (msg: string) => void;
};

// The viewer has no publish grant. Only avatar reply packets travel out.
export function startVideo({ photo, video, reactions, owner, previewContext, meter, output, ready, playing, error }: Settings) {
  const room = new Room({ adaptiveStream: false });
  const stream = new MediaStream();
  let performerStream: MediaStream | undefined;
  const picture = delayPicture(video);
  // Only the split Web Audio path needs a silent WebRTC decoder in Chromium.
  let decoder: HTMLAudioElement | undefined;
  let autoplayBlocked = false;
  const paired = () => !autoplayBlocked && readSyncMode() === 'original';
  function stopDecoder() {
    if (!decoder) return;
    decoder.pause();
    decoder.srcObject = null;
    decoder = undefined;
  }
  function startDecoder() {
    if (decoder) return;
    const player = decoder = new Audio();
    player.muted = true;
    player.volume = 0;
    player.srcObject = new MediaStream(stream.getAudioTracks());
    void player.play().catch(() => {
      if (player === decoder) fail('Could not start avatar audio.');
    });
  }
  let closed = false,
    connected = false,
    ws: WebSocket | undefined,
    relay: AudioWorkletNode | undefined;
  let release: (() => void) | undefined;
  let cancelFrames: (() => void) | undefined;
  let speaker: ReturnType<typeof avatarSpeaker> | undefined;
  let stopWatching: (() => void) | undefined;
  let alive = performance.now();
  const timeout = window.setTimeout(() => fail('Live video took too long to start.'), 35000);
  let monitor: number | undefined;
  let videoPublication: RemoteTrackPublication | undefined;
  let delivery: ReturnType<typeof watchVideoDelivery> | undefined;
  let warmupStalls = 0;
  let healthTimer: number | undefined;
  let pendingTrack: number | undefined;
  let detachReactions: (() => void) | undefined;
  function close() {
    if (closed) return;
    closed = true;
    detachReactions?.();
    window.clearTimeout(timeout);
    window.clearInterval(monitor);
    window.clearInterval(healthTimer);
    window.clearTimeout(pendingTrack);
    delivery?.close();
    window.removeEventListener('pagehide', close);
    cancelFrames?.();
    picture.close();
    video.pause();
    video.srcObject = null;
    stopDecoder();
    stopWatching?.();
    speaker?.close();
    release?.();
    relay?.port.close();
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ command: 'terminate' }));
      ws.close();
    }
    // If a session is still being created, onopen sends terminate immediately.
    void room.disconnect().catch(() => {});
  }
  function fail(msg = 'Live video disconnected.') {
    if (closed) return;
    close();
    error(msg);
  }
  function send(packet: object) {
    if (closed) return;
    if (!ws || ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 128000) {
      fail();
      return;
    }
    ws.send(JSON.stringify(packet));
  }
  let onReply: (() => void) | undefined;
  const turn = new VideoTurn(send, active => {
    if (active) onReply?.();
    reactions?.playback(active);
    playing(active);
  });
  let generation = 0;
  function interrupt() {
    if (!release || closed) return;
    picture.flush();
    speaker?.flush();
    generation++;
    relay?.port.postMessage('clear');
    turn.interrupt();
    reactions?.interrupt();
  }
  function sync(reply: ReplyAudio | undefined) {
    if (!release || closed) return;
    try {
      if (video.paused || video.error || !stream.active) {
        fail('Video playback stopped.');
        return;
      }
      meter.checkRoute(reply);
    } catch {
      fail('Audio output changed.');
    }
  }
  let starting = false;
  async function attach() {
    if (
      closed ||
      starting ||
      !connected ||
      !stream.getVideoTracks().length ||
      !stream.getAudioTracks().length
    )
      return;
    starting = true;
    try {
      // Keep the performer's two original tracks on one media element.
      if (paired()) {
        video.srcObject = pairedPlaybackStream(stream, performerStream);
        try {
          await video.play();
        } catch (err) {
          if (closed) return;
          if (!(err instanceof DOMException && err.name === 'NotAllowedError')) throw err;
          // A browser can block unmuted autoplay after session negotiation.
          // Use the already unlocked call context with no added delay.
          autoplayBlocked = true;
        }
      }
      if (!closed && !paired()) {
        startDecoder();
        video.srcObject = new MediaStream(stream.getVideoTracks());
        await video.play();
      }
      if (closed) return;
      cancelFrames = onVideoAdvancing(video, activate);
      const publication = videoPublication;
      if (publication) {
        const layers = { low: VideoQuality.LOW, medium: VideoQuality.MEDIUM, high: VideoQuality.HIGH };
        delivery = watchVideoDelivery(video, {
          quality: tier => publication.setVideoQuality(layers[tier]),
          enabled: active => publication.setEnabled(active),
        }, undefined, true);
        healthTimer = window.setInterval(delivery.check, 100);
      }
    } catch {
      fail('Could not start live video playback.');
    }
  }
  function activate() {
    if (closed) return;
    // Recover slow starts too, but only count gaps during actual playback.
    warmupStalls = delivery?.stalls ?? 0;
    try {
      const reply = output();
      if (reply?.waitingForTrack) {
        pendingTrack = window.setTimeout(activate, 50);
        return;
      }
      if (!reply) throw Error('Call playback is unavailable.');
      release = meter.divert(reply, relay!, interrupt);
      meter.follow(reply);
      // The preview has its own resumed clock. Calls reuse the reply worklet's
      // context. Neither output connects back to the avatar input.
      speaker = avatarSpeaker(video, stream, previewContext ?? relay!.context as AudioContext,
        previewContext ? 'preview' : 'call');
      const updateTiming = () => {
        if (paired()) {
          picture.set(0);
          speaker?.original();
          stopDecoder();
        } else {
          startDecoder();
          speaker?.set(playbackDelay());
          picture.set(readPictureDelay());
        }
      };
      updateTiming();
      stopWatching = watchDelay(updateTiming);
      relay!.port.onmessage = ({ data }) => {
        // Ignore messages that left the audio thread before the interruption.
        if (closed || (data.generation !== undefined && data.generation !== generation)) return;
        const reply = output();
        // A muted/interrupted host has no current source. Never transmit a
        // packet still draining from that remote track into the next reply.
        if (reply?.suppressRelay) return;
        if (!reply) {
          // Other call providers can drop their output object at the end
          // of a reply. Silence still needs to close their active turn.
          turn.read(new ArrayBuffer(data.bytes.byteLength), 0, false);
          return;
        }
        const player = reply.player;
        const continuous = reply?.stream || player?.srcObject;
        const sourceActive = continuous ? undefined
          : !!reply?.sources?.size || !!(player && !player.paused && !player.ended);
        turn.read(data.bytes, data.peak, sourceActive);
      };
      clearTimeout(timeout);
      ready();
    } catch {
      fail('Could not switch playback. Try again between replies.');
    }
  }
  async function connect() {
    const [headers, body] = await Promise.all([
      getAuthHeaders(owner),
      Promise.resolve().then(() => JSON.stringify(photoFrame(photo))),
      meter.videoOutput().then(node => {
        if (closed) node.port.close();
        else relay = node;
      }),
    ]);
    if (closed) return;
    const reply = output();
    if (!reply?.waitingForTrack && !reply?.playerOwner && !reply?.sources && !reply?.player?.srcObject) {
      fail('This audio connection cannot supply live video.');
      return;
    }
    const response = await fetch('/api/native-voice/avatar/session', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(26000),
    });
    if (!response.ok) {
      fail('The video service could not start a session.');
      return;
    }
    const { socket, url, token, reactionTicket } = await response.json();
    const channel = (ws = new WebSocket(socket));
    channel.onopen = () => {
      if (closed) {
        channel.send(JSON.stringify({ command: 'terminate' }));
        channel.close();
        return;
      }
      connected = true;
      if (reactionTicket && reactions) {
        detachReactions = reactions.attach(async (reaction, signal) => {
          const auth = await getAuthHeaders(owner);
          signal.throwIfAborted();
          const result = await fetch('/api/native-voice/avatar/reaction', {
            method: 'POST',
            headers: { ...auth, 'Content-Type': 'application/json' },
            body: JSON.stringify({ reactionTicket, reaction }),
            signal: AbortSignal.any([signal, AbortSignal.timeout(4500)]),
          });
          if (!result.ok) throw Error('Expression update unavailable');
        });
      }
      alive = performance.now();
      monitor = window.setInterval(() => {
        const now = performance.now();
        if (now - alive > 22000) return fail('The avatar connection timed out.');
        if (turn.stalled(now)) return fail('The avatar did not confirm the end of the reply.');
        send({ command: 'heartbeat', timestamp: Date.now() });
      }, 5000);
      void attach();
    };
    channel.onmessage = ({ data }) => {
      if (closed) return;
      alive = performance.now();
      try {
        const event = JSON.parse(data);
        if (event.command === 'playback_finished') turn.finished();
        if (event.command === 'error') fail();
      } catch {
        fail();
      }
    };
    channel.onclose = channel.onerror = () => fail();
    if (closed) return;
    room.on(RoomEvent.Disconnected, () => fail());
    room.on(RoomEvent.TrackUnsubscribed, () => fail());
    room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
      if (closed || participant.identity !== 'performer') return;
      if (track.mediaStreamTrack.kind === 'video') videoPublication = publication;
      performerStream = track.mediaStream ?? performerStream;
      stream.addTrack(track.mediaStreamTrack);
      void attach();
    });
    await room.connect(url, token);
    if (closed) void room.disconnect().catch(() => {});
  }
  window.addEventListener('pagehide', close);
  void connect().catch(() => fail('Could not connect live video.'));
  return {
    close, interrupt, sync, stream,
    setHD: (enabled: boolean) => delivery?.setHD(enabled),
    videoStats: () => delivery && ({ ...delivery.stats(), connection: room.localParticipant.connectionQuality }),
    onReply(fn?: () => void) { onReply = fn; },
    delay: () => (speaker?.applied() ?? 0) - picture.applied(),
    pictureReport: picture.report,
    get stalls() { return (delivery?.stalls ?? 0) - warmupStalls; },
    get stalled() { return !!delivery?.stalled; },
    path: () => speaker?.path(),
    adjust(ms: number) {
      // Ignore delayed callbacks after the user restored original timing.
      if (closed || !readAutoSync()) return;
      speaker?.set(Math.max(0, ms));
      picture.set(Math.max(0, -ms));
    },
  };
}
