import { leaseObjectUrl } from './objectUrl';
export type VoiceSample = { name: string; base64: string; thumbnail?: string };

/** Capture a small frame without retaining an object URL or uploading the video. */
export function videoThumbnail(file: Blob, maxDim = 360, quality = 0.8, seekTime = 1): Promise<string | undefined> {
  return new Promise(resolve => {
    const video = document.createElement('video');
    const lease = leaseObjectUrl(file);
    let done = false;
    const finish = (value?: string) => {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      video.removeAttribute('src'); video.load();
      lease.release();
      resolve(value);
    };
    const timeout = setTimeout(() => finish(), 12000);
    video.muted = true; video.preload = 'auto'; video.playsInline = true;
    video.onerror = () => finish();
    const capture = () => {
      try {
        if (!video.videoWidth || !video.videoHeight) return finish();
        const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) return finish();
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL('image/jpeg', quality));
      } catch { finish(); }
    };
    video.onloadeddata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0.2) video.currentTime = Math.min(seekTime, video.duration / 2);
      else capture();
    };
    video.onseeked = capture;
    try { video.src = lease.url; } catch { finish(); }
  });
}
