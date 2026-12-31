import type { VisualReviewModel } from '../shared/visualReviewModels';
import { getGoogleInventory, getStudioFlashModel } from './directModelCatalog';
import { VisualReviewError } from './personaIdentityPolicy';

// Only offer models with multi-image input and structured output. Full video
// inspection also requires the native file API and temporal sampling.
const waveSpeedReviewers: VisualReviewModel[] = [
  { id: 'openai/gpt-4.1-mini', name: 'GPT-4.1 mini', provider: 'WaveSpeed', video: false },
  { id: 'qwen/qwen3-vl-235b-a22b-instruct', name: 'Qwen3 VL 235B', provider: 'WaveSpeed', video: false },
];

export function visualReviewModels(google: boolean, waveSpeed: boolean, inventory = getGoogleInventory()) {
  const models: VisualReviewModel[] = [];
  if (google) {
    const ids = new Set([getStudioFlashModel()]);
    for (const model of inventory) {
      if (/^gemini-3(?:\.\d+)?-flash(?:-lite)?$/.test(model.id) && model.methods?.includes('generateContent')) {
        ids.add(model.id);
      }
    }
    for (const id of ids) {
      const name = id.replace(/^gemini-/, 'Gemini ').replace(/-flash$/, ' Flash').replace(/-flash-lite$/, ' Flash Lite');
      models.push({ id, name, provider: 'Google', video: true });
    }
  }
  if (waveSpeed) models.push(...waveSpeedReviewers);
  return models;
}

export function selectReviewer(models: VisualReviewModel[], requested: unknown, kind: 'image' | 'video') {
  // A missing field is a legacy request. An explicit choice must never be
  // replaced, even if that provider has since been disconnected.
  const id = requested === undefined ? getStudioFlashModel() : requested;
  const model = models.find(m => m.id === id && (kind === 'image' || m.video));
  if (!model) throw new VisualReviewError(`The selected ${kind} review model is unavailable. Choose an available model in Chat settings.`);
  return model;
}

type ImagePart = { text: string } | { inlineData: { mimeType: string; data: string } };

// Normalize the completion metadata before parsing a verdict. Ignore partial
// JSON on refusal, filtering, truncation, missing finish reason or API error.
export async function waveSpeedVisualReview(
  model: VisualReviewModel, parts: ImagePart[], apiKey: string, request: typeof fetch = fetch,
) {
  if (!apiKey || !waveSpeedReviewers.some(m => m.id === model.id)) throw new Error('Unavailable reviewer');
  const content = parts.map(part => {
    if ('text' in part) return { type: 'text', text: part.text };
    const { mimeType, data } = part.inlineData;
    if (!mimeType.startsWith('image/') || !data) throw new Error('Invalid review image');
    return { type: 'image_url', image_url: { url: `data:${mimeType};base64,${data}` } };
  });
  const response = await request('https://llm.wavespeed.ai/v1/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(60000), redirect: 'error',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model.id, messages: [{ role: 'user', content }], temperature: 0,
      response_format: { type: 'json_object' }, max_tokens: 4000, stream: false,
    }),
  });
  const result = await response.json();
  const choice = result?.choices?.[0];
  const finish = choice?.finish_reason;
  if (choice?.message?.refusal || finish === 'content_filter' ||
      ['content_filter', 'content_policy_violation', '1200'].includes(String(result?.error?.code ?? result?.code))) {
    return { promptFeedback: { blockReason: 'SAFETY' } };
  }
  if (!response.ok || result?.error) throw new Error('Visual review request failed');
  const finishReason = finish === 'stop' ? 'STOP' : finish === 'length' ? 'MAX_TOKENS' : 'OTHER';
  return {
    candidates: [{ finishReason }],
    text: typeof choice?.message?.content === 'string' ? choice.message.content : '',
  };
}
