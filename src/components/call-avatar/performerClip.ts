// Callers supply only the LiveKit performer's isolated stream. Snapshot its
// pair so no track added later can enter the recording. Never stop the tracks.
function recordPair(stream: MediaStream, signal?: AbortSignal) {
  if (typeof MediaRecorder === 'undefined' || signal?.aborted) return;
  const tracks = stream.getTracks();
  const audio = tracks.find(t => t.kind === 'audio'), video = tracks.find(t => t.kind === 'video');
  if (tracks.length !== 2 || audio?.readyState !== 'live' || video?.readyState !== 'live') return;
  try {
    const recorder = new MediaRecorder(new MediaStream([audio, video]));
    const chunks: Blob[] = [];
    let deadline: ReturnType<typeof setTimeout> | undefined;
    function stop() {
      clearTimeout(deadline);
      signal?.removeEventListener('abort', stop);
      if (recorder.state !== 'inactive') recorder.stop();
    }
    const clip = new Promise<Blob | undefined>(resolve => {
      recorder.ondataavailable = e => { if (e.data.size && !signal?.aborted) chunks.push(e.data); };
      recorder.onerror = () => { stop(); resolve(undefined); };
      recorder.onstop = () => {
        stop();
        resolve(chunks.length && !signal?.aborted ? new Blob(chunks, { type: chunks[0].type }) : undefined);
      };
    });
    recorder.start();
    signal?.addEventListener('abort', stop, { once: true });
    if (signal) deadline = setTimeout(stop, 14000);
    return {
      stop,
      async finish() {
        stop();
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const result = await Promise.race([clip, new Promise<undefined>(resolve => {
            timer = setTimeout(() => resolve(undefined), 1500);
          })]);
          return signal?.aborted ? undefined : result;
        } finally { clearTimeout(timer); }
      },
    };
  } catch {
    return undefined;
  }
}

// A live call requires a fresh opt-in and a cancellation signal for every clip.
export function recordPerformer(stream: MediaStream, signal: AbortSignal) {
  return recordPair(stream, signal);
}

// The generated, mic-free greeting has its own duration and cleanup.
export function bufferGreeting(stream: MediaStream) {
  return recordPair(stream);
}
