// Owned by one call, including the time spent negotiating the voice connection.
// This prepares local assets only. The paid session still requires live audio.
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

export async function prepareCallVideo(image: string, signal: AbortSignal, owner: string | null) {
  const access = async () => {
    const { getAuthHeaders } = await import('../../services/apiService');
    const response = await fetch('/api/native-voice/avatar/options', {
      headers: await getAuthHeaders(owner ?? undefined), signal,
    });
    if (!response.ok || (await response.json()).enabled !== true)
      throw Error('Live video is unavailable for this account.');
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
