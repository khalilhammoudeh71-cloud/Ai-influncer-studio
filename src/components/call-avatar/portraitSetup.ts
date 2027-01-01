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
