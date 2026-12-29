export const LIP_SYNC_MAX_BYTES = 50_000_000;
export const LIP_SYNC_ACCEPT = 'video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v';

export function lipSyncVideo(file: File): Blob {
  if (!file.size) throw new Error('The selected video is empty.');
  if (file.size > LIP_SYNC_MAX_BYTES) {
    throw new Error(`This video is ${(file.size / 1e6).toFixed(1)} MB. Choose a video up to 50 MB.`);
  }
  const formats: Record<string,string> = {
    mov:'video/quicktime', mp4:'video/mp4', m4v:'video/mp4', webm:'video/webm',
  };
  const type = file.type.toLowerCase().split(';')[0];
  if (Object.values(formats).includes(type)) return file;
  const inferred = formats[file.name.split('.').pop()?.toLowerCase() || ''];
  if (inferred && (!type || type === 'application/octet-stream' || type === 'video/x-m4v')) {
    return file.slice(0, file.size, inferred);
  }
  throw new Error('Choose an MP4, MOV or WebM video for lip-sync.');
}
