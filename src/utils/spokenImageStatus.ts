import type { SpokenImageCommand } from '../../shared/spokenImageCommand';
import type { MediaJob } from '../services/mediaJobService';

export function spokenImageQueued(job: Pick<MediaJob, 'usedFallback'>, model: string) {
  return job.usedFallback
    ? `GPT Image 2.6 Flare is unavailable. Queued one image with ${model}.`
    : `Queued one image with ${model}.`;
}

export function spokenImageFinished(job: Pick<MediaJob, 'usedFallback'>, model: string) {
  return job.usedFallback
    ? `Done with ${model} after GPT Image 2.6 Flare was unavailable.`
    : `Done with ${model}.`;
}

export const SPOKEN_IMAGE_FALLBACK_STATUS = 'GPT Image 2.6 Flare is unavailable. Trying Seedream 5.5.';
export const SPOKEN_IMAGE_EXAMPLE = 'I couldn’t identify a single image to create. What should be in the picture?';

export const SPOKEN_IMAGE_BATCH = 'This voice shortcut creates one image per command. Use Image Studio for batches.';

export function spokenImageClarification(command: Exclude<SpokenImageCommand, { kind: 'image' }>) {
  return command.kind === 'clarify' && command.reason === 'count' ? SPOKEN_IMAGE_BATCH : SPOKEN_IMAGE_EXAMPLE;
}
