import { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';

export function CallPhotoThumbnail({ src, className }: { src?: string; className: string }) {
  const [failed, setFailed] = useState('');
  const [fresh, setFresh] = useState('');
  useEffect(() => {
    if (!src || !src.includes('/storage/v1/object/sign/workspace-media/') && !src.startsWith('supabase-media://')) return;
    if (failed !== src && !src.startsWith('supabase-media://')) return;
    let active = true;
    void import('../../services/workspaceMediaService').then(m => m.resolvePortraitUrl(src))
      .then(url => { if (active) setFresh(url); }).catch(() => {});
    return () => { active = false; };
  }, [src, failed]);
  if (!src || (!fresh && (src === failed || src.startsWith('supabase-media://'))) || (fresh && failed === fresh))
    return <Camera aria-hidden size={20} className="text-[#E7C477]" />;
  return <img className={className} alt="" src={fresh || src} onError={() => setFailed(fresh || src)} />;
}
