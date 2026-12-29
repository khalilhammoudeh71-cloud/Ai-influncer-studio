import { callPortrait } from '../../shared/callPortrait';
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

// This signal only explains routing. It must never authorize a job.
export function hostedImageNotice(role: string, text: string, replyModel: string) {
  if (role !== 'user' || callPortrait(text)) return null;
  const request = text.trim().replace(/\s+/g, ' ')
    .replace(/^(?:(?:before that|yeah|ok(?:ay)?|hey|uh+|um+|please)[,.!]* )+/i, '')
    .replace(/^(?:i (?:want|need) you to|(?:can|could|would|will) you) (?:please )?/i, '');
  if (!/^(?:send|give|show|generate|create|make|render|take) (?:me )?(?:(?:an?|one|the|your|another|same|new|profile|current) ){0,4}(?:image|photo|picture|selfie)s?\b/i.test(request)) return null;
  return `ElevenLabs hosted call · Reply model: ${replyModel}. No image request was sent. For a portrait, say “Send me a selfie.”`;
}

export function imageJobIssue(model: string, error: unknown) {
  const reason = error instanceof Error ? error.message : 'Check Jobs for the latest status.';
  return `Image job · ${model}. ${reason}`;
}
