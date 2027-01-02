import { readAvatarSession } from './avatarSession';
import type { CallReactions } from './callReactions';
import { Room, RoomEvent, VideoQuality, type RemoteTrackPublication } from 'livekit-client';
import { getAuthHeaders } from '../../services/apiService';
import type { ReplyAudio, ReplyMeter } from './replyAudio';
import { onVideoAdvancing, videoTimings, watchVideoDelivery } from './videoReady';
import { avatarSpeaker, pairedPlaybackStream } from './voiceDelay';
import { followPhrases } from './phrasePlayback';
import { delayPicture } from './pictureDelay';
import { playbackDelay, readAutoSync, readPictureDelay, readSyncMode, watchDelay } from './voiceDelaySetting';
import { frameGeometry, VideoTurn } from './videoTurn';
import { returnedSpeech } from './returnedSpeech';
import { receiveBuffer } from './receiveBuffer';
import type { PlaybackReport } from './playbackProbe';

export function photoFrame(photo: HTMLCanvasElement) {
  const canvas = document.createElement('canvas');
  const { width, height, aspect } = frameGeometry(photo.width, photo.height);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(photo, (width - photo.width) / 2, (height - photo.height) / 2);
  return { aspect, audioSampleRate: 24000, image: canvas.toDataURL('image/jpeg', 0.94).split(',')[1] };
}

type Settings = {
  dialStartedAt?: number;
  photoReadyAt?: number;
  reactions?: CallReactions;
  closeUp?: boolean;
  owner?: string;
  photo: HTMLCanvasElement;
  frame?: ReturnType<typeof photoFrame> & { fastRelay?: boolean };
  video: HTMLVideoElement;
  previewContext?: AudioContext;
  checkPhrases?: boolean;
  onPhraseDelay?: (ms: number) => void;
  meter: ReplyMeter;
  output: () => ReplyAudio | undefined;
  ready: () => void;
  playing: (value: boolean) => void;
  error: (msg: string) => void;
};

// The viewer has no publish grant. Only avatar reply packets travel out.
export function startVideo({ dialStartedAt, photoReadyAt, photo, frame, video, reactions, closeUp, owner, previewContext, onPhraseDelay, checkPhrases, meter, output, ready, playing, error }: Settings) {
  const timings = videoTimings(dialStartedAt, undefined, photoReadyAt);
  let audioRate = 16000;
  let cueStatus: 'idle' | 'sending' | 'accepted' | 'unavailable' | undefined = reactions ? 'unavailable' : undefined;
  const room = new Room({ adaptiveStream: false });
  const stream = new MediaStream();
  let performerStream: MediaStream | undefined;
  const originalMute = video.muted;
  const picture = delayPicture(video);
  let phrases: ReturnType<typeof followPhrases> | undefined;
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
  let speech: ReturnType<typeof returnedSpeech> | undefined;
  let stopWatching: (() => void) | undefined;
  let alive = performance.now();
  const timeout = window.setTimeout(() => fail('Live video took too long to start.'), 35000);
  let monitor: number | undefined;
  let videoPublication: RemoteTrackPublication | undefined;
  let audioReceiver: RTCRtpReceiver | undefined, videoReceiver: RTCRtpReceiver | undefined;
  let buffer: ReturnType<typeof receiveBuffer> | undefined;
  let delivery: ReturnType<typeof watchVideoDelivery> | undefined;
  let warmupStalls = 0;
  let healthTimer: number | undefined;
  let pendingTrack: number | undefined;
  let detachReactions: (() => void) | undefined;
  let observer: AbortController | undefined;
  function prepareExpressionCheck() {
    // Load off the critical path, only for serious turns. The worker gets
    // occasional frames of the received avatar, never user camera input.
    if (!reactions || observer || closed) return;
    observer = new AbortController();
    const { signal } = observer;
    void import('./previewTiming').then(async ({ previewTiming }) => {
      const check = await previewTiming(video, undefined, undefined, signal, reactions);
      if (!signal.aborted) check?.start();
    }).catch(() => { /* Optional feedback must not affect call playback. */ });
  }
  function close() {
    if (closed) return;
    closed = true;
    observer?.abort();
    mouthSample = undefined;
    detachReactions?.();
    window.clearTimeout(timeout);
    window.clearInterval(monitor);
    window.clearInterval(healthTimer);
    window.clearTimeout(pendingTrack);
    buffer?.close();
    delivery?.close();
    window.removeEventListener('pagehide', close);
    cancelFrames?.();
    phrases?.close();
    picture.close();
    video.pause();
    video.srcObject = null;
    stopDecoder();
    stopWatching?.();
    speech?.close();
    speaker?.close();
    video.muted = originalMute;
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
  let interruptedAudio: MediaStreamTrack | undefined;
  let awaitingDrain = false;
  let onReply: (() => void) | undefined;
  let turn: VideoTurn;
  let speakingReply = 0;
  let mouthSample: ((time: number, opening: number) => void) | undefined;
  let timingChangedAt = -Infinity;
  const offset = () => (speaker?.applied() ?? 0) - picture.applied();
  let confirmTiming: ReturnType<typeof import('./liveTimingCheck').timingConsensus> | undefined;
  let checkedStalls: number | undefined;
  function playback(active: boolean) {
    if (active) {
      // Several PCM segments may belong to one reply. A listening preview
      // or a long pause must not turn the same evidence into a second vote.
      speakingReply = reactions?.replyId() ?? speakingReply + 1;
      // Re-enable decoding first. An interrupted speaker stays muted until
      // the monitor has checked for leftover sound on the returning track.
      if (interruptedAudio) interruptedAudio.enabled = true;
      interruptedAudio = undefined;
      const resume = () => {
        awaitingDrain = false;
        speaker?.resume();
        onReply?.();
      };
      const checkDrain = awaitingDrain && speech && reactions;
      if (!checkDrain) resume();
      if (speech && reactions) {
        const heard = reactions.whenHeard();
        const report = output()?.onVideoSpeech;
        speech.arm(detected => {
          if (detected) report?.();
          heard(detected);
        }, checkDrain ? resume : undefined);
      } else reactions?.playback(true);
    } else {
      speech?.finish();
      reactions?.playback(false);
    }
    playing(active);
  }
  let generation = 0;
  function interrupt() {
    if (!release || closed) return;
    // Stop the old remote tail locally while the interrupt crosses the
    // network. Keep receiving and decoding video and never touch mic input.
    const track = stream.getAudioTracks()[0];
    if (track?.enabled) {
      interruptedAudio = track;
      track.enabled = false;
    }
    phrases?.reset();
    picture.flush();
    awaitingDrain = true;
    speech?.cancel();
    speaker?.interrupt();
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
      // Keep the same remote pair through every mode switch. Web Audio owns
      // output during adjustments, so mute the element before its first frame.
      video.muted = originalMute || !paired();
      video.srcObject = pairedPlaybackStream(stream, performerStream);
      try {
        await video.play();
      } catch (err) {
        if (closed) return;
        if (video.muted || !(err instanceof DOMException && err.name === 'NotAllowedError')) throw err;
        autoplayBlocked = true;
        video.muted = true;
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
        const playbackTail = () => speech?.playbackTail(!!delivery?.advancing);
        let nextSample = 0;
        healthTimer = window.setInterval(() => {
          if (closed) return;
          delivery?.check();
          if (buffer && delivery) {
            if (delivery.stalled || delivery.stats().recovering) buffer.stall();
            if (performance.now() >= nextSample) {
              nextSample = performance.now() + 1500;
              void buffer.sample();
            }
          }
          if (turn.checkPlayback(performance.now(), playbackTail))
            fail('The avatar did not confirm the end of the reply.');
        }, 100);
      }
    } catch {
      fail('Could not start live video playback.');
    }
  }
  function activate() {
    if (closed) return;
    timings.frame();
    // Recover slow starts too, but only count gaps during actual playback.
    warmupStalls = delivery?.stalls ?? 0;
    try {
      const reply = output();
      if (reply?.waitingForTrack) {
        pendingTrack = window.setTimeout(activate, 50);
        return;
      }
      if (!reply) throw Error('Call playback is unavailable.');
      release = meter.divert(reply, relay!, interrupt, () => turn.playbackPending);
      meter.follow(reply);
      // The preview has its own resumed clock. Calls reuse the reply worklet's
      // context. Neither output connects back to the avatar input.
      speaker = avatarSpeaker(video, stream, previewContext ?? relay!.context as AudioContext,
        previewContext ? 'preview' : 'call', originalMute);
      if (reactions) speech = returnedSpeech(relay!.context as AudioContext, stream,
        () => speaker?.applied() ?? 0, () => speaker?.path()?.output);
      const updateTiming = () => {
        confirmTiming = undefined;
        phrases?.close();
        phrases = undefined;
        // A manual or tracked correction owns its own playback path.
        // Leave that calibrated route entirely to the browser and Studio.
        if (!paired()) buffer?.stall();
        if (paired()) {
          picture.set(0);
          speaker?.original();
          stopDecoder();
        } else {
          startDecoder();
          speaker?.set(playbackDelay());
          picture.set(readPictureDelay());
          if (readSyncMode() === 'phrase') {
            phrases = followPhrases(video, picture, () => speaker?.path(), {
              onDelay: onPhraseDelay,
              onMouth: (at, value) => mouthSample?.(at, value),
              stalled: () => !!delivery?.stalled,
              check: checkPhrases,
            });
          }
        }
      };
      updateTiming();
      stopWatching = watchDelay(updateTiming);
      if (reactions && audioReceiver && videoReceiver) {
        buffer = receiveBuffer(audioReceiver, videoReceiver, paired() && !!frame?.fastRelay,
          () => paired() && !turn.playbackPending && !!delivery?.advancing && !onReply && !mouthSample);
      }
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
        // A hosted stream stays open across turns. Once it reports listening,
        // use the same quiet tail as a finished clip, keeping any late syllables.
        const sourceActive = continuous ? (reply.hostFinished ? false : undefined)
          : !!reply?.sources?.size || !!(player && !player.paused && !player.ended);
        turn.read(data.bytes, data.peak, sourceActive, reply.hostSpeaking);
      };
      clearTimeout(timeout);
      ready();
    } catch {
      fail('Could not switch playback. Try again between replies.');
    }
  }
  async function joinRoom(url: string, token: string) {
    if (closed) return;
    room.on(RoomEvent.Disconnected, () => fail());
    room.on(RoomEvent.TrackUnsubscribed, () => fail());
    room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
      if (closed || participant.identity !== 'performer') return;
      if (track.mediaStreamTrack.kind === 'video') {
        videoPublication = publication;
        videoReceiver = track.receiver;
      } else if (track.mediaStreamTrack.kind === 'audio') audioReceiver = track.receiver;
      performerStream = track.mediaStream ?? performerStream;
      stream.addTrack(track.mediaStreamTrack);
      void attach();
    });
    await room.connect(url, token);
    if (closed) void room.disconnect().catch(() => {});
  }
  async function connect() {
    const [headers, body] = await Promise.all([
      getAuthHeaders(owner),
      Promise.resolve().then(() => JSON.stringify(frame ?? photoFrame(photo))),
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
      headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
      body,
      signal: AbortSignal.timeout(26000),
    });
    if (!response.ok) {
      fail('The video service could not start a session.');
      return;
    }
    const { socket, reactionTicket, audioSampleRate } = await readAvatarSession(response, (url, token) => {
      void joinRoom(url, token).catch(() => fail('Could not join the video room.'));
    });
    timings.sessionReady();
    // A cached / older server may not support negotiation. Never label 16 kHz
    // samples as 24 kHz or start the audio tap before the rate is known.
    const rate = audioSampleRate === 24000 ? 24000 : 16000;
    if (!closed && rate === 24000) relay!.port.postMessage({ sampleRate: rate });
    audioRate = rate;
    turn = new VideoTurn(send, playback, rate, () => reactions?.phraseBreak(),
      () => reactions?.sustainedSpeech(), () => reactions?.openingEmphasis());
    const channel = (ws = new WebSocket(socket));
    channel.onopen = () => {
      if (closed) {
        channel.send(JSON.stringify({ command: 'terminate' }));
        channel.close();
        return;
      }
      connected = true;
      if (reactionTicket && reactions) {
        cueStatus = 'idle';
        detachReactions = reactions.attach(async (reaction, signal, pose, gesture) => {
          if (['alarmed','concerned','sad','serious'].includes(reaction)) prepareExpressionCheck();
          cueStatus = 'sending';
          timings.sendCue();
          try {
            const auth = await getAuthHeaders(owner);
            signal.throwIfAborted();
            const result = await fetch('/api/native-voice/avatar/reaction', {
              method: 'POST',
              headers: { ...auth, 'Content-Type': 'application/json' },
              body: JSON.stringify({ reactionTicket, reaction, pose, gesture, closeUp }),
              signal: AbortSignal.any([signal, AbortSignal.timeout(4500)]),
            });
            if (!result.ok) throw Error('Expression update unavailable');
            timings.acceptCue();
            cueStatus = 'accepted';
          } catch (err) {
            cueStatus = 'unavailable';
            throw err;
          }
        }, closeUp);
      }
      alive = performance.now();
      monitor = window.setInterval(() => {
        const now = performance.now();
        if (now - alive > 22000) return fail('The avatar connection timed out.');
        if (!delivery && turn.stalled(now)) return fail('The avatar did not confirm the end of the reply.');
        send({ command: 'heartbeat', timestamp: Date.now() });
      }, 5000);
      void attach();
    };
    channel.onmessage = ({ data }) => {
      if (closed) return;
      alive = performance.now();
      try {
        const event = JSON.parse(data);
        if (event.command === 'playback_finished') turn.finished(event.interrupted === true);
        if (event.command === 'error') fail();
      } catch {
        fail();
      }
    };
    channel.onclose = channel.onerror = () => fail();
  }
  window.addEventListener('pagehide', close);
  void connect().catch(() => fail('Could not connect live video.'));
  return {
    close, interrupt, sync, stream,
    async checkSync(signal: AbortSignal, suggest?: (ms: number) => void, report?: (data: PlaybackReport) => void) {
      const start = generation, stalls = delivery?.stalls;
      if (!speaker || !(await speaker.whenReady(signal))) return 'Start again during a reply.';
      const path = speaker.path();
      const output = path?.output;
      const audioMs = speaker?.applied(), pictureMs = picture.applied();
      const automatic = readAutoSync() || !!phrases;
      const tracking = () => phrases ? phrases.active() : !!onReply;
      if (automatic && !tracking()) return 'Lip tracking unavailable.';
      const valid = () => !closed && start === generation && stalls === delivery?.stalls && !delivery?.stalled &&
        speaker?.path()?.output === output &&
        (automatic ? tracking() : audioMs === speaker?.applied() && pictureMs === picture.applied());
      if (!valid() || !relay || !release || (!paired() && !output)) return 'Start again during a reply.';
      const { checkLiveTiming, timingConsensus } = await import('./liveTimingCheck');
      signal.throwIfAborted();
      if (stalls !== checkedStalls) confirmTiming = undefined;
      checkedStalls = stalls;
      const confirm = confirmTiming ??= timingConsensus();
      const applied = (audioMs ?? 0) - pictureMs;
      let target: number | undefined, sampledReply: number | undefined;
      let measured: PlaybackReport | undefined;
      const message = await checkLiveTiming(video, stream, relay.context as AudioContext, signal, valid,
        output, automatic || pictureMs ? picture.paintedAt : undefined, applied, (ms, reply) => {
          target = ms;
          sampledReply = reply;
        }, () => speakingReply, automatic ? {
          subscribe(sample) {
            mouthSample = sample;
            return () => { if (mouthSample === sample) mouthSample = undefined; };
          },
          offset,
          changedAt: () => timingChangedAt,
        } : undefined, report ? { input: path?.input, report: data => { measured = data; } } : undefined);
      signal.throwIfAborted();
      if (!valid() || confirm !== confirmTiming) return 'Check interrupted. Try again.';
      if (measured) report?.(measured);
      if (automatic) return message;
      const confirmed = confirm(sampledReply ?? speakingReply, applied, target);
      if (target === undefined) return message;
      if (confirmed === undefined) return 'Possible timing shift. Check another reply to confirm.';
      suggest?.(confirmed);
      return message;
    },
    setHD: (enabled: boolean) => delivery?.setHD(enabled),
    videoStats: () => delivery && ({ ...delivery.stats(), ...timings.stats(), buffer: buffer?.stats(),
      replyPending: turn?.playbackPending, replyMs: reactions?.replyMs(), voiceMs: reactions?.voiceMs(),
      audioRate, cueStatus, connection: room.localParticipant.connectionQuality }),
    onReply(fn?: () => void) { onReply = fn; },
    measuredMouth(time: number, opening: number) { mouthSample?.(time, opening); },
    delay: offset,
    pictureReport: () => phrases?.report() ?? picture.report(),
    phraseResult: () => phrases?.result(),
    phraseStatus: () => phrases?.status(),
    get stalls() { return (delivery?.stalls ?? 0) - warmupStalls; },
    get stalled() { return !!delivery?.stalled; },
    path: () => speaker?.path(),
    adjust(ms: number) {
      // Ignore delayed callbacks after the user restored original timing.
      if (closed || !readAutoSync()) return;
      const before = offset();
      speaker?.set(Math.max(0, ms));
      picture.set(Math.max(0, -ms));
      if (offset() !== before) timingChangedAt = performance.now();
    },
  };
}
