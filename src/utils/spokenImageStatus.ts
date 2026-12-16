import type { MediaJob } from '../services/mediaJobService';

export function spokenImageQueued(job: Pick<MediaJob, 'usedFallback'>, model: string) {
  return job.usedFallback
    ? `GPT Image 2.6 Sunburst is unavailable. Queued one image with ${model}.`
    : `Queued one image with ${model}.`;
}

export function spokenImageFinished(job: Pick<MediaJob, 'usedFallback'>, model: string) {
  return job.usedFallback
    ? `Done with ${model} after GPT Image 2.6 Sunburst was unavailable.`
    : `Done with ${model}.`;
}

export const SPOKEN_IMAGE_FALLBACK_STATUS = 'GPT Image 2.6 Sunburst is unavailable. Trying Seedream 5.5.';
export const SPOKEN_IMAGE_EXAMPLE = 'Say the full image request in one turn. For example, “Generate an image of a sunset by the sea using Seedream 5.5.”';
export const SPOKEN_IMAGE_SPEAKER_REQUIRED = 'I need a clear microphone turn from your enrolled speaker to start an image. Check Speaker Lock, then repeat the request.';

export const SPOKEN_IMAGE_BATCH = 'This voice shortcut creates one image per command. Use Image Studio for batches.';
