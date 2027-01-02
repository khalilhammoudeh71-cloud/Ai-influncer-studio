type Options = {
  signal: AbortSignal;
  word: boolean;
  onSample: (file: File) => void;
  onFailure: () => void;
};

/** One microphone capture. The profile owns the signal, including during the permission prompt. */
export async function startDialectRecording({signal, word, onSample, onFailure}: Options) {
  signal.throwIfAborted();
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {echoCancellation: true, noiseSuppression: true, channelCount: 1},
  });
  let recorder: MediaRecorder | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const chunks: Blob[] = [];

  function dispose() {
    signal.removeEventListener('abort', dispose);
    clearTimeout(timeout);
    if (recorder) {
      recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
      if (recorder.state !== 'inactive') {
        try { recorder.stop(); } catch { /* Releasing the tracks also ends capture. */ }
      }
    }
    stream.getTracks().forEach(track => track.stop());
  }

  function fail() {
    dispose();
    if (!signal.aborted) onFailure();
  }

  function stop() {
    if (!recorder || recorder.state === 'inactive') return;
    try { recorder.stop(); } catch { fail(); }
  }

  try {
    signal.throwIfAborted();
    signal.addEventListener('abort', dispose, {once:true});
    const mime = ['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus']
      .find(type => MediaRecorder.isTypeSupported(type));
    const media = new MediaRecorder(stream, {mimeType: mime, audioBitsPerSecond: 48000});
    recorder = media;
    media.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    media.onerror = fail;
    media.onstop = () => {
      if (!chunks.length) return fail();
      dispose();
      if (signal.aborted) return;
      const type = media.mimeType || chunks[0].type;
      const extension = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
      const name = word ? 'Word pronunciation' : 'Dialect reference';
      onSample(new File(chunks, `${name}.${extension}`, {type}));
    };
    media.start();
    timeout = setTimeout(stop, word ? 15000 : 120000);
    return stop;
  } catch (failure) {
    dispose();
    throw failure;
  }
}
