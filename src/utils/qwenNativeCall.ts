import type { QwenProbe } from './qwenProbe';
import { nearMic, muteInput } from './nearMic';
import type { NativeCallCallbacks } from './nativeVoiceCall';
import { CallTranscript } from './callTranscript';

type QwenSession = { sdp: string; voice: string; instructions: string };

function waitForIce(peer: RTCPeerConnection, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const stop = (error?: Error) => {
      clearTimeout(timer);
      peer.removeEventListener('icegatheringstatechange', check);
      signal.removeEventListener('abort', abort);
      if (error) reject(error); else resolve();
    };
    const check = () => { if (peer.iceGatheringState === 'complete') stop(); };
    const abort = () => stop(new Error('Call ended.'));
    const timer = setTimeout(() => stop(new Error('Qwen WebRTC network setup timed out.')), 12000);
    peer.addEventListener('icegatheringstatechange', check);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort(); else check();
  });
}

export class QwenNativeCall {
  private controller = new AbortController();
  private peer?: RTCPeerConnection;
  private sender?: RTCRtpSender;
  private stream?: MediaStream;
  private microphoneMuted = false;
  private audio?: HTMLAudioElement;
  private channel?: RTCDataChannel;
  private channels = new Set<RTCDataChannel>();
  private session?: QwenSession;
  private initializing = false;
  private attaching = false;
  private ready = false;
  private timer?: ReturnType<typeof setTimeout>;
  private activeResponse?: string;
  private cancelled = new Set<string>();
  private text = new Map<string, string>();
  private speechEnded?: number;
  private playbackStarted = false;
  private transcript: CallTranscript;

  constructor(private callbacks: NativeCallCallbacks, private probe?:QwenProbe, private report?:(s:string)=>void) {
    this.transcript = new CallTranscript(callbacks.message, callbacks.preview);
  }

  private send(event: object) {
    if (!this.controller.signal.aborted && this.channel?.readyState === 'open') {
      this.channel.send(JSON.stringify({ event_id: `event_${crypto.randomUUID()}`, ...event }));
    }
  }

  async start(authenticate: (signal: AbortSignal, sdp: string) => Promise<QwenSession>) {
    const signal = this.controller.signal;
    try {
      const stream = this.probe ? await this.probe.input(signal) : this.callbacks.nearMic ? await nearMic(this.controller.signal, active => this.duck(active)) : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (signal.aborted) { stream.getTracks().forEach(track => track.stop()); return; }
      this.stream = stream;
      this.mute(this.microphoneMuted);
      const peer = this.peer = new RTCPeerConnection();
      this.sender = peer.addTransceiver('audio', { direction: 'sendrecv' }).sender;
      const audio = this.audio = new Audio();
      audio.autoplay = true;
      audio.muted = true;
      peer.ontrack = event => {
        if (signal.aborted || event.track.kind !== 'audio') return;
        if(this.probe){audio.volume=0;this.probe.listen(new MediaStream([event.track]),event.receiver);}
        audio.srcObject = event.streams[0] || new MediaStream([event.track]);
      };
      peer.onconnectionstatechange = () => {
        if (['failed', 'disconnected', 'closed'].includes(peer.connectionState)) this.fail('Qwen WebRTC disconnected. Reconnect to continue.');
      };
      peer.ondatachannel = event => this.bindChannel(event.channel);
      this.bindChannel(peer.createDataChannel('oai-events'));
      this.timer = setTimeout(() => this.fail('Qwen Realtime connection timed out.'), 35000);
      await peer.setLocalDescription(await peer.createOffer());
      await waitForIce(peer, signal);
      if (signal.aborted) return;
      const offer = peer.localDescription?.sdp;
      if (!offer) throw new Error('Could not create a Qwen WebRTC offer.');
      this.session = await authenticate(signal, offer);
      if (signal.aborted) return;
      await peer.setRemoteDescription({ type: 'answer', sdp: this.session.sdp });
    } catch (error) {
      this.fail(error instanceof Error ? error.message : 'Could not start Qwen Realtime.');
    }
  }

  private bindChannel(channel: RTCDataChannel) {
    this.channels.add(channel);
    channel.onmessage = ({ data }) => {
      if (this.controller.signal.aborted) return;
      void Promise.resolve().then(() => this.receive(JSON.parse(data), channel))
        .catch(() => this.fail('Could not initialize or read the Qwen Realtime session.'));
    };
    channel.onclose = () => { if (channel === this.channel) this.fail('Qwen Realtime disconnected.'); };
  }

  private async receive(event: any, channel: RTCDataChannel) {
    if (this.controller.signal.aborted) return;
    if (event.type === 'error') { this.fail('Qwen rejected the session or a call event. Check the saved voice and workspace access.'); return; }
    if (event.type === 'session.created' && this.session && !this.initializing) {
      this.initializing = true;
      this.channel = channel;
      this.send({ type: 'session.update', session: {
        modalities: ['text', 'audio'], voice: this.session.voice, instructions: this.session.instructions,
        turn_detection: { type: 'server_vad', threshold: 0.72, ...(this.probe?.mode.includes('fast')?{silence_duration_ms:550}:{}) }, input_audio_transcription: { model: 'qwen3-asr-flash-realtime' },
      } });
    }
    if (event.type === 'session.updated' && this.initializing && !this.attaching && !this.ready) {
      if (event.session?.voice !== this.session?.voice) { this.fail('Qwen did not confirm the enrolled voice.'); return; }
      const track = this.stream?.getAudioTracks()[0];
      if (!track || !this.sender) throw new Error('Missing microphone track.');
      this.attaching = true;
      await this.sender.replaceTrack(track);
      if (this.controller.signal.aborted) return;
      this.ready = true;
      this.probe?.run(result=>{this.end();this.report?.(result);});
      clearTimeout(this.timer);
      this.callbacks.state('listening');
      this.callbacks.metric({ event: 'connected', source: 'client-control', at: performance.now() });
    }
    if (!this.ready) return;
    if(['input_audio_buffer.speech_stopped','response.created','response.audio_transcript.delta','response.audio.delta'].includes(event.type))this.probe?.mark(event.type);
    switch (event.type) {
      case 'input_audio_buffer.speech_started':
        this.interrupt(false);
        break;
      case 'input_audio_buffer.speech_stopped':
        this.speechEnded = performance.now();
        this.callbacks.state('thinking');
        break;
      case 'conversation.item.input_audio_transcription.completed':
        if (typeof event.transcript === 'string') this.transcript.receive(event.item_id, 'user', event.transcript);
        break;
      case 'response.created':
        this.duck(false);
        if (this.cancelled.has(event.response?.id)) break;
        this.activeResponse = event.response?.id;
        this.playbackStarted = false;
        if (this.audio) this.audio.muted = false;
        break;
      case 'response.audio_transcript.delta':
        if (!this.activeResponse || (event.response_id && event.response_id !== this.activeResponse) || typeof event.delta !== 'string') break;
        this.transcript.receive(event.item_id, 'model', this.appendText(event.item_id, event.delta), false);
        this.beginPlayback();
        break;
      case 'response.audio_transcript.done':
        if (!this.activeResponse || (event.response_id && event.response_id !== this.activeResponse) || typeof event.transcript !== 'string') break;
        this.transcript.receive(event.item_id, 'model', event.transcript);
        this.text.delete(event.item_id);
        this.beginPlayback();
        break;
      case 'response.done':
        if (event.response?.id && event.response.id !== this.activeResponse) break;
        this.activeResponse = undefined;
        this.text.clear();
        this.playbackStarted = false;
        this.transcript.finish();
        this.callbacks.state('listening');
        break;
    }
  }

  private appendText(id: string, delta: string) {
    const text = (this.text.get(id) || '') + delta;
    this.text.set(id, text);
    return text;
  }

  private beginPlayback() {
    if (!this.probe && this.audio && !this.playbackStarted) {
      this.playbackStarted = true;
      this.audio.muted = false;
      void this.audio.play().catch(() => this.fail('The browser blocked Qwen call audio. Reconnect to retry.'));
      this.callbacks.state('speaking');
      const at = performance.now();
      this.callbacks.metric({ event: 'response_transcript_started', source: 'provider-event', at,
        ms: this.speechEnded === undefined ? undefined : at - this.speechEnded });
    }
  }

  private restoreTimer?: ReturnType<typeof setTimeout>;
  // Yield locally before the remote VAD confirms a turn. A false trigger
  // only lowers volume briefly and never cancels or edits the transcript.
  private duck(active: boolean) {
    clearTimeout(this.restoreTimer);
    if (!this.audio) return;
    this.audio.volume = this.probe ? 0 : 1;
    if (!active || !this.ready || this.audio.muted || this.microphoneMuted) return;
    this.audio.volume = 0.18;
    this.restoreTimer = setTimeout(() => this.duck(false), 650);
  }

  interrupt(manual = true) {
    if (!this.ready) return;
    this.duck(false);
    if (this.activeResponse) {
      this.cancelled.add(this.activeResponse);
      if (manual) this.send({ type: 'response.cancel' });
      this.activeResponse = undefined;
    }
    this.playbackStarted = false;
    if (this.audio) this.audio.muted = true;
    this.transcript.interrupt();
    this.text.clear();
    this.callbacks.state('listening');
  }

  // Stop local playback before opening the mic, without waiting for remote speech detection.
  takeTurn() {
    if (!this.ready || !this.microphoneMuted) return;
    if (this.activeResponse || this.playbackStarted) this.interrupt();
    this.mute(false);
  }

  mute(value: boolean) { this.microphoneMuted = value; muteInput(this.stream, value); }
  sendText(_value: string) { return false; }

  private fail(message: string) {
    if (this.controller.signal.aborted) return;
    this.callbacks.error(message);
    this.end();
  }

  end() {
    if (this.controller.signal.aborted) return;
    this.duck(false);
    this.controller.abort();
    this.ready = false;
    clearTimeout(this.timer);
    this.transcript.interrupt();
    if (this.audio) { this.audio.muted = true; this.audio.pause(); this.audio.srcObject = null; }
    this.channels.forEach(channel => channel.close());
    this.peer?.getReceivers().forEach(receiver => receiver.track?.stop());
    this.peer?.close();
    this.stream?.getTracks().forEach(track => track.stop());
    this.callbacks.state('idle');
  }
}
