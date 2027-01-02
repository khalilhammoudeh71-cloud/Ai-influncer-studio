// Local timing only. A cue acknowledgement does not measure visible motion.
export function videoTimings(dialStartedAt?: number, now = () => performance.now(), photoReadyAt?: number) {
  const requestedAt = now();
  let sessionAt: number | undefined;
  let frameAt: number | undefined;
  let sentAt: number | undefined;
  let cueMs: number | undefined;
  return {
    sessionReady() { sessionAt ??= now(); },
    frame() { frameAt ??= now(); },
    sendCue() {
      sentAt = now();
      cueMs = undefined;
    },
    acceptCue() {
      if (sentAt != null) cueMs = now() - sentAt;
    },
    stats: () => ({
      sessionMs: sessionAt == null ? undefined : sessionAt - requestedAt,
      streamMs: sessionAt == null || frameAt == null ? undefined : frameAt - sessionAt,
      firstFrameMs: frameAt == null ? undefined : frameAt - requestedAt,
      dialMs: frameAt == null || dialStartedAt == null ? undefined : frameAt - dialStartedAt,
      photoMs: dialStartedAt != null && photoReadyAt != null && photoReadyAt >= dialStartedAt
        ? photoReadyAt - dialStartedAt : undefined,
      cueMs,
    }),
  };
}

// An audio track can advance currentTime while the browser is still showing
// the first frame. Prefer timestamps from frames submitted to the compositor.
export function onVideoAdvancing(video: HTMLVideoElement, ready: () => void) {
  let first: number | undefined;
  let handle: number | undefined;
  let stopped = false;
  function cancel() {
    stopped = true;
    if (handle !== undefined) video.cancelVideoFrameCallback(handle);
    video.removeEventListener('timeupdate', onTimeUpdate);
  }
  function sample(time: number) {
    if (stopped || !video.videoWidth || !video.videoHeight || video.readyState < 2) return;
    if (first === undefined) first = time;
    if (time > first) {
      cancel();
      ready();
    }
  }
  const frame: VideoFrameRequestCallback = (_, { mediaTime }) => {
    handle = undefined;
    sample(mediaTime);
    if (!stopped) handle = video.requestVideoFrameCallback(frame);
  };
  function onTimeUpdate() {
    sample(video.currentTime);
  }
  if (typeof video.requestVideoFrameCallback === 'function') {
    handle = video.requestVideoFrameCallback(frame);
  } else {
    video.addEventListener('timeupdate', onTimeUpdate);
  }
  return cancel;
}

type Quality = 'low' | 'medium' | 'high';
type Subscription = {
  quality: (quality: Quality) => void;
  enabled: (enabled: boolean) => void;
};

// Watch presented video independently of the face tracker and audio clock.
// The subscription is video-only. Never reopen a paid room to refresh it.
export function watchVideoDelivery(
  video: HTMLVideoElement,
  subscription: Subscription,
  now = () => performance.now(),
  hd = false,
) {
  const preferred = () => {
    const density = video.ownerDocument?.defaultView?.devicePixelRatio || 1;
    return hd || Math.max(video.clientWidth, video.clientHeight) * density > 480 ? 'high' : 'medium';
  };
  let quality: Quality = preferred();
  subscription.quality(quality);
  let last = now(), stableSince = last, lastMedia = -1;
  let handle: number | undefined;
  let pausedAt: number | undefined;
  let stalls = 0, stalled = false, refreshed = false, hidden = false;
  let lastRefresh = -Infinity;
  let recovering = false, lastDrop = -Infinity, recoveryMs = 1200;
  let lastFrame = -Infinity;
  let sampleStart = last, sampleFrames = 0, presented = 0;
  let fps: number | undefined;
  let frameBase: number | undefined;
  let previousDisplayed: number | undefined;
  function select(next: Quality) {
    if (quality === next) return;
    subscription.quality(next);
    quality = next;
  }
  function advance(stamp: number) {
    if (stamp === lastMedia) return;
    lastMedia = stamp;
    lastFrame = last = now();
    if (stalled || stableSince === Infinity) stableSince = last;
    stalled = refreshed = false;
  }
  const frame: VideoFrameRequestCallback = (_, { mediaTime, presentedFrames }) => {
    if (presentedFrames != null) {
      frameBase ??= presentedFrames;
      presented = presentedFrames - frameBase;
    } else if (lastMedia >= 0 && mediaTime !== lastMedia) presented++;
    advance(mediaTime);
    handle = video.requestVideoFrameCallback(frame);
  };
  if (typeof video.requestVideoFrameCallback === 'function') {
    handle = video.requestVideoFrameCallback(frame);
  }
  function check() {
    const time = now();
    if (pausedAt !== undefined) {
      if (time - pausedAt < 120) return;
      subscription.enabled(true);
      pausedAt = undefined;
    }
    const doc = video.ownerDocument;
    if (doc?.hidden && doc.pictureInPictureElement !== video) {
      lastFrame = -Infinity;
      hidden = true;
      return;
    }
    if (hidden) {
      sampleStart = last = stableSince = time;
      sampleFrames = presented;
      fps = undefined;
      hidden = stalled = refreshed = false;
    }
    const stats = video.getVideoPlaybackQuality?.();
    if (handle === undefined) {
      if (!stats) { if (!recovering) select(preferred()); return; }
      const total = stats.totalVideoFrames - stats.droppedVideoFrames;
      frameBase ??= total;
      presented = total - frameBase;
      if (total > 0) advance(total);
    } else if (stats) {
      // A busy main thread can delay the frame callback while the compositor
      // keeps presenting video. Don't lower resolution for a late callback.
      const displayed = stats.totalVideoFrames - stats.droppedVideoFrames;
      if (previousDisplayed !== undefined && displayed > previousDisplayed &&
          lastMedia >= 0 && time - last >= 320) {
        lastFrame = last = time;
        if (stalled || stableSince === Infinity) stableSince = time;
        stalled = refreshed = false;
      }
      previousDisplayed = displayed;
    }
    if (time - sampleStart >= 1000) {
      fps = Math.max(0, Math.round(1000 * (presented - sampleFrames) / (time - sampleStart)));
      sampleStart = time;
      sampleFrames = presented;
    }
    const gap = time - last;
    // Ask for a smaller layer while there is still time to recover before
    // the half-second reporting threshold. Don't reset the stream here.
    // Negotiating the first keyframe is different from losing an active
    // picture. Keep the requested tier during normal startup. Still let a
    // completely stalled subscription recover after the startup grace.
    if (lastMedia < 0 && gap < 1400) return;
    // A short loss of HD gets one step down. Don't request the smallest
    // layer unless the middle layer also stalls or the freeze persists.
    if (gap >= 320 && quality !== 'low') {
      const sameGap = recovering && stableSince === Infinity;
      if (!sameGap) {
        recoveryMs = time - lastDrop < 10000 ? Math.min(recoveryMs * 2, 4800) : 1200;
        lastDrop = time;
        recovering = true;
        stableSince = Infinity;
        select(quality === 'high' && gap < 700 ? 'medium' : 'low');
      } else if (gap >= 700) {
        select('low');
      }
    }
    if (gap < 500) {
      if (gap < 320) {
        if (!recovering) select(preferred());
        else if (time - stableSince >= recoveryMs) {
          select(quality === 'low' ? 'medium' : preferred());
          stableSince = time;
          recovering = quality !== preferred();
        }
      }
      return;
    }
    if (!stalled) {
      stalled = true;
      stalls++;
    }
    // Give the lower layer a chance to arrive before requesting a fresh
    // video subscription update. Rate-limit resets during sustained loss.
    if (gap >= 1400 && !refreshed && time - lastRefresh >= 8000) {
      subscription.enabled(false);
      pausedAt = lastRefresh = time;
      refreshed = true;
    }
  }
  return {
    check,
    setHD(value: boolean) {
      hd = value;
      if (!recovering) select(preferred());
    },
    stats: () => ({ hd, width: video.videoWidth, height: video.videoHeight, fps, quality, recovering }),
    get advancing() { return !hidden && !stalled && now() - lastFrame < 500; },
    get stalls() { return stalls; },
    get stalled() { return stalled; },
    close() {
      if (handle !== undefined) video.cancelVideoFrameCallback(handle);
      if (pausedAt !== undefined) subscription.enabled(true);
      pausedAt = undefined;
    },
  };
}
