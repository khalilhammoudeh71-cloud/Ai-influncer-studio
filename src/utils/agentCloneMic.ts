import { SampleMeter, type CaptureKind } from './agentCallClone';
import { VoiceAudioBuffer, wavDataUrl } from './voiceAudioCapture';

// No connection to remote playback or call history. Start a new worklet for
// each phase so queued sample frames cannot become a confirmation.
export async function openCloneMic(signal: AbortSignal) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  let context: AudioContext | undefined;
  const close = () => {
    signal.removeEventListener('abort', close);
    stream.getTracks().forEach((t) => t.stop());
    if (context && context.state !== 'closed') void context.close().catch(() => {});
  };
  try {
    signal.throwIfAborted();
    signal.addEventListener('abort', close, { once: true });
    const ctx = new AudioContext();
    context = ctx;
    await ctx.resume();
    await ctx.audioWorklet.addModule('/voice-capture.worklet.js');
    signal.throwIfAborted();
    const source = ctx.createMediaStreamSource(stream);
    const silent = ctx.createGain();
    silent.gain.value = 0;
    silent.connect(ctx.destination);

    function record(kind: CaptureKind, progress?: (seconds: number, ready: boolean) => void) {
      return new Promise<string>((resolve, reject) => {
        signal.throwIfAborted();
        const node = new AudioWorkletNode(ctx, 'voice-capture');
        const meter = new SampleMeter(kind);
        const buffer = new VoiceAudioBuffer(ctx.sampleRate, 62000);
        const stop = () => {
          clearTimeout(timer);
          signal.removeEventListener('abort', abort);
          node.port.onmessage = null;
          node.port.close();
          source.disconnect();
          node.disconnect();
          buffer.clear();
        };
        const abort = () => {
          stop();
          reject(signal.reason);
        };
        const fail = () => {
          stop();
          reject(
            new Error(
              kind === 'sample' ? 'I didn’t hear enough clear speech.' : 'I didn’t hear a confirmation.'
            )
          );
        };
        const timer = setTimeout(fail, kind === 'sample' ? 65000 : 12000);
        signal.addEventListener('abort', abort, { once: true });
        let shown = -1;
        node.port.onmessage = ({ data }) => {
          const tick = meter.frame(data, ctx.sampleRate);
          buffer.push(data, tick.end);
          if (tick.expired) {
            fail();
            return;
          }
          if (tick.done) {
            try {
              const audio = buffer.wavSince(tick.start, tick.trim, kind === 'sample' ? 24000 : 16000);
              if (!audio) throw new Error('No recording was captured.');
              resolve(wavDataUrl(audio));
            } catch (error) {
              reject(error);
            } finally {
              stop();
            }
          } else if (tick.seconds !== shown) {
            shown = tick.seconds;
            progress?.(tick.seconds, tick.ready);
          }
        };
        source.connect(node).connect(silent);
      });
    }
    return { record, close };
  } catch (error) {
    close();
    throw error;
  }
}

// Keep the command prompts separate from the recording and the assistant's
// active voice. Visible instructions also work on devices without synthesis.
export async function cloneCue(text: string, signal: AbortSignal) {
  signal.throwIfAborted();
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  await new Promise<void>((resolve) => {
    const cue = new SpeechSynthesisUtterance(text);
    cue.lang = 'en-US';
    const done = () => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      cue.onend = cue.onerror = null;
      resolve();
    };
    const cancel = () => {
      done();
      speechSynthesis.cancel();
    };
    const timeout = setTimeout(cancel, 18000);
    signal.addEventListener('abort', cancel, { once: true });
    cue.onend = cue.onerror = done;
    try {
      speechSynthesis.speak(cue);
    } catch {
      done();
    }
  });
  await new Promise((resolve) => setTimeout(resolve, 350));
  signal.throwIfAborted();
}
