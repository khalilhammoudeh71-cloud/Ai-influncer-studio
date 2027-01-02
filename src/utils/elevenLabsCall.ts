import { afterVideoReply, beforeVideoMessage } from '../../shared/videoConversation';
import { hostedDelivery, vocalLeadMs, HostedDeliveryStream } from './hostedDelivery';
import { interruptVideoReply, routedToVideo, videoReplyPending } from './avatarPlayback';
import { Conversation, type PartialOptions } from '@elevenlabs/client';
import type { NativeCallCallbacks } from './nativeVoiceCall';
import { CallTranscript } from './callTranscript';

function silence(text: string) {
  return /^(?:\.{2,}|…[.…]*)$/.test(text.replace(/\s/g, ''));
}
// Tentative transcripts may include backchannels, echoed speech or corrections.
// Only an explicit request to pause can cut a reply before a final transcript.
function asksToPause(text: string) {
  return /^(?:(?:hey|please|okay|ok)[,\s]+)?(?:stop(?: talking)?|hold on|hang on|wait(?: (?:a |one )?(?:sec(?:ond)?|minute|moment))?|pause)[\s,.!?…]*$/i.test(text.trim());
}
type Session = { endSession(): Promise<void>; setMicMuted(value: boolean): void; setVolume(value: { volume: number }): void; sendUserMessage?(text: string): void; sendContextualUpdate?(text: string, options?: { contextId: string }): void; getOutputByteFrequencyData?(): Uint8Array; getOutputVolume?(): number };
type Connect = (options: PartialOptions) => Promise<Session>;
export class ElevenLabsCall {
  private closed = false;
  private existingAudio = new Set<HTMLAudioElement>();
  private controller = new AbortController();
  private session: Session | undefined;
  private released = new WeakSet<Session>();
  private timeout: ReturnType<typeof setTimeout> | undefined;
  private transcript: CallTranscript;
  private replyMuted = false;
  private replacing = false;
  private videoCut?: { duringSpeech: boolean; quietSince?: number };
  private waitingForVideo = false;
  private userMuted = false;
  private videoCall = false;
  private output?: { context: AudioContext; gain: GainNode; analyser: AnalyserNode; player: HTMLAudioElement; samples: Uint8Array<ArrayBuffer> };
  private restoring = false;
  private mode = 'listening';
  private hostFinished = false;
  private speechSamples = 0;
  private noticedSpeech = false;
  private delivery = new HostedDeliveryStream();
  private returnedAt?: number;
  private onVideoSpeech?: () => void;
  private correctionAliases = new Map<number, string>();
  private lastGuidedReply?: string;
  private guideReply(note?: string) {
    if (!note || !this.videoCall || this.closed) return;
    try {
      this.session?.sendContextualUpdate?.('Next reply only, if relevant. Follow the caller’s request and prioritize safety. ' + note,
        { contextId: 'video-turn-style' });
    } catch { /* An optional context update must never block the caller. */ }
  }
  private beginVideoReply() {
    // The provider can switch to listening before the avatar drains.
    // Starting a new turn retires any completed transcript from that gap.
    if (this.videoCall) this.transcript.finish();
    this.returnedAt = undefined;
    const heard = () => {
      if (!this.closed && !this.replyMuted && this.onVideoSpeech === heard) this.returnedAt ??= performance.now();
    };
    this.onVideoSpeech = this.videoCall ? heard : undefined;
  }
  private interruptTranscript() {
    const elapsed = this.returnedAt === undefined ? undefined : performance.now() - this.returnedAt;
    const excerpt = elapsed === undefined ? undefined : this.delivery.excerpt(elapsed);
    this.returnedAt = this.onVideoSpeech = undefined;
    this.delivery.abandon();
    this.transcript.interrupt(excerpt, elapsed);
  }
  private finalResponse?: { event: number; id: string };
  private connected = false;
  private waiting = false;
  private counter = 0;
  private pendingTyped?: { key: string; text: string };
  private transcriptAt?: number;
  private measured = false;
  private modeMeasured = false;
  private inputKind: 'text' | 'transcript' = 'transcript';
  private userAliases = new Map<string, string>();
  private seenUsers = new Set<string>();
  private meter?: ReturnType<typeof setInterval>;
  constructor(private callbacks: NativeCallCallbacks, private connect: Connect = options => Conversation.startSession(options)) {
    this.transcript = new CallTranscript(m => callbacks.message(m), m => callbacks.preview?.(m));
  }
  private metric(event: string, source: 'provider-event' | 'browser-render' | 'client-control', ms?: number) {
    this.callbacks.metric({ event, source, at: performance.now(), ms });
  }

  // Hold the microphone at the earliest SDK lifecycle event. The user's
  // choice during setup always wins, even when the renderer falls back.
  prepareVideo(ready: Promise<void>) {
    this.videoCall = this.waitingForVideo = true;
    void ready.then(() => {
      if (this.closed) return;
      this.waitingForVideo = false;
      this.session?.setMicMuted(this.userMuted);
      if (this.connected) this.callbacks.state(this.mode);
    });
  }
  private resumeReply() {
    if (!this.replyMuted) return;
    this.videoCut = undefined;
    this.replyMuted = false;
    if (!routedToVideo(this.remotePlayer())) this.setLevel(1);
  }
  private resumeReplacement() {
    this.resumeReply();
    this.replacing = false;
  }
  private cutPendingVideo() {
    if (!this.videoCall || this.replyMuted || this.userMuted || this.pendingTyped) return;
    if (videoReplyPending(this.remotePlayer())) this.interrupt();
  }
  async start(authenticate: (signal: AbortSignal) => Promise<any>) {
    try {
      // Check permission before creating a paid provider session. The SDK owns the actual call microphone.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      stream.getTracks().forEach(track => track.stop());
      if (this.closed) return;
      this.timeout = setTimeout(() => this.fail('Call setup timed out. Try connecting again.'), 65000);
      const data = await authenticate(this.controller.signal);
      if (this.closed) return;
      if (typeof document !== 'undefined') this.existingAudio = new Set(document.querySelectorAll('audio'));
      const quotes: string[] = this.videoCall && Array.isArray(data.videoQuotes) ? data.videoQuotes : [];
      const session = await this.connect({
        conversationToken: data.token, connectionType: 'webrtc', textOnly: false,
        dynamicVariables: data.dynamicVariables, userId: data.userId,
        onConversationCreated: value => {
          if (this.closed) return this.release(value);
          this.session = value;
          if (this.userMuted || this.waitingForVideo) value.setMicMuted(true);
        },
        onConnect: () => { if (!this.closed) { this.connected = true; clearTimeout(this.timeout); if (!this.waitingForVideo) this.callbacks.state('listening'); this.metric('connected', 'client-control'); } },
        onVadScore: ({ vadScore }) => {
          if (!this.videoCall || this.closed || !this.connected || this.waitingForVideo ||
              this.userMuted || this.mode !== 'listening' || this.waiting || this.noticedSpeech) return;
          // Wait for two consecutive voiced samples. A single noise spike
          // should not trigger a gesture, nor should every pause in a sentence.
          this.speechSamples = vadScore >= .7 ? this.speechSamples + 1 : 0;
          if (this.speechSamples >= 2) {
            this.noticedSpeech = true;
            this.callbacks.attend?.();
          }
        },
        onIncomingEvent: event => {
          if (!this.videoCall || this.closed || !this.connected || this.waitingForVideo) return;
          // The SDK normalizes the next callback to just the event number.
          // Preserve the stable message identifier without retaining its text.
          if (event?.type === 'agent_response') {
            const final = event.agent_response_event;
            this.finalResponse = typeof final?.response_id === 'string'
              ? { event: final.event_id, id: final.response_id } : undefined;
            return;
          }
          if (event?.type !== 'tentative_user_transcript' || this.userMuted) return;
          const partial = event.tentative_user_transcription_event;
          const text = partial?.user_transcript;
          if (typeof text !== 'string' || !text.trim() || silence(text) || this.seenUsers.has(String(partial.event_id))) return;
          if (asksToPause(text)) this.cutPendingVideo();
          if (this.waiting || this.mode !== 'listening') return;
          // Never create a message, run a tool, or start a clone from tentative speech.
          this.callbacks.previewReaction?.(text, true);
        },
        onAgentChatResponsePart: part => {
          if (!this.videoCall || this.closed || !this.connected || this.waitingForVideo ||
              (this.replyMuted && !this.replacing && !this.videoCut)) return;
          const early = this.delivery.part(part);
          if (this.videoCut && early) this.resumeReplacement();
          if (early?.reaction) this.callbacks.reaction?.(early.reaction);
          else if (early?.text) this.callbacks.previewReaction?.(early.text, false);
        },
        onModeChange: ({ mode }) => {
          if (this.closed) return;
          const previous = this.mode; this.mode = mode;
          if (mode === 'speaking') this.hostFinished = false;
          else if (previous === 'speaking') this.hostFinished = true;
          if (mode === 'speaking') this.resetAttention();
          if (this.waitingForVideo) return;
          if (mode === 'listening') {
            // LiveKit can still drain the end of the interrupted answer here.
            // Reopen the avatar feed on actual new speech or a new response.
            if (this.videoCut) this.videoCut.quietSince ??= performance.now();
            const waitForNewReply = !!this.videoCut || (this.replacing && this.videoCall);
            if (!waitForNewReply) this.resumeReply();
            if (previous === 'speaking' && !this.replacing) {
              this.waiting = false;
              if (!this.videoCall || !videoReplyPending(this.remotePlayer())) this.transcript.finish();
            }
            if (!waitForNewReply) this.replacing = false;
          } else if (previous === 'listening' && (this.replacing || this.videoCut)) {
            // Active-speaker changes can flicker as the canceled audio drains.
            // A new reply can always resume immediately via its own text or
            // delivery cue. Accept a mode-only start after a real quiet gap.
            const cut = this.videoCut;
            if (!cut?.duringSpeech || (cut.quietSince !== undefined && performance.now() - cut.quietSince >= 160)) {
              this.resumeReplacement();
            } else cut.quietSince = undefined;
          }
          if (mode === 'speaking' && !this.videoCut && this.transcriptAt !== undefined && !this.modeMeasured) { this.modeMeasured = true; this.metric(`${this.inputKind}_to_speaking`, 'provider-event', performance.now() - this.transcriptAt); }
          this.callbacks.state(this.waiting && (mode === 'listening' || !!this.videoCut) ? 'thinking' : mode);
        },
        onMessage: ({ role, source, message, event_id }) => {
          if (this.closed) return;
          const leadMs = this.videoCall ? vocalLeadMs(message) : 0;
          const isUser = role === 'user' || source === 'user';
          if (this.waitingForVideo) return;
          // A provider silence nudge is not a caller utterance. A deliberately
          // typed ellipsis still gets the normal echo/deduplication treatment.
          if (isUser && this.videoCall && this.pendingTyped?.text !== message && silence(message)) return;
          if (!isUser) {
            const final = this.finalResponse;
            this.finalResponse = undefined;
            const responseId = final && final.event === event_id ? final.id : undefined;
            if (this.delivery.canceled(event_id, responseId)) {
              // A late final can change the event ID. Accept that alias for
              // text corrections only, never its queued words or expression.
              if (event_id !== undefined && responseId) {
                const original = this.delivery.interruptedEvent(event_id, responseId);
                if (original !== undefined) this.correctionAliases.set(event_id, String(original));
              }
              return;
            }
            const { text, reaction } = hostedDelivery(message);
            // A silence marker is not the next answer. Don't let it reopen
            // audio from a canceled turn, create a row or displace a draft.
            if (this.videoCall && silence(text)) return;
            // The new answer can start without an intermediate listening event.
            if (this.replacing || this.videoCut) this.resumeReplacement();
            const streamed = this.delivery.finish(event_id, responseId);
            if (this.videoCall && reaction && streamed !== reaction) this.callbacks.reaction?.(reaction);
            const replyKey = responseId ?? (event_id === undefined ? undefined : String(event_id));
            if (this.videoCall && replyKey !== undefined && replyKey !== this.lastGuidedReply) {
              this.lastGuidedReply = replyKey;
              this.guideReply(afterVideoReply(text, reaction ?? streamed));
            }
            message = text;
          }
          const providerKey = String(event_id ?? `local-${++this.counter}`);
          if (isUser && this.pendingTyped?.text === message) this.userAliases.set(providerKey, this.pendingTyped.key);
          const key = isUser ? this.userAliases.get(providerKey) || providerKey : providerKey;
          if (isUser && this.seenUsers.has(key)) { this.transcript.receive(key, 'user', message); if (this.pendingTyped?.key === key) this.pendingTyped = undefined; return; }
          if (isUser) {
            this.cutPendingVideo();
            this.beginVideoReply();
            this.delivery.finish();
            // Only the first committed transcript gets a turn cue. Echoes
            // of typed messages and tentative recognition are handled above.
            if (this.videoCall) this.guideReply(beforeVideoMessage(message));
            this.seenUsers.add(key); this.inputKind = 'transcript';
            this.waiting = true; this.transcriptAt = performance.now(); this.measured = false; this.modeMeasured = false;
            this.metric('user_transcript_final', 'provider-event'); this.callbacks.state('thinking');
          }
          this.transcript.receive(key, isUser ? 'user' : 'model', message, true, isUser ? 0 : leadMs);
          if (!isUser || this.pendingTyped?.text === message) this.pendingTyped = undefined;
        },
        onInterruption: ({ event_id }) => {
          if (this.closed) return;
          // A typed interruption has already flushed the previous turn.
          if (!this.replacing && !this.pendingTyped && !this.videoCut && !this.delivery.canceled(event_id)) {
            if (this.videoCall && routedToVideo(this.remotePlayer())) this.interrupt();
            else {
              interruptVideoReply(this.remotePlayer());
              this.interruptTranscript();
            }
          }
          this.metric('provider_interruption', 'provider-event');
        },
        onAgentResponseCorrection: ({ event_id, original_agent_response, corrected_agent_response }) => {
          if (this.closed) return;
          this.transcript.correct(this.correctionAliases.get(event_id) ?? String(event_id), hostedDelivery(corrected_agent_response).text,
            original_agent_response && hostedDelivery(original_agent_response).text);
        },
        onDisconnect: details => {
          if (this.closed) return;
          if (details.reason === 'error') this.callbacks.error('The voice connection was lost. Reconnect to continue this conversation.');
          this.end();
        },
        onError: () => this.fail('ElevenLabs could not continue this call. Check the selected voice and provider access, then reconnect.'),
        clientTools: {
          ...(this.videoCall ? { recall_video_reply: async ({ index }: { index?: unknown }) => {
            const valid = typeof index === 'string' && /^q[1-9]\d?$/.test(index);
            const quote = !this.closed && valid ? quotes[Number(index.slice(1)) - 1] : undefined;
            return typeof quote === 'string' ? JSON.stringify({ quote }) : 'Reply unavailable.';
          } } : {}),
          ask_studio: async parameters => {
            if (this.closed) return 'Call ended. Nothing was executed.';
            try {
              const result = await this.callbacks.tool('ask_studio', JSON.stringify(parameters), this.controller.signal);
              return this.closed ? 'Call ended. Nothing was executed.' : JSON.stringify(result);
            } catch { return 'The studio request failed. Nothing was executed.'; }
          },
        },
      });
      if (this.closed) { this.release(session); return; }
      if (this.session !== session && (this.waitingForVideo || this.userMuted)) session.setMicMuted(true);
      this.session = session;
      if (session.getOutputVolume) this.meter = setInterval(() => {
        if (!this.closed && !this.replyMuted && this.mode === 'speaking' && !this.measured && this.transcriptAt !== undefined && session.getOutputVolume!() > .05) {
          this.measured = true; this.metric(`${this.inputKind}_to_output_audio_detected`, 'browser-render', performance.now() - this.transcriptAt!);
        }
      }, 50);
    } catch (error) { if (!this.closed) this.fail(error instanceof Error ? error.message : 'Microphone or connection unavailable.'); }
  }
  private resetAttention() {
    this.speechSamples = 0;
    this.noticedSpeech = false;
  }
  mute(value: boolean) {
    if (this.closed) return;
    if (value) this.resetAttention();
    this.userMuted = value;
    this.session?.setMicMuted(this.waitingForVideo || value);
  }
  sendText(value: string): boolean {
    const text = value.trim();
    // The host can finish sending audio well before the avatar finishes
    // playing it. Only the renderer can confirm that its queue drained.
    const speaking = this.mode === 'speaking' || (this.videoCall && videoReplyPending(this.remotePlayer()));
    if (this.closed || !this.connected || this.waitingForVideo || this.replacing ||
        (this.waiting && (!speaking || this.pendingTyped?.text === text)) || !text || text.length > 4000 || !this.session?.sendUserMessage) return false;
    const key = `typed-${++this.counter}`;
    // Hand the text to the provider before discarding current playback. A
    // synchronous send failure must leave the draft and old reply intact.
    if (this.videoCall) this.guideReply(beforeVideoMessage(text));
    this.session.sendUserMessage(text);
    if (speaking) {
      this.replacing = true;
      if (!this.replyMuted) this.interrupt();
    } else this.delivery.finish();
    this.beginVideoReply();
    this.pendingTyped = { key, text }; this.seenUsers.add(key); this.inputKind = 'text';
    this.waiting = true; this.transcriptAt = performance.now(); this.measured = false; this.modeMeasured = false;
    this.transcript.receive(key, 'user', text); this.callbacks.state('thinking'); this.metric('text_sent', 'client-control');
    return true;
  }
  private setLevel(level: number) {
    if (this.output) this.output.gain.gain.value = level;
    this.session?.setVolume({volume: level});
  }

  hasVoiceSignal() {
    if (this.closed || this.replyMuted) return false;
    if (!this.output) return (this.session?.getOutputVolume?.() ?? 0) > 0.01;
    const {context, analyser, samples} = this.output;
    if (context.state !== 'running') return false;
    analyser.getByteTimeDomainData(samples);
    return samples.some(value => Math.abs(value - 128) > 1);
  }

  private closeOutput() {
    const output = this.output;
    this.output = undefined;
    if (!output) return;
    output.gain.disconnect();
    void output.context.close().catch(() => {});
  }

  // ElevenLabs attaches remote tracks as hidden audio children of body.
  // Switch only on a user gesture. Leave the original stream attached for WebRTC.
  private remotePlayer() {
    if (typeof document === 'undefined' || typeof MediaStream === 'undefined') return;
    const players = Array.from(document.querySelectorAll<HTMLAudioElement>('body > audio')).filter(audio =>
      !this.existingAudio.has(audio) && audio.style.display === 'none' &&
      audio.srcObject instanceof MediaStream && audio.srcObject.getAudioTracks().some(track => track.readyState === 'live'));
    return players.length===1 ? players[0] : undefined;
  }
  avatarOutput() {
    if (this.closed) return;
    if (this.replyMuted) {
      // Preserve the connection to this exact stream across a typed
      // interruption. The relay discards samples until the next turn.
      const player = this.videoCall ? this.remotePlayer() : undefined;
      return player && routedToVideo(player) ? { player, suppressRelay: true } : undefined;
    }
    if (!this.connected) return this.videoCall ? { waitingForTrack: true } : undefined;
    if (this.output) return this.output.context.state === 'running' ? { stream: this.remoteAudio() } : undefined;
    const player = this.remotePlayer();
    if (player) return { player, hostFinished: this.hostFinished, hostSpeaking: this.mode === 'speaking', onVideoSpeech: this.onVideoSpeech };
    return { waitingForTrack: this.videoCall, spectrum: () => this.session?.getOutputByteFrequencyData?.() };
  }
  remoteAudio() {
    if (this.closed || !this.connected) return;
    return this.remotePlayer()?.srcObject as MediaStream | undefined;
  }
  async restoreAudio() {
    if (this.closed || !this.session || !this.connected) return 'ended';
    if (this.restoring) return 'busy';
    const player = this.remotePlayer();
    if (!player) return 'missing';
    this.restoring = true;
    let pending: AudioContext | undefined;
    try {
      this.videoCut = undefined;
      this.replyMuted = false;
      this.setLevel(1);
      if (!this.output && typeof AudioContext !== 'undefined') {
        const context = pending = new AudioContext({latencyHint:'interactive'});
        const gain = context.createGain();
        const analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        const stream = player.srcObject as MediaStream;
        context.createMediaStreamSource(stream).connect(gain).connect(analyser);
        await Promise.race([context.resume(), new Promise<void>(resolve => setTimeout(resolve, 1500))]);
        if (this.closed) return 'ended';
        if (context.state === 'running' && player.srcObject === stream && player.isConnected) {
          gain.gain.value = this.replyMuted ? 0 : 1;
          analyser.connect(context.destination);
          player.muted = true;
          this.output = {context, gain, analyser, player, samples: new Uint8Array(analyser.fftSize)};
          pending = undefined;
          return 'alternate';
        }
      }
      // A second tap returns to the SDK player.
      player.muted = false;
      this.closeOutput();
      if (!player.paused) player.pause();
      await player.play();
      return this.closed ? 'ended' : 'playing';
    } catch (error) {
      if (this.closed) return 'ended';
      return error instanceof Error && error.name === 'NotAllowedError' ? 'blocked' : 'failed';
    } finally {
      void pending?.close().catch(() => {});
      this.restoring = false;
    }
  }
  // The SDK handles spoken interruptions. This control silences the current reply locally.
  interrupt() {
    if (this.closed) return;
    const at = performance.now();
    const player = this.remotePlayer();
    this.replyMuted = true;
    if (this.videoCall && routedToVideo(player)) this.videoCut = { duringSpeech: this.mode === 'speaking' };
    interruptVideoReply(player);
    if (!routedToVideo(player)) this.setLevel(0);
    this.interruptTranscript();
    this.metric('playback_muted', 'client-control', performance.now() - at);
  }
  private release(session: Session) {
    if (this.released.has(session)) return;
    this.released.add(session);
    session.setVolume({ volume: 0 });
    session.setMicMuted(true);
    void session.endSession().catch(() => {});
  }
  private fail(message: string) { if (!this.closed) { this.callbacks.error(message); this.end(); } }
  end() {
    if (this.closed) return;
    if (this.videoCall && this.hostFinished && !videoReplyPending(this.remotePlayer())) this.transcript.finish();
    else this.interruptTranscript();
    this.closed = true;
    this.correctionAliases.clear();
    this.closeOutput();
    this.controller.abort(); clearTimeout(this.timeout); clearInterval(this.meter);
    if (this.session) this.release(this.session);
    this.session = undefined;
    this.callbacks.state('idle');
  }
}
