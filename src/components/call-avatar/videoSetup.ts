import { isChunkLoadError } from '../../utils/chunkRecovery';

export function videoSetupError(error: unknown) {
  if (!(error instanceof Error)) return 'Couldn’t start video.';
  // An automatic refresh here would also hang up the active voice call.
  if (isChunkLoadError(error)) return 'The video player couldn’t load. After the call, refresh Studio and start a new video call.';
  return error.message;
}

type SetupStep = 'access' | 'photo' | 'player' | 'audio';
const setupMessages = {
  access: ['Checking video access…', 'Checking video access took too long.'],
  photo: ['Checking your call photo…', 'The call photo check took too long.'],
  player: ['Loading the video player…', 'The video player took too long to load.'],
  audio: ['Preparing call audio…', 'Audio setup took too long.'],
} as const;

// This deadline covers local preparation only. Once that is complete the
// remote session owns its own timer. Never dial a second session on timeout.
export function watchVideoSetup(
  step: () => SetupStep, show: (message: string) => void, fail: (message: string) => void,
) {
  let refresh: ReturnType<typeof setTimeout>;
  function update() {
    show(setupMessages[step()][0]);
    refresh = setTimeout(update, 1000);
  }
  refresh = setTimeout(update, 1500);
  const deadline = setTimeout(() => {
    clearTimeout(refresh);
    fail(setupMessages[step()][1]);
  }, 35000);
  return () => { clearTimeout(deadline); clearTimeout(refresh); };
}

// Owned by one call, including the time spent negotiating the voice connection.
// The image and transport can prepare early. A paid session still requires live audio.
export function videoPreparation<T>(
  load: (image: string, signal: AbortSignal, owner: string | null, step: (value: SetupStep) => void) => Promise<T>,
  now = () => performance.now(),
) {
  let job: { image: string; owner: string | null; controller: AbortController; ready: Promise<T>; startedAt: number } | undefined;
  let step: SetupStep = 'access';
  function clear() {
    job?.controller.abort();
    job = undefined;
  }
  function get(image: string, owner: string | null) {
    if (job && job.image === image && job.owner === owner) return job.ready;
    clear();
    const controller = new AbortController();
    const startedAt = now();
    step = 'access';
    const ready = load(image, controller.signal, owner, value => {
      if (!controller.signal.aborted) step = value;
    });
    job = { image, owner, controller, ready, startedAt };
    // A user may end the call before the player mounts to await the result.
    void ready.catch(() => {
      if (job?.controller === controller) clear();
    });
    return ready;
  }
  return { get, clear, get step() { return step; }, get startedAt() { return job?.startedAt; } };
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

type ConnectionEstimate = { saveData?: boolean; effectiveType?: string; downlink?: number; rtt?: number };

// Use the existing access check when the browser has no connection metrics.
// Only the buffer choice leaves this device. No extra round trip at dial time.
export function fastRelay(accessMs: number, connection?: ConnectionEstimate) {
  if (connection?.saveData || (connection?.effectiveType && connection.effectiveType !== '4g') ||
      (connection?.rtt ?? 0) > 100 || (connection?.downlink ?? Infinity) < 3) return false;
  const quickRoute = accessMs > 0 && accessMs <= 120;
  const quickNetwork = (connection?.rtt ?? 0) > 0 && (connection?.downlink ?? 0) >= 3;
  return quickRoute || quickNetwork;
}

// One face length below the chin is roughly a chest-up crop. Leave
// room for a gesture only when substantially more is in frame.
export function closePortrait(height: number, brow: number, chin: number) {
  return !(chin > brow && brow >= 0 && height - chin >= 1.4 * (chin - brow));
}

export async function prepareCallVideo(image: string, signal: AbortSignal, owner: string | null, report: (step: SetupStep) => void) {
  const pending = new Set<SetupStep>(['access', 'photo', 'player']);
  function complete(step: SetupStep) {
    pending.delete(step);
    report(pending.values().next().value ?? 'audio');
  }
  const access = async () => {
    const { getAuthHeaders } = await import('../../services/apiService');
    const headers = await getAuthHeaders(owner ?? undefined);
    const started = performance.now();
    const response = await fetch('/api/native-voice/avatar/options', { headers, signal });
    const elapsed = performance.now() - started;
    const options = response.ok ? await response.json() : undefined;
    if (options?.enabled !== true) throw Error('Live video is unavailable for this account.');
    prepareVideoTransport(options.livekitUrl, signal);
    complete('access');
    return fastRelay(elapsed, (navigator as Navigator & { connection?: ConnectionEstimate }).connection);
  };
  const [{ image: photo, pts, photoReadyAt }, { startVideo, photoFrame }, quick] = await Promise.all([
    import('./portrait').then(async ({ readPortrait }) => {
      const portrait = await readPortrait(image, signal);
      complete('photo');
      return { ...portrait, photoReadyAt: performance.now() };
    }),
    import('./liveVideo').then(player => { complete('player'); return player; }),
    access(),
  ]);
  signal.throwIfAborted();
  // Encode during voice setup, outside the path from microphone ready to session creation.
  return { photo, photoReadyAt, frame: { ...photoFrame(photo), fastRelay: quick }, startVideo,
    closeUp: closePortrait(photo.height, pts[10].y, pts[152].y) };
}

export type VideoPreparation = ReturnType<typeof videoPreparation<Awaited<ReturnType<typeof prepareCallVideo>>>>;
