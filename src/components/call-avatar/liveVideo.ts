import { Room, RoomEvent } from 'livekit-client';
import { getAuthHeaders } from '../../services/apiService';
import type { ReplyAudio, ReplyMeter } from './replyAudio';
import { onVideoAdvancing } from './videoReady';
import { avatarSpeaker } from './voiceDelay';
import { delayPicture } from './pictureDelay';
import { readDelay, readPictureDelay, watchDelay } from './voiceDelaySetting';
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
export function startVideo({ photo, video, previewContext, meter, output, ready, playing, error }: Settings) {
  const room = new Room({ adaptiveStream: false });
  const stream = new MediaStream();
  const picture = delayPicture(video);
  // Chromium can stop decoding a remote WebRTC audio track unless a media
  // element consumes it. This element stays silent for its entire lifetime.
  const decoder = new Audio();
  decoder.muted = true;
  decoder.volume = 0;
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
  function close() {
    if (closed) return;
    closed = true;
    window.clearTimeout(timeout);
    window.clearInterval(monitor);
    window.removeEventListener('pagehide', close);
    cancelFrames?.();
    picture.close();
    video.pause();
    video.srcObject = null;
    decoder.pause();
    decoder.srcObject = null;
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
    error(msg + ' On-device animation is still on.');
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
    playing(active);
  });
  function interrupt() {
    if (!release || closed) return;
    picture.flush();
    speaker?.flush();
    relay?.port.postMessage('clear');
    turn.interrupt();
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
      // The element only gets picture. Audio reaches the device through the
      // delay node, including on browsers that reset mute during playback.
      video.srcObject = new MediaStream(stream.getVideoTracks());
      decoder.srcObject = new MediaStream(stream.getAudioTracks());
      await Promise.all([decoder.play(), video.play()]);
      if (closed) return;
      cancelFrames = onVideoAdvancing(video, activate);
    } catch {
      fail('Could not start live video playback.');
    }
  }
  function activate() {
    if (closed) return;
    try {
      const reply = output();
      if (!reply) throw Error('Call playback is unavailable.');
      release = meter.divert(reply, relay!, interrupt);
      // The preview has its own resumed clock. Calls reuse the reply worklet's
      // context. Neither output connects back to the avatar input.
      speaker = avatarSpeaker(video, stream, previewContext ?? relay!.context as AudioContext,
        previewContext ? 'preview' : 'call');
      const updateTiming = () => {
        speaker?.set(readDelay());
        picture.set(readPictureDelay());
      };
      updateTiming();
      stopWatching = watchDelay(updateTiming);
      relay!.port.onmessage = ({ data }) => {
        if (!closed) turn.read(data.bytes, data.peak);
      };
      clearTimeout(timeout);
      ready();
    } catch {
      fail('Could not switch playback. Try again between replies.');
    }
  }
  async function connect() {
    const headers = await getAuthHeaders();
    if (closed) return;
    relay = await meter.videoOutput();
    if (closed) {
      relay.port.close();
      return;
    }
    const reply = output();
    if (!reply?.playerOwner && !reply?.sources && !reply?.player?.srcObject) {
      fail('This audio connection cannot supply live video.');
      return;
    }
    const response = await fetch('/api/native-voice/avatar/session', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(photoFrame(photo)),
      signal: AbortSignal.timeout(26000),
    });
    if (!response.ok) {
      fail('The video service could not start a session.');
      return;
    }
    const { socket, url, token } = await response.json();
    const channel = (ws = new WebSocket(socket));
    channel.onopen = () => {
      if (closed) {
        channel.send(JSON.stringify({ command: 'terminate' }));
        channel.close();
        return;
      }
      connected = true;
      alive = performance.now();
      monitor = window.setInterval(() => {
        const now = performance.now();
        if (now - alive > 22000 || turn.stalled(now)) {
          fail();
          return;
        }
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
    room.on(RoomEvent.TrackSubscribed, (track, _, participant) => {
      if (closed || participant.identity !== 'performer') return;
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
    onReply(fn?: () => void) { onReply = fn; },
    delay: () => speaker?.applied() ?? 0,
    pictureReport: picture.report,
    path: () => speaker?.path(),
    adjust(ms: number) { if (!closed) speaker?.set(ms); },
  };
}
