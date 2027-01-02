import { useEffect, useState } from 'react';

export function DownloadClip({ clip }: { clip: Blob }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const href = URL.createObjectURL(clip);
    setUrl(href);
    return () => URL.revokeObjectURL(href);
  }, [clip]);
  const extension = clip.type.includes('mp4') ? 'mp4' : 'webm';
  return url ? <a download={'avatar-before-delay.' + extension} href={url} className="underline text-[#F2D58D]">
    Save original clip
  </a> : null;
}
