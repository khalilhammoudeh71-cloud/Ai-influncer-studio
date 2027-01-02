// Give MediaPipe a stream as soon as the response headers arrive. Its WASM
// runtime can download and initialize while the model body is in flight.
export async function loadFaceModel<T>(
  signal: AbortSignal,
  create: (reader: ReadableStreamDefaultReader<Uint8Array>) => Promise<T>,
  request = fetch,
) {
  signal.throwIfAborted();
  const response = await request('/skin/face_landmarker.task', { signal });
  if (!response.ok || !response.body) throw Error('Couldn’t load the photo checker. Retry video.');
  const reader = response.body.getReader();
  try {
    return await create(reader);
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

// Only an unused detector can wait for a dial. Never prefetch a person's
// image, keep a detector after use, or share it across concurrent requests.
export function standbyDetector<Model extends { close(): void }>(open: (signal: AbortSignal) => Promise<Model>) {
  let spare: { ready: Promise<Model>; abort: AbortController; expiry: ReturnType<typeof setTimeout> } | undefined;
  return {
    warm() {
      if (spare) return;
      const abort = new AbortController();
      const ready = open(abort.signal);
      const expiry = setTimeout(() => {
        spare = undefined;
        abort.abort();
        void ready.then(model => model.close()).catch(() => {});
      }, 30000);
      spare = { ready, abort, expiry };
      void ready.catch(() => {
        clearTimeout(expiry);
        if (spare?.abort === abort) spare = undefined;
      });
    },
    async take(signal: AbortSignal) {
      signal.throwIfAborted();
      if (!spare) return open(signal);
      const { ready, abort, expiry } = spare;
      spare = undefined;
      clearTimeout(expiry);
      const stop = () => abort.abort();
      signal.addEventListener('abort', stop, { once: true });
      try {
        const model = await ready;
        if (signal.aborted) {
          model.close();
          signal.throwIfAborted();
        }
        return model;
      } catch {
        signal.throwIfAborted();
        return open(signal);
      } finally {
        signal.removeEventListener('abort', stop);
      }
    },
  };
}

// Face validation needs both the decoded reference and the local detector.
// Start both on dial. Never share photos or detector state between callers.
export async function withPortraitDetector<Image, Model extends { close(): void }, Result>(
  decode: () => Promise<Image>, open: () => Promise<Model>,
  detect: (image: Image, model: Model) => Promise<Result>, signal: AbortSignal,
): Promise<Result> {
  signal.throwIfAborted();
  const detector = open();
  try {
    const [photo, model] = await Promise.all([decode(), detector]);
    signal.throwIfAborted();
    return await detect(photo, model);
  } finally {
    // A bad link can fail before the detector finishes loading.
    void detector.then(model => model.close()).catch(() => {});
  }
}
