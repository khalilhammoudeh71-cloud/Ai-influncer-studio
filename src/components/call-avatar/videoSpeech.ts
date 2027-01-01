// Keep one synthesis for short replies. If a stream stalls after the first
// server-approved sentence, let the selected voice start while the rest arrives.
const normalized = (text: string) => text.replace(/\s+/g, ' ').trim();
export function videoSpeechOpening(signal: AbortSignal, speak: (text: string) => void) {
  let sent = '';
  let visited = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function cancel() {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
  return {
    offer(text: string, reviewed: unknown) {
      if (visited || signal.aborted) return;
      visited = true;
      const first = normalized(text);
      if (reviewed !== true || !/[.!?؟]["'”’]?$/.test(first)) return;
      signal.addEventListener('abort', cancel, { once: true });
      timer = setTimeout(() => {
        cancel();
        if (signal.aborted) return;
        sent = first;
        speak(first);
      }, 120);
    },
    finish(text: string) {
      visited = true;
      cancel();
      if (signal.aborted) return '';
      if (!sent) return text;
      const full = normalized(text);
      if (full === sent) return '';
      // A revised completion cannot safely be appended to spoken words.
      if (!full.startsWith(sent + ' ')) throw new Error('Video speech changed during playback.');
      return full.slice(sent.length + 1);
    },
  };
}
