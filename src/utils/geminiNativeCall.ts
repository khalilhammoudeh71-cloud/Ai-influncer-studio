import { connectReply, interruptVideoReply } from './avatarPlayback';
import { nearMic, muteInput } from './nearMic';
import { GEMINI_LIVE_MODEL } from '../../shared/nativeVoice';
import { CallTranscript } from './callTranscript';
import type { NativeCallCallbacks } from './nativeVoiceCall';

type LiveEvent = {
  setupComplete?: object;
  goAway?: object;
  serverContent?: {
    inputTranscription?: { text?: string; finished?: boolean };
    outputTranscription?: { text?: string };
    modelTurn?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] };
    interrupted?: boolean;
    turnComplete?: boolean;
    interactionStatus?: string;
  };
  toolCall?: { functionCalls?: { id: string; name: string; args?: Record<string, unknown> }[] };
  toolCallCancellation?: { ids: string[] };
};

export function geminiLiveSocketUrl(token: string) {
  if (!token.startsWith('auth_tokens/')) throw new Error('Gemini returned an invalid call token.');
  const url = new URL('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained');
  url.searchParams.set('access_token', token);
  return url;
}

export function geminiPcm(samples: Float32Array) {
  const bytes = new DataView(new ArrayBuffer(samples.length * 2));
  let binary = '';
  samples.forEach((sample, index) => {
    bytes.setInt16(index * 2, Math.round(Math.max(-32768, Math.min(32767, sample * 32768))), true);
    binary += String.fromCharCode(bytes.getUint8(index * 2), bytes.getUint8(index * 2 + 1));
  });
  return btoa(binary);
}

export class GeminiNativeCall {
  private socket?: WebSocket;
  private context?: AudioContext;
  private stream?: MediaStream;
  private capture?: AudioWorkletNode;
  private timer?: ReturnType<typeof setTimeout>;
  private controller = new AbortController();
  private closed = false;
  private ready = false;
  private muted = false;
  private suppressOutput = false;
  private receivingReply = false;
  private sources = new Set<AudioBufferSourceNode>();
  avatarOutput() { return { sources: this.sources }; }
  private tools = new Map<string, AbortController>();
  private toolIds = new Set<string>();
  private nextAudio = 0;
  private turn = 0;
  private input = '';
  private output = '';
  private transcript: CallTranscript;

  constructor(private callbacks: NativeCallCallbacks) {
    this.transcript = new CallTranscript(callbacks.message, callbacks.preview);
  }

  async start(authenticate: (signal: AbortSignal) => Promise<{ token: string; model: string }>) {
    try {
      this.callbacks.state('connecting');
      const stream = this.callbacks.nearMic ? await nearMic(this.controller.signal) : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (this.closed) { stream.getTracks().forEach(track => track.stop()); return; }
      this.stream = stream;
      this.timer = setTimeout(() => this.fail('Gemini Live did not connect. Try again.'), 22000);
      const context = this.context = new AudioContext();
      await context.resume();
      await context.audioWorklet.addModule('/voice-capture.worklet.js');
      if (this.closed) return;
      const { token, model } = await authenticate(this.controller.signal);
      if (this.closed) return;
      if (model !== GEMINI_LIVE_MODEL) throw new Error('The Gemini model selected for this call is unavailable.');
      const socket = this.socket = new WebSocket(geminiLiveSocketUrl(token));
      socket.binaryType = 'arraybuffer';
      socket.onopen = () => this.send({ setup: { model: `models/${model}` } });
      socket.onmessage = event => {
        if (this.closed) return;
        try {
          this.receive(JSON.parse(typeof event.data === 'string' ? event.data : new TextDecoder().decode(event.data)));
        } catch { this.fail('Gemini Live returned an invalid event.'); }
      };
      socket.onerror = () => this.fail('Gemini Live could not connect. Check the provider key and try again.');
      socket.onclose = () => this.fail('Gemini Live disconnected. You can start another call.');
      const capture = this.capture = new AudioWorkletNode(context, 'voice-capture');
      const silent = context.createGain();
      silent.gain.value = 0;
      capture.port.onmessage = ({ data }) => {
        if (!this.ready || this.closed || this.muted) return;
        if (socket.bufferedAmount > 256000) { this.fail('The connection cannot keep up with live audio.'); return; }
        this.send({ realtimeInput: { audio: { data: geminiPcm(data), mimeType: `audio/pcm;rate=${context.sampleRate}` } } });
      };
      context.createMediaStreamSource(stream).connect(capture).connect(silent).connect(context.destination);
    } catch (error) {
      if (!this.closed) this.fail(error instanceof Error ? error.message : 'Could not start Gemini Live.');
    }
  }

  receive(event: LiveEvent) {
    if (this.closed) return;
    if (event.setupComplete) {
      clearTimeout(this.timer);
      this.ready = true;
      this.callbacks.state('listening');
      this.callbacks.metric({ event: 'connected', source: 'provider-event', at: performance.now() });
    }
    if (event.goAway) { this.fail('Gemini Live reached its session limit. Start another call to continue.'); return; }
    for (const id of event.toolCallCancellation?.ids ?? []) this.tools.get(id)?.abort();
    for (const tool of event.toolCall?.functionCalls ?? []) void this.runTool(tool);
    const content = event.serverContent;
    if (!content) return;
    if (content.interrupted) this.interrupt();
    if (content.inputTranscription?.text) {
      this.input += content.inputTranscription.text;
      this.transcript.receive(String(this.turn), 'user', this.input, !!content.inputTranscription.finished);
    }
    if (content.outputTranscription?.text || content.modelTurn) this.receivingReply = true;
    if (!this.suppressOutput && content.outputTranscription?.text) {
      this.output += content.outputTranscription.text;
      this.transcript.receive(String(this.turn), 'model', this.output, false);
    }
    if (!this.suppressOutput) for (const part of content.modelTurn?.parts ?? []) {
      if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/pcm')) this.play(part.inlineData.data);
    }
    if (content.turnComplete && content.interactionStatus === 'IN_PROGRESS' && !this.suppressOutput) {
      if (!this.sources.size) this.callbacks.state('thinking');
      return;
    }
    if (content.turnComplete) {
      this.finishTurn();
      this.receivingReply = false;
      this.suppressOutput = false;
      if (!this.sources.size) this.callbacks.state('listening');
    }
  }

  private send(message: object) {
    if (this.closed || this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  private async runTool(tool: { id: string; name: string; args?: Record<string, unknown> }) {
    if (!tool.id || tool.name !== 'ask_studio' || this.toolIds.has(tool.id)) return;
    this.toolIds.add(tool.id);
    const controller = new AbortController();
    this.tools.set(tool.id, controller);
    // The Studio endpoint can draft a plan for review; this does not execute it.
    try {
      const result = await this.callbacks.tool(tool.name, JSON.stringify(tool.args ?? {}), controller.signal);
      if (!controller.signal.aborted) this.send({ toolResponse: { functionResponses: [{ id: tool.id, name: tool.name, response: { result } }] } });
    } catch {
      if (!controller.signal.aborted) this.send({ toolResponse: { functionResponses: [{ id: tool.id, name: tool.name, response: { error: 'Studio could not prepare a plan.' } }] } });
    } finally { this.tools.delete(tool.id); }
  }

  private play(encoded: string) {
    const context = this.context;
    if (!context) return;
    const binary = atob(encoded);
    const size = Math.floor(binary.length / 2);
    if (!size) return;
    const audio = context.createBuffer(1, size, 24000);
    const samples = audio.getChannelData(0);
    for (let i = 0; i < size; i++) {
      const pcm = binary.charCodeAt(i * 2) | binary.charCodeAt(i * 2 + 1) << 8;
      samples[i] = (pcm >= 32768 ? pcm - 65536 : pcm) / 32768;
    }
    const source = context.createBufferSource();
    source.buffer = audio;
    connectReply(this.sources, source, context.destination);
    const start = Math.max(this.nextAudio, context.currentTime);
    this.nextAudio = start + audio.duration;
    this.sources.add(source);
    source.onended = () => {
      source.disconnect();
      if (this.sources.delete(source) && !this.sources.size && !this.closed) {
        if (!this.receivingReply) this.transcript.finish();
        this.callbacks.state('listening');
      }
    };
    this.callbacks.state('speaking');
    source.start(start);
  }

  private finishTurn() {
    if (this.input) this.transcript.receive(String(this.turn), 'user', this.input);
    if (this.output && !this.suppressOutput) this.transcript.receive(String(this.turn), 'model', this.output);
    if (!this.sources.size) this.transcript.finish();
    this.input = this.output = '';
    this.turn++;
  }

  interrupt() {
    interruptVideoReply(this.sources);
    this.transcript.interrupt();
    // A completed server turn can still be playing. Stopping that tail must
    // never discard the next server turn.
    this.suppressOutput = this.receivingReply;
    this.output = '';
    for (const source of this.sources) { source.onended = null; source.stop(); source.disconnect(); }
    this.sources.clear();
    this.nextAudio = 0;
    if (!this.closed) this.callbacks.state('listening');
  }

  mute(value: boolean) {
    this.muted = value;
    muteInput(this.stream, value);
    if (value) this.send({ realtimeInput: { audioStreamEnd: true } });
  }

  sendText(value: string) {
    const text = value.trim();
    if (!text || !this.ready || !this.send({ realtimeInput: { text } })) return false;
    this.transcript.receive(`typed-${crypto.randomUUID()}`, 'user', text);
    this.callbacks.state('thinking');
    return true;
  }

  private fail(message: string) {
    if (this.closed) return;
    this.callbacks.error(message);
    this.end();
  }

  end() {
    if (this.closed) return;
    this.closed = true;
    this.interrupt();
    this.finishTurn();
    this.controller.abort();
    for (const controller of this.tools.values()) controller.abort();
    clearTimeout(this.timer);
    this.capture?.disconnect();
    this.stream?.getTracks().forEach(track => track.stop());
    this.socket?.close();
    void this.context?.close().catch(() => {});
    this.callbacks.state('idle');
  }
}
