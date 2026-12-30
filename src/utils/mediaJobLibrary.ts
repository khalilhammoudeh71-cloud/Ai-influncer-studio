import type { MediaJob } from '../services/mediaJobService';
import type { GeneratedImage } from '../types';

export function mediaJobLibraryEntry(job: MediaJob): {personaId:string;media:GeneratedImage}|null {
  // Pre-update avatar jobs sometimes retained a usable clip on a failed review.
  const url = job.status === 'succeeded' ? job.result?.url
    : job.kind === 'avatar' && job.status === 'failed' ? job.avatarReview?.url : undefined;
  if (!job.personaClientId || !url) return null;
  const timestamp=Date.parse(job.createdAt);
  return {personaId:job.personaClientId,media:{
    id:`media-job-${job.id}-0`,url,
    prompt:job.result?.promptUsed||job.summary||'',timestamp:Number.isFinite(timestamp)?timestamp:0,
    model:job.result?.model||job.modelId||undefined,
    mediaType:job.kind==='video'||job.kind==='avatar'?'video':'image',
  }};
}
