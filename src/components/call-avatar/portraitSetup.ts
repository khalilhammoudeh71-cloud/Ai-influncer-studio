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
