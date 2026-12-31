import { callPortrait } from '../shared/callPortrait';
import { mediaJobs, workspaceStates } from '../shared/schema';
import { createHash } from 'node:crypto';
import { resolveSpokenImageModel, spokenImageCommand, type SpokenImagePrice } from '../shared/spokenImageCommand';

export const SPOKEN_IMAGE_JOB_PREFIX = 'spoken-image-';
export const SPOKEN_IMAGE_RECEIPT_PREFIX = 'server-spoken-image:';
export const SPOKEN_IMAGE_PRIMARY = 'openai:gpt-image-2.6-flare';
export const SPOKEN_IMAGE_FALLBACK = 'wiro:bytedance/seedream-5-5';
export const EXACT_SPOKEN_IMAGE = Symbol('verified-spoken-image');

export class SpokenImageError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// activate-wallet.sql converts each old credit to four wallet credits.
export function spokenImageLimit(limit: unknown, wallet: boolean) {
  const max = Number(limit);
  return Number.isSafeInteger(max) && max > 0 ? Math.min(max, wallet ? 8 : 2) : null;
}

export function spokenImageQuoteWithinLimit(credits: number, configured: unknown, wallet = false) {
  return checkPrice(credits, spokenImageLimit(configured, wallet));
}

function checkPrice(credits: number, limit: number | null) {
  if (!limit) throw new SpokenImageError(503, 'Spoken image generation needs a configured per-image credit limit.');
  if (!Number.isSafeInteger(credits) || credits <= 0 || credits > limit) throw new SpokenImageError(403, 'That model exceeds the configured spoken-image credit limit.');
  return limit;
}

function approvedAmount(prices: unknown, id: string, maximum: number): number | undefined {
  if (!Array.isArray(prices) || prices.length > 2) return;
  const matches = prices.filter(price => price?.id === id);
  const amount = matches[0]?.credits;
  if (matches.length === 1 && Number.isSafeInteger(amount) && amount > 0 && amount <= maximum) return amount;
}

// Old tabs showed “Up to 2 credits”. Never infer consent to a higher charge.
export function checkSpokenImageApproval(id: string, credits: number, limit: number | null, prices: unknown) {
  const maximum = checkPrice(credits, limit);
  if (prices === undefined) {
    if (credits > 2) throw new SpokenImageError(409, 'Refresh Studio after this call to review the current image price.');
    return;
  }
  if ((approvedAmount(prices, id, maximum) ?? 0) < credits) {
    throw new SpokenImageError(409, 'The model or price changed. Request a new image to review the current price.');
  }
}

type Model = { id: string; name: string; provider?: string; hasReferenceImage?: boolean; hasEditVariant?: boolean };

// Persist only the verified model identifiers and their reviewed amounts.
export function approvedSpokenPrices(selection: {model: Model; fallback?: Model}, prices: unknown, maximum: number) {
  if (prices === undefined) return undefined;
  return [selection.model, selection.fallback].flatMap(model => {
    const credits = model && approvedAmount(prices, model.id, maximum);
    return model && credits ? [{ id: model.id, credits }] : [];
  });
}

export async function verifySpokenImageJob(input: {
  portraitShortcut?: boolean; requireReferences?: boolean; finalizedTurn: unknown; prompt: unknown; requestedModel: unknown;
}, deps: {
  catalog(): Promise<Model[]>;
  authorizeSpend(model: Model): Promise<void>;
}) {
  const original = input.portraitShortcut
    ? (typeof input.finalizedTurn === 'string' && callPortrait(input.finalizedTurn)) || {kind: 'none' as const}
    : spokenImageCommand(input.finalizedTurn);
  if (original.kind === 'clarify' && original.reason === 'count') {
    throw new SpokenImageError(422, 'This voice shortcut creates one image per command. Use Image Studio for batches.');
  }
  if (original.kind !== 'image' || input.prompt !== original.prompt || input.requestedModel !== original.requestedModel) {
    throw new SpokenImageError(400, 'Say one complete image command with a scene and the exact model name.');
  }
  const selection = selectModel(original.requestedModel, input.requireReferences !== false, await deps.catalog());
  await deps.authorizeSpend(selection.model);
  return { ...selection, prompt: original.prompt };
}

function selectModel(requestedModel: string | null, requireReferences: boolean, models: Model[]) {
  const catalog = models.filter(model => !requireReferences || model.hasReferenceImage || model.hasEditVariant);
  if (requestedModel) {
    const selected = requestedModel.trim().toLowerCase();
    const alias = ['gpt 2.6', 'gpt image 2.6', 'gpt 2.6 flare'].includes(selected) ? SPOKEN_IMAGE_PRIMARY
      : selected === 'seedream 5.5' ? SPOKEN_IMAGE_FALLBACK : requestedModel;
    const model = resolveSpokenImageModel(alias, catalog);
    if (!model) throw new SpokenImageError(422, `“${requestedModel}” is unavailable, ambiguous, or does not support persona references. Say the full model name shown in Image Studio.`);
    return { model, fallback: undefined, usedFallback: false };
  }
  const primary = catalog.find(model => model.id === SPOKEN_IMAGE_PRIMARY);
  const fallback = catalog.find(model => model.id === SPOKEN_IMAGE_FALLBACK);
  const model = primary ?? fallback;
  if (!model) throw new SpokenImageError(422, 'The default image models are unavailable. Say the exact name of another supported model.');
  return { model, fallback: primary ? fallback : undefined, usedFallback: !primary };
}

export async function reviewSpokenImage(requestedModel: string | null, requireReferences: boolean, models: Model[],
  price: (id: string) => Promise<number>, limit: number | null): Promise<SpokenImagePrice[]> {
  const { model, fallback } = selectModel(requestedModel, requireReferences, models);
  const quote = async ({id, name}: Model) => {
    const credits = await price(id);
    checkPrice(credits, limit);
    return { id, name, credits };
  };
  const prices = [await quote(model)];
  if (fallback) {
    // An unpriced or over-budget fallback must not block the main model or run later.
    const backup = await quote(fallback).catch(() => null);
    if (backup) prices.push(backup);
  }
  return prices;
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

export function spokenImageJobId(owner: string, confirmationId: string) {
  return SPOKEN_IMAGE_JOB_PREFIX + createHash('sha256').update(JSON.stringify([owner])).update(confirmationId).digest('hex');
}

export function claimSpokenImageMediaJob(database: any, input: {
  jobId: string; owner: string; personaId?: string; conversationId?: string;
  imageReviewModelId?: string;
  approvedPrices?: Pick<SpokenImagePrice, 'id' | 'credits'>[];
  verified: Awaited<ReturnType<typeof verifySpokenImageJob>>;
}) {
  const { jobId, owner, personaId, conversationId, verified } = input;
  const fallback = !input.approvedPrices || input.approvedPrices.some(p => p.id === verified.fallback?.id)
    ? verified.fallback : undefined;
  return database.transaction(async (tx: any) => {
    const [claim] = await tx.insert(workspaceStates).values({ userId: owner, stateKey: SPOKEN_IMAGE_RECEIPT_PREFIX + jobId, value: jobId })
      .onConflictDoNothing().returning({ key: workspaceStates.stateKey });
    if (!claim) return undefined;
    const [job] = await tx.insert(mediaJobs).values({
      id: jobId, userId: owner, personaClientId: personaId || null, kind: 'image', status: 'queued',
      modelId: verified.model.id, fallbackModelId: fallback?.id, usedFallback: verified.usedFallback,
      stage: verified.usedFallback ? 'GPT Image 2.6 Flare unavailable. Seedream 5.5 queued.' : 'Queued',
      request: JSON.stringify({ type: 'image', prompt: verified.prompt, aspectRatio: '9:16', count: 1, strictFidelity: true,
        ...(personaId ? { persona: { id: personaId }, imageModelId: verified.model.id, imageReviewModelId: input.imageReviewModelId } : { requestMode: 'studio', modelId: verified.model.id }),
        spokenApprovedPrices: input.approvedPrices, spokenConversationId: conversationId || null,
        spokenModelName: verified.model.name, spokenFallbackName: fallback?.name }),
    }).returning();
    return job;
  });
}
