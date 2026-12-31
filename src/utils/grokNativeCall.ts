import { connectReply, interruptVideoReply } from './avatarPlayback';
import { grokDeliveryInstructions } from '../../shared/grokDelivery';
import { GROK_MIC_THRESHOLDS, type CallPreferences } from '../../shared/voiceCallPreferences';
import { nearMic, muteInput } from './nearMic';
import { GROK_PCM_RATE, GROK_REALTIME_URL } from '../../shared/grokVoice';
import { CallTranscript } from './callTranscript';
import { PCM_CAPTURE_WORKLET } from './pcmCaptureWorklet';
import type { NativeCallCallbacks } from './nativeVoiceCall';

type GrokSession = {
  token: string;
  voice: string;
  instructions: string;
  tools: unknown[];
  history: { role: 'user' | 'assistant'; content: string }[];
};

export class GrokNativeCall {
  private controller = new AbortController();
  private socket?: WebSocket;
  private context?: AudioContext;
  private stream?: MediaStream;
  private microphoneMuted = false;
  private capture?: AudioWorkletNode;
  private timeout?: ReturnType<typeof setTimeout>;
  private sources = new Set<AudioBufferSourceNode>();
  avatarOutput() { return { sources: this.sources }; }
  private nextAudio = 0;
  private bass?: BiquadFilterNode;
  private treble?: BiquadFilterNode;

  // Subtractive EQ keeps the neutral position flat and avoids boosting peaks.
  setTone(tone = 0) {
    if (!this.context || !this.bass || !this.treble) return;
    const now = this.context.currentTime;
    this.bass.gain.setTargetAtTime(-Math.max(0, tone), now, 0.015);
    this.treble.gain.setTargetAtTime(Math.min(0, tone), now, 0.015);
  }

  private responseId?: string;
  private interruptedIds = new Set<string>();
  private blocked = false;
  private ready = false;
  private baseInstructions = '';
  private pendingUpdate?: { id: string; confirm: (session: any) => void; finish: (ok: boolean) => void };

  private waiting = false;
  private turnStarted?: number;
  private transcript: CallTranscript;
  private toolCalls = new Set<string>();
  private pendingTools = 0;
  private transcriptParts = new Map<string, string>();

  constructor(private callbacks: NativeCallCallbacks) {
    this.transcript = new CallTranscript(callbacks.message, callbacks.preview);
  }

  private send(event: object) {
    if (!this.controller.signal.aborted && this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(event));
    }
  }

  // Update the existing socket without replaying history or interrupting audio.
  updateSettings(settings: CallPreferences): Promise<boolean> {
    if (!this.ready || this.socket?.readyState !== WebSocket.OPEN) return Promise.resolve(false);
    this.pendingUpdate?.finish(false);
    const id = 'settings-' + crypto.randomUUID();
    const delivery = settings.grokDelivery;
    const instructions = this.baseInstructions + grokDeliveryInstructions(delivery);
    const speed = delivery?.speed ?? 1;
    const effort = delivery?.reasoning ?? 'high';
    const threshold = GROK_MIC_THRESHOLDS[settings.grokMicSensitivity ?? 'normal'];
    const pause = settings.grokPauseMs ?? 500;
    return new Promise(resolve => {
      const finish = (ok: boolean) => {
        clearTimeout(timeout);
        if (this.pendingUpdate?.id === id) this.pendingUpdate = undefined;
        resolve(ok);
      };
      const timeout = setTimeout(() => finish(false), 6000);
      this.pendingUpdate = { id, finish, confirm: session => {
        // A previous slider position may still be awaiting acknowledgement.
        if (session?.instructions === instructions && session.audio?.output?.speed === speed &&
            session.reasoning?.effort === effort && session.turn_detection?.threshold === threshold &&
            session.turn_detection.silence_duration_ms === pause) finish(true);
      }};
      try {
        this.send({ type: 'session.update', event_id: id, session: {
          instructions, audio: { output: { speed } }, reasoning: { effort },
          turn_detection: { type: 'server_vad', threshold, silence_duration_ms: pause },
        } });
      } catch { finish(false); }
    });
  }

  async start(authenticate: (signal: AbortSignal) => Promise<GrokSession>) {
    const signal = this.controller.signal;
    try {
      const context = this.context = new AudioContext({ sampleRate: GROK_PCM_RATE });
      // Request both while the start button's user gesture is still active.
      let playbackReady = false;
      this.timeout = setTimeout(() => this.fail(playbackReady
        ? 'The browser did not open the microphone. Check microphone access for this site or try Chrome.'
        : this.stream ? 'Audio playback did not start. Retry in a foreground tab.'
        : 'The browser did not start audio or the microphone. Retry in a foreground tab or try Chrome.'), 15000);
      const playback = context.resume().then(() => { playbackReady = true; });
      const microphone = (async () => {
        const stream = this.callbacks.nearMic ? await nearMic(this.controller.signal) : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        if (signal.aborted) { stream.getTracks().forEach(track => track.stop()); return; }
        this.stream = stream;
        this.mute(this.microphoneMuted);
        return stream;
      })();
      const [stream] = await Promise.all([microphone, playback]);
      if (signal.aborted || !stream) return;
      clearTimeout(this.timeout);
      this.timeout = setTimeout(() => this.fail(`Grok connection timed out.`), 30000);

      this.bass = context.createBiquadFilter();
      this.bass.type = 'lowshelf';
      this.bass.frequency.value = 700;
      this.treble = context.createBiquadFilter();
      this.treble.type = 'highshelf';
      this.treble.frequency.value = 1300;
      this.bass.connect(this.treble).connect(context.destination);
      this.setTone(this.callbacks.grokDelivery?.tone);
      const workletUrl = URL.createObjectURL(new Blob([PCM_CAPTURE_WORKLET], { type: 'application/javascript' }));
      try { await context.audioWorklet.addModule(workletUrl); }
      finally { URL.revokeObjectURL(workletUrl); }
      if (signal.aborted) return;
      const session = await authenticate(signal);
      if (signal.aborted) return;

      const socket = this.socket = new WebSocket(GROK_REALTIME_URL, ['xai-client-secret.' + session.token]);
      const capture = this.capture = new AudioWorkletNode(context, 'native-pcm-capture');
      context.createMediaStreamSource(stream).connect(capture);
      const silence = context.createGain();
      silence.gain.value = 0;
      capture.connect(silence).connect(context.destination);
      capture.port.onmessage = ({ data }) => {
        if (!this.ready) return;
        if (socket.bufferedAmount > 256000) { this.fail(`Grok microphone streaming fell behind. Reconnect to retry.`); return; }
        const audio = btoa(String.fromCharCode(...new Uint8Array(data)));
        this.send({ type: 'input_audio_buffer.append', audio });
      };
      socket.onopen = () => {
        this.baseInstructions = session.instructions;
        const delivery = this.callbacks.grokDelivery;
        const format = { type: 'audio/pcm', rate: context.sampleRate };
        this.send({ type: 'session.update', session: {
          voice: session.voice, instructions: session.instructions + grokDeliveryInstructions(delivery), tools: session.tools,
          ...(delivery?.reasoning ? {reasoning: {effort: delivery.reasoning}} : {}),
          turn_detection: {
            type: 'server_vad',
            threshold: GROK_MIC_THRESHOLDS[this.callbacks.grokInput?.grokMicSensitivity ?? 'normal'],
            silence_duration_ms: this.callbacks.grokInput?.grokPauseMs ?? 500,
          },
          audio: { input: { format, transcription: { model: 'grok-transcribe' } }, output: { format, ...(delivery?.speed ? {speed: delivery.speed} : {}) } },
        } });
      };
      socket.onmessage = ({ data }) => {
        if (signal.aborted) return;
        try {
          const event = JSON.parse(data);
          if (event.type === 'session.updated' && this.ready) {
            this.pendingUpdate?.confirm(event.session);
          } else if (event.type === 'session.updated') {
            if (event.session?.voice !== session.voice) { this.fail(`Grok did not confirm the selected custom voice.`); return; }
            for (const turn of session.history || []) this.send({ type: 'conversation.item.create', item: {
              type: 'message', role: turn.role, content: [{ type: turn.role === 'user' ? 'input_text' : 'output_text', text: turn.content }],
            } });
            clearTimeout(this.timeout);
            this.ready = true;
            this.callbacks.state('listening');
            this.callbacks.metric({ event: 'connected', source: 'client-control', at: performance.now() });
          } else {
            this.receive(event);
          }
        } catch { this.fail(`Grok sent an invalid call event.`); }
      };
      socket.onerror = () => this.fail(`Could not connect to Grok. Check voice access and retry.`);
      socket.onclose = () => this.fail('Grok disconnected. Reconnect to continue.');
    } catch (error) {
      this.fail(error instanceof Error ? error.message : `Could not start Grok.`);
    }
  }

  private receive(event: any) {
    switch (event.type) {
      case 'error':
        // A late rejection for a superseded edit must not end the call.
        if (typeof event.error?.event_id === 'string' && event.error.event_id.startsWith('settings-') &&
            event.error.event_id !== this.pendingUpdate?.id) break;
        if (this.pendingUpdate && (event.error?.event_id === this.pendingUpdate.id ||
            (!event.error?.event_id && event.error?.code !== 'response_cancel_not_active'))) {
          this.pendingUpdate.finish(false);
          break;
        }
        if (event.error?.code !== 'response_cancel_not_active') this.fail(`Grok rejected the call configuration or an event. Check the saved voice and retry.`);
        break;
      case 'input_audio_buffer.speech_started':
        this.stopReply();
        break;
      case 'input_audio_buffer.speech_stopped':
        this.turnStarted = performance.now();
        this.waiting = true;
        this.callbacks.state('thinking');
        break;
      case 'conversation.item.input_audio_transcription.completed':
        if (typeof event.transcript === 'string') this.transcript.receive(event.item_id, 'user', event.transcript);
        break;
      case 'response.created':
        if (this.interruptedIds.has(event.response?.id)) break;
        this.responseId = event.response?.id;
        this.blocked = false;
        this.waiting = true;
        this.callbacks.state('thinking');
        break;
      case 'response.output_audio.delta':
      case 'response.audio.delta':
        if (!this.isInterrupted(event.response_id)) this.play(event.delta);
        break;
      case 'response.output_audio_transcript.delta':
      case 'response.audio_transcript.delta': {
        const id = event.item_id || this.responseId || 'reply';
        if (!this.isInterrupted(event.response_id) && typeof event.delta === 'string') {
          const text = (this.transcriptParts.get(id) || '') + event.delta;
          this.transcriptParts.set(id, text);
          this.transcript.receive(id, 'model', text, false);
        }
        break;
      }
      case 'response.output_audio_transcript.done':
      case 'response.audio_transcript.done':
        if (!this.isInterrupted(event.response_id) && typeof event.transcript === 'string') {
          const id = event.item_id || this.responseId || 'reply';
          this.transcriptParts.delete(id);
          this.transcript.receive(id, 'model', event.transcript);
        }
        break;
      case 'response.function_call_arguments.done':
        if (!this.isInterrupted(event.response_id)) void this.handleTool(event);
        break;
      case 'response.done':
        this.completeResponse(event.response?.id);
        break;
    }
  }

  private completeResponse(id?: string) {
    if (this.isInterrupted(id)) return;
    for (const [item, text] of this.transcriptParts) this.transcript.receive(item, 'model', text);
    this.transcriptParts.clear();
    this.waiting = this.pendingTools > 0;
    this.finishPlayback();
  }

  private isInterrupted(id?: string) {
    return this.blocked || Boolean(id && this.interruptedIds.has(id));
  }

  private async handleTool(event: { call_id: string; name: string; arguments: string; response_id?: string }) {
    if (event.name !== 'ask_studio' || !event.call_id || this.toolCalls.has(event.call_id)) return;
    this.toolCalls.add(event.call_id);
    this.pendingTools++;
    this.waiting = true;
    let result: unknown;
    try { result = await this.callbacks.tool(event.name, event.arguments, this.controller.signal); }
    catch { result = { error: 'Studio request failed.' }; }
    this.pendingTools--;
    if (this.controller.signal.aborted || this.isInterrupted(event.response_id)) return;
    this.send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: event.call_id, output: JSON.stringify(result) } });
    this.send({ type: 'response.create' });
  }

  private play(base64: string, sampleRate?: number) {
    const context = this.context;
    if (!context) return;
    const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
    if (bytes.length < 2 || bytes.length % 2) return;
    const buffer = context.createBuffer(1, bytes.length / 2, sampleRate || context.sampleRate);
    const samples = buffer.getChannelData(0);
    const pcm = new DataView(bytes.buffer);
    for (let i = 0; i < samples.length; i++) samples[i] = pcm.getInt16(i * 2, true) / 32768;

    const source = context.createBufferSource();
    source.buffer = buffer;
    connectReply(this.sources, source, this.bass ?? context.destination);
    this.sources.add(source);
    const at = this.nextAudio > context.currentTime ? this.nextAudio : context.currentTime;
    this.nextAudio = at + buffer.duration;
    source.onended = () => { source.disconnect(); this.sources.delete(source); this.finishPlayback(); };
    source.start(at);
    this.callbacks.state('speaking');
    if (this.turnStarted !== undefined) {
      const now = performance.now();
      this.callbacks.metric({ event: 'turn_to_audio_scheduled', source: 'client-control', at: now, ms: now - this.turnStarted });
      this.turnStarted = undefined;
    }
  }

  private finishPlayback() {
    if (!this.waiting && !this.sources.size && this.ready) {
      this.transcript.finish();
      this.callbacks.state('listening');
    }
  }

  private clearAudio() {
    for (const source of this.sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    this.sources.clear();
    this.nextAudio = 0;
  }

  private stopReply() {
    interruptVideoReply(this.sources);
    if (this.responseId) this.interruptedIds.add(this.responseId);
    this.blocked = true;
    this.waiting = false;
    this.clearAudio();
    this.transcript.interrupt();
    this.transcriptParts.clear();
    this.finishPlayback();
  }

  interrupt() {
    if (this.waiting && this.responseId) this.send({ type: 'response.cancel', response_id: this.responseId });
    this.stopReply();
  }

  // Stop local playback before opening the mic, without waiting for remote speech detection.
  takeTurn() {
    if (!this.ready || !this.microphoneMuted) return;
    if (this.sources.size) this.interrupt();
    this.mute(false);
  }

  mute(muted: boolean) {
    this.microphoneMuted = muted;
    muteInput(this.stream, muted);
  }

  sendText(value: string) {
    const text = value.trim();
    if (!this.ready || this.waiting || this.sources.size || !text || text.length > 4000) return false;
    this.blocked = false;
    this.waiting = true;
    this.turnStarted = performance.now();
    this.transcript.receive(crypto.randomUUID(), 'user', text);
    this.send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
    this.send({ type: 'response.create' });
    this.callbacks.state('thinking');
    return true;
  }

  private fail(message: string) {
    if (this.controller.signal.aborted) return;
    this.callbacks.error(message);
    this.end();
  }

  end() {
    if (this.controller.signal.aborted) return;
    this.controller.abort();
    this.ready = false;
    this.pendingUpdate?.finish(false);
    clearTimeout(this.timeout);
    this.socket?.close();
    if (this.capture) { this.capture.port.onmessage = null; this.capture.disconnect(); }
    this.stream?.getTracks().forEach(track => track.stop());
    this.clearAudio();
    this.transcript.interrupt();
    void this.context?.close().catch(() => undefined);
    this.callbacks.state('idle');
  }
}
