// Owned by one call, including the time spent negotiating the voice connection.
// The image and transport can prepare early. A paid session still requires live audio.
export function videoPreparation<T>(
  load: (image: string, signal: AbortSignal, owner: string | null) => Promise<T>,
  now = () => performance.now(),
) {
  let job: { image: string; owner: string | null; controller: AbortController; ready: Promise<T>; startedAt: number } | undefined;
  function clear() {
    job?.controller.abort();
    job = undefined;
  }
  function get(image: string, owner: string | null) {
    if (job && job.image === image && job.owner === owner) return job.ready;
    clear();
    const controller = new AbortController();
    const startedAt = now();
    const ready = load(image, controller.signal, owner);
    job = { image, owner, controller, ready, startedAt };
    // A user may end the call before the player mounts to await the result.
    void ready.catch(() => {
      if (job?.controller === controller) clear();
    });
    return ready;
  }
  return { get, clear, get startedAt() { return job?.startedAt; } };
}

// Mirror LiveKit's tokenless prepareConnection HEAD while the voice call
// authenticates. A dropped hint must never delay dialing or open a room.
export function prepareVideoTransport(url: unknown, signal: AbortSignal, request = fetch) {
  if (signal.aborted || typeof url !== 'string' || !/^wss:\/\/[a-zA-Z0-9.-]+(:\d+)?\/?$/.test(url)) return;
  void request(url.replace(/^wss:/, 'https:'), {
    method: 'HEAD', mode: 'no-cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
  }).catch(() => {});
}

export async function prepareCallVideo(image: string, signal: AbortSignal, owner: string | null) {
  const access = async () => {
    const { getAuthHeaders } = await import('../../services/apiService');
    const response = await fetch('/api/native-voice/avatar/options', {
      headers: await getAuthHeaders(owner ?? undefined), signal,
    });
    const options = response.ok ? await response.json() : undefined;
    if (options?.enabled !== true) throw Error('Live video is unavailable for this account.');
    prepareVideoTransport(options.livekitUrl, signal);
  };
  const [{ image: photo }, { startVideo, photoFrame }] = await Promise.all([
    import('./portrait').then(({ readPortrait }) => readPortrait(image, signal)),
    import('./liveVideo'),
    access(),
  ]);
  signal.throwIfAborted();
  // Encode during voice setup, outside the path from microphone ready to session creation.
  return { photo, frame: photoFrame(photo), startVideo };
}

export type VideoPreparation = ReturnType<typeof videoPreparation<Awaited<ReturnType<typeof prepareCallVideo>>>>;
