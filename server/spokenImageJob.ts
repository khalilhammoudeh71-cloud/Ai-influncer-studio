import { mediaJobs, workspaceStates } from '../shared/schema';
import { createHash } from 'node:crypto';
import { resolveSpokenImageModel, sameSpokenImageCommand, spokenImageCommand } from '../shared/spokenImageCommand';
import { requiresTranscriptConfirmation } from '../shared/transcriptionQuality';

export const SPOKEN_IMAGE_JOB_PREFIX = 'spoken-image-';
export const SPOKEN_IMAGE_RECEIPT_PREFIX = 'server-spoken-image:';
export const SPOKEN_IMAGE_PRIMARY = 'openai:gpt-image-2.6-flare';
export const SPOKEN_IMAGE_FALLBACK = 'wiro:bytedance/seedream-5-5';
export const EXACT_SPOKEN_IMAGE = Symbol('verified-spoken-image');

export class SpokenImageError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function spokenImageQuoteWithinLimit(credits: number, limit: unknown) {
  const max = Number(limit);
  if (!Number.isInteger(max) || max < 1) throw new SpokenImageError(503, 'Spoken image generation needs a configured per-image credit limit.');
  if (!Number.isFinite(credits) || credits <= 0 || credits > Math.min(max, 2)) throw new SpokenImageError(403, 'That model exceeds the configured spoken-image credit limit.');
}

type Model = { id: string; name: string; provider?: string; hasReferenceImage?: boolean; hasEditVariant?: boolean };

export async function verifySpokenImageJob(input: {
  requireReferences?: boolean; finalizedTurn: unknown; prompt: unknown; requestedModel: unknown;
}, deps: {
  transcribe(): Promise<{ text?: string; logprobs?: { logprob: number }[] }>;
  catalog(): Promise<Model[]>;
  authorizeSpend(model: Model): Promise<void>;
}) {
  const original = spokenImageCommand(input.finalizedTurn);
  if (original.kind === 'clarify' && original.reason === 'count') {
    throw new SpokenImageError(422, 'This voice shortcut creates one image per command. Use Image Studio for batches.');
  }
  if (original.kind !== 'image' || input.prompt !== original.prompt || input.requestedModel !== original.requestedModel) {
    throw new SpokenImageError(400, 'Say one complete image command with a scene and the exact model name.');
  }
  const transcript = await deps.transcribe();
  const verified = spokenImageCommand(transcript.text);
  if (!Array.isArray(transcript.logprobs) || !transcript.logprobs.some(token => Number.isFinite(token?.logprob)) ||
    requiresTranscriptConfirmation(transcript, String(input.finalizedTurn)) || verified.kind !== 'image' || !sameSpokenImageCommand(original, verified)) {
    throw new SpokenImageError(422, 'I couldn’t verify the scene and model from that audio. Please repeat the full image command.');
  }
  const catalog = (await deps.catalog()).filter(model => input.requireReferences === false || model.hasReferenceImage || model.hasEditVariant);
  if (verified.requestedModel) {
    const selected = verified.requestedModel.trim().toLowerCase();
    const alias = ['gpt 2.6', 'gpt image 2.6', 'gpt 2.6 flare'].includes(selected) ? SPOKEN_IMAGE_PRIMARY
      : selected === 'seedream 5.5' ? SPOKEN_IMAGE_FALLBACK : verified.requestedModel;
    const model = resolveSpokenImageModel(alias, catalog);
    if (!model) throw new SpokenImageError(422, `“${verified.requestedModel}” is unavailable, ambiguous, or does not support persona references. Say the full model name shown in Image Studio.`);
    await deps.authorizeSpend(model);
    return { model, prompt: verified.prompt, fallback: undefined, usedFallback: false };
  }
  const primary = catalog.find(model => model.id === SPOKEN_IMAGE_PRIMARY);
  const fallback = catalog.find(model => model.id === SPOKEN_IMAGE_FALLBACK);
  const model = primary ?? fallback;
  if (!model) throw new SpokenImageError(422, 'The default image models are unavailable. Say the exact name of another supported model.');
  await deps.authorizeSpend(model);
  return { model, prompt: verified.prompt, fallback: primary ? fallback : undefined, usedFallback: !primary };
}

export function definitiveSpokenPrimaryUnavailable(error: unknown) {
  const problem = error as { status?: number; code?: string; message?: string } | undefined;
  return problem?.status === 404 && problem.code === 'model_not_found' &&
    typeof problem.message === 'string' && /not found|does not exist|unavailable/i.test(problem.message) &&
    !/access|authori[sz]|permission|policy|quota|billing|credit/i.test(problem.message);
}

export function shouldTrySpokenImageFallback(modelId: string | null, fallbackModelId: string | null, failure: { status: number; payload?: { definitiveModelUnavailable?: boolean } }) {
  return modelId === SPOKEN_IMAGE_PRIMARY && fallbackModelId === SPOKEN_IMAGE_FALLBACK
    && failure.status === 404 && failure.payload?.definitiveModelUnavailable === true;
}

export function spokenImageJobId(owner: string, pcm: Uint8Array) {
  return SPOKEN_IMAGE_JOB_PREFIX + createHash('sha256').update(JSON.stringify([owner])).update(pcm).digest('hex');
}

export function claimSpokenImageMediaJob(database: any, input: {
  jobId: string; owner: string; personaId?: string; conversationId?: string;
  verified: Awaited<ReturnType<typeof verifySpokenImageJob>>;
}) {
  const { jobId, owner, personaId, conversationId, verified } = input;
  return database.transaction(async (tx: any) => {
    const [claim] = await tx.insert(workspaceStates).values({ userId: owner, stateKey: SPOKEN_IMAGE_RECEIPT_PREFIX + jobId, value: jobId })
      .onConflictDoNothing().returning({ key: workspaceStates.stateKey });
    if (!claim) return undefined;
    const [job] = await tx.insert(mediaJobs).values({
      id: jobId, userId: owner, personaClientId: personaId || null, kind: 'image', status: 'queued',
      modelId: verified.model.id, fallbackModelId: verified.fallback?.id, usedFallback: verified.usedFallback,
      stage: verified.usedFallback ? 'GPT Image 2.6 Flare unavailable. Seedream 5.5 queued.' : 'Queued',
      request: JSON.stringify({ type: 'image', prompt: verified.prompt, aspectRatio: '9:16', count: 1, strictFidelity: true,
        ...(personaId ? { persona: { id: personaId }, imageModelId: verified.model.id } : { requestMode: 'studio', modelId: verified.model.id }),
        spokenConversationId: conversationId || null, spokenModelName: verified.model.name, spokenFallbackName: verified.fallback?.name }),
    }).returning();
    return job;
  });
}
