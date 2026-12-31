import {checkedImage,personaPlan,type CheckMode} from './portraitCheck';
import {readEditorCatalog} from './editorCatalog';
import {checkCreditShortage} from './creditShortage';
import { withDeadline } from '../utils/requestDeadline';
import { Persona } from '../types';
import type { VisualReviewModel, VisualReviewSelection } from '../../shared/visualReviewModels';
import { supabase } from '../lib/supabase';
import { compressForUpload } from '../utils/imageProcessing';
import {
  DEFAULT_IMAGE_MODEL_ID,
  isSeedream5ProModel,
  isWan3VideoModel,
  isWaveSpeedModel,
} from '../../shared/mediaDefaults';

export async function authFetch(url: string, options: RequestInit = {}) {
  const headers: Record<string, string> = { ...options.headers as Record<string, string> };

  try {
    // getSession restores the persisted browser session and refreshes an
    // expired access token when necessary. Do not race it against a short
    // timeout: slower preview deployments were sending protected media
    // requests without Authorization while session restoration was still in
    // progress.
    const { data, error } = await withDeadline(supabase.auth.getSession(), 'Sign-in connection timed out. Retry your request.');
    if (error) console.warn('[Auth] Could not restore the current session:', error.message);

    let token = data?.session?.access_token;
    if (!token) {
      const refreshed = await withDeadline(supabase.auth.refreshSession(), 'Session refresh timed out. Retry your request.');
      if (refreshed.error) {
        console.warn('[Auth] Could not refresh the current session:', refreshed.error.message);
      }
      token = refreshed.data?.session?.access_token;
    }

    if (token) headers.Authorization = `Bearer ${token}`;
  } catch (error) {
    console.warn('[Auth] Could not prepare authenticated request:', error);
    throw error;
  }

  const readSignal = String(options.method || 'GET').toUpperCase() === 'GET' ? AbortSignal.timeout(20000) : undefined;
  const signal = options.signal && readSignal ? AbortSignal.any([options.signal, readSignal]) : options.signal || readSignal;
  let response = await fetch(url, { ...options, headers, signal });

  // A token can expire between being read and reaching the API. Refresh once
  // and replay the request so an active signed-in user is not forced to sign
  // in again. The server remains the source of truth and still verifies the
  // refreshed JWT on every protected request.
  if (response.status === 401 && headers.Authorization) {
    try {
      const { data, error } = await withDeadline(supabase.auth.refreshSession(), 'Session refresh timed out. Retry your request.');
      const refreshedToken = data?.session?.access_token;
      if (!error && refreshedToken) {
        headers.Authorization = `Bearer ${refreshedToken}`;
        response = await fetch(url, { ...options, headers, signal });
      }
    } catch (error) {
      console.warn('[Auth] Could not retry request with a refreshed session:', error);
    }
  }

  await checkCreditShortage(response);
  return response;
}

export interface ModelInfo {
  resolutionPrices?: Record<string,number>;
  id: string;
  name: string;
  provider: string;
  type: string;
  price: number;
  description: string;
  hasEditVariant: boolean;
  hasReferenceImage?: boolean;
  editHasStrengthControl?: boolean;
  isIdentityModel?: boolean;
  nsfw?: boolean;
  supportedProperties?: string[];
  requiredProperties?: string[];
  catalogSource?: 'live' | 'curated';
  catalogUpdatedAt?: string;
  isNew?: boolean;
  isUpgrade?: boolean;
  releaseLabel?: string;
}

export function canUseReference(model: ModelInfo, allModels: ModelInfo[]): boolean {
  if (model.hasEditVariant || model.hasReferenceImage) return true;
  if (model.id.endsWith('/sequential')) {
    const baseId = model.id.replace(/\/sequential$/, '');
    const base = allModels.find(m => m.id === baseId);
    if (base && (base.hasEditVariant || base.hasReferenceImage)) return true;
  }
  return false;
}

export const ANGLE_MODELS: { id: string; name: string; price: number; nsfw: boolean }[] = [
  { id: 'angle-qwen-multiple',     name: 'Qwen Multiple Angles',        price: 0.025, nsfw: false },
  { id: 'angle-qwen-multiple-2509', name: 'Qwen Multiple Angles v2',    price: 0.025, nsfw: false },
  { id: 'angle-wan22',             name: 'Wan 2.2',                     price: 0.02,  nsfw: true  },
  { id: 'angle-seededit-v3',       name: 'SeedEdit v3',                 price: 0.027, nsfw: true  },
];

export interface GenerateImageParams {
  persona: Persona;
  modelId: string;
  environment?: string;
  outfitStyle?: string;
  framing?: string;
  mood?: string;
  prompt?: string;
  additionalInstructions?: string;
  additionalImages?: string[];
  isChatContext?: boolean;
  chatPrompt?: string;
  imageWeight?: number;
  aspectRatio?: string;
  resolution?: string;
  naturalLook?: boolean;
  identityLock?: boolean;
  count?: number;
  lora?: Array<{ model: string; weight: number }>;
  referenceImage?: string;
  allowNsfw?: boolean;
  creatorProfile?: unknown;
  isDuoShoot?: boolean;
  isCreatorSolo?: boolean;
  preservePromptVerbatim?: boolean;
}

export interface GenerateImageResult {
  imageUrl: string;
  model: string;
  promptUsed: string;
}

export async function fetchAvailableModels(): Promise<ModelInfo[]> {
  const response = await authFetch('/api/models');
  if (!response.ok) {
    throw new Error('Failed to fetch available models');
  }
  const data = await response.json();
  return data.models || [];
}

export async function fetchEditModels(): Promise<ModelInfo[]> {
  const response = await readEditorCatalog(()=>authFetch('/api/models'));
  if (!response.ok) {
    throw new Error('Failed to fetch edit models');
  }
  const data = await response.json();
  return data.editModels || [];
}

export async function fetchUpscaleModels(): Promise<ModelInfo[]> {
  const response = await authFetch('/api/models');
  if (!response.ok) {
    throw new Error('Failed to fetch upscale models');
  }
  const data = await response.json();
  return data.upscaleModels || [];
}

export async function fetchVideoModels(): Promise<ModelInfo[]> {
  const response = await authFetch('/api/models');
  if (!response.ok) {
    throw new Error('Failed to fetch video models');
  }
  const data = await response.json();
  return data.videoModels || [];
}

export async function fetchAngleModels(): Promise<ModelInfo[]> {
  const response = await authFetch('/api/models');
  if (!response.ok) {
    throw new Error('Failed to fetch camera angle models');
  }
  const data = await response.json();
  return data.angleModels || [];
}

export async function fetch3DModels(): Promise<ModelInfo[]> {
  const response = await authFetch('/api/models');
  if (!response.ok) {
    throw new Error('Failed to fetch 3D models');
  }
  const data = await response.json();
  return data.threeDModels || [];
}

export async function fetchAllModelTypes(): Promise<{ models: ModelInfo[]; editModels: ModelInfo[]; upscaleModels: ModelInfo[]; videoModels: ModelInfo[]; threeDModels: ModelInfo[]; reviewModels: VisualReviewModel[] }> {
  const response = await authFetch('/api/models');
  if (!response.ok) {
    throw new Error('Failed to fetch models');
  }
  const data = await response.json();
  const rawModels: ModelInfo[] = data.models || [];
  const rawEditModels: ModelInfo[] = data.editModels || [];

  const sortSeedreamTop = (list: ModelInfo[]) => {
    const nonLocal = list.filter(m => !m.id.toLowerCase().includes('local') && !m.provider.toLowerCase().includes('local'));
    const getPriority = (m: ModelInfo): number => {
      const id = (m.id || '').toLowerCase();
      const name = (m.name || '').toLowerCase();
      if (id === DEFAULT_IMAGE_MODEL_ID) return 0;
      if (isWaveSpeedModel(m) && isSeedream5ProModel(m)) return 1;
      if (isSeedream5ProModel(m)) return 2;
      if (isWaveSpeedModel(m) && (id.includes('seedream') || name.includes('seedream'))) return 3;
      if (id.includes('seedream') || name.includes('seedream')) return 4;
      if (id.includes('qwen-3.0-pro') || id.includes('qwen-3-pro') || name.includes('qwen 3.0 pro') || name.includes('qwen 3')) return 5;
      if (id.includes('gpt-image-2') || name.includes('gpt image 2') || id.includes('nano-banana-pro') || name.includes('nano banana pro')) return 6;
      if (id.includes('wan-3.0') || id.includes('wan-3-pro') || id.includes('wan-2.7-pro') || name.includes('wan')) return 7;
      return 100;
    };
    return [...nonLocal].sort((a, b) => getPriority(a) - getPriority(b) || a.name.localeCompare(b.name));
  };

  const sortWavespeedVideoTop = (list: ModelInfo[]) => {
    const nonLocal = list.filter(m => !m.id.toLowerCase().includes('local') && !m.provider.toLowerCase().includes('local'));
    const getPriority = (m: ModelInfo): number => {
      const id = (m.id || '').toLowerCase();
      const name = (m.name || '').toLowerCase();
      if (isWan3VideoModel(m) && (m.type === 'image-to-video' || id.includes('i2v') || id.includes('image-to-video'))) return 1;
      if (isWan3VideoModel(m)) return 2;
      if (isWaveSpeedModel(m) && (id.includes('seedance') || name.includes('seedance'))) return 3;
      if (isWaveSpeedModel(m) && (m.type === 'image-to-video' || id.includes('i2v'))) return 4;
      if (isWaveSpeedModel(m)) return 5;
      if (id.includes('wan') || name.includes('wan')) return 6;
      return 100;
    };
    return [...nonLocal].sort((a, b) => getPriority(a) - getPriority(b) || a.name.localeCompare(b.name));
  };

  return {
    models: sortSeedreamTop(rawModels),
    reviewModels: data.reviewModels || [],
    editModels: sortSeedreamTop(rawEditModels),
    upscaleModels: (data.upscaleModels || []).filter((m: any) => !m.id.toLowerCase().includes('local')),
    videoModels: sortWavespeedVideoTop(data.videoModels || []),
    threeDModels: (data.threeDModels || []).filter((m: any) => !m.id.toLowerCase().includes('local')),
  };
}

export async function generate3DModel(prompt: string, modelId: string, sourceImage?: string, onTicket?: (ticket:string)=>void): Promise<{ modelUrl: string; model: string }> {
  const response = await authFetch('/api/generate-3d', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, modelId, sourceImage }),
  });
  const data = await response.json().catch(()=>null);
  if (!response.ok || !data) throw new Error(data?.error || 'Could not confirm 3D submission. Check your history before retrying.');
  if (data.modelUrl) return {modelUrl:data.modelUrl,model:modelId};
  if (!data.ticket) throw new Error('Missing 3D job receipt.');
  onTicket?.(data.ticket);
  return pollMesh(data.ticket,modelId);
}

export class MeshStatusError extends Error {}
export async function pollMesh(ticket:string,modelId:string){
  for(let attempt=0;attempt<240;attempt++){
    await new Promise(resolve=>setTimeout(resolve,5000));
    const status=await authFetch('/api/generate-3d/status',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket})
    }).catch(()=>null);
    if(!status||status.status===202||status.status===429||status.status>=500)continue;
    const result=await status.json().catch(()=>null);
    if(!status.ok||!result?.modelUrl)throw new MeshStatusError(result?.error||'Unable to fetch your 3D model.');
    return {modelUrl:result.modelUrl as string,model:modelId};
  }
  throw new Error('The 3D job is still pending. Check its status before starting another generation.');
}

export async function generateImage(params: GenerateImageParams): Promise<GenerateImageResult | GenerateImageResult[]> {
  const { persona, modelId, imageWeight, count, ...restParams } = params;

  const personaId = persona.id === 'none' || persona.id === 'empty' ? undefined : persona.id;
  const payload = {
    modelId,
    personaId,
    personaName: persona.name,
    niche: persona.niche,
    tone: persona.tone,
    visualStyle: persona.visualStyle || 'Realistic, highly detailed',
    referenceImage: persona.referenceImage || persona.avatar || persona.alternateReferenceImage || null,
    faceDescriptor: persona.faceDescriptor || null,
    ...(imageWeight !== undefined ? { imageWeight } : {}),
    ...(count && count > 1 ? { count } : {}),
    ...restParams,
  };

  const { studioImageJob } = await import('./mediaJobService');
  return studioImageJob(personaId, payload);
}

async function padImageForExtend(sourceBase64: string, prompt: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(sourceBase64);

      if (prompt.includes('Extend Downward')) {
        const w = 1024;
        const h = Math.floor(w * (img.height / img.width));
        canvas.width = w;
        canvas.height = Math.floor(h * 1.35);

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, w, h);
      } else if (prompt.includes('Extend Upward')) {
        const w = 1024;
        const h = Math.floor(w * (img.height / img.width));
        canvas.width = w;
        canvas.height = Math.floor(h * 1.35);

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, Math.floor(h * 0.35), w, h);
      } else if (prompt.includes('Widen')) {
        const h = 1024;
        const w = Math.floor(h * (img.width / img.height));
        canvas.height = h;
        canvas.width = Math.floor(w * 1.35);

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, Math.floor(w * 0.175), 0, w, h);
      } else {
        const scale = 0.75;
        const w = 1024;
        const h = Math.floor(w * (img.height / img.width));
        canvas.width = w;
        canvas.height = h;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const targetW = Math.floor(w * scale);
        const targetH = Math.floor(h * scale);
        const x = Math.floor((w - targetW) / 2);
        const y = Math.floor((h - targetH) / 2);
        ctx.drawImage(img, x, y, targetW, targetH);
      }

      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(sourceBase64);
    img.src = sourceBase64;
  });
}

export async function editImage(sourceImage: string, prompt: string, modelId: string, additionalImage?: string, maskImage?: string, checkMode?: CheckMode): Promise<{ imageUrl: string; model: string }> {
  const { editImageJob } = await import('./mediaJobService');
  return editImageJob(undefined, sourceImage, prompt, modelId, additionalImage, maskImage,undefined,undefined,undefined,checkMode);
}

export async function upscaleImage(sourceImage: string, modelId: string, targetResolution?: string): Promise<{ imageUrl: string; model: string }> {
  const { upscaleImageJob } = await import('./mediaJobService');
  return upscaleImageJob(undefined, sourceImage, modelId, targetResolution);
}

export async function generateVideo(
  prompt: string, 
  modelId: string, 
  sourceImage?: string, 
  identityLock?: boolean, 
  naturalLook?: boolean,
  aspectRatio?: string,
  duration?: number,
  resolution?: string,
  sourceVideo?: string,
  generateAudio?: boolean,
  strength?: number,
  personaId?: string, progress?:(s:string)=>void, enhanced=false
): Promise<{ videoUrl: string; model: string; sceneImageUrl?: string; sceneVerified?: boolean }> {
  const body: Record<string, unknown> = { prompt, modelId, ...(personaId ? {personaId} : {}) };
  if (sourceImage) body.sourceImage = sourceImage;
  if (identityLock !== undefined) body.identityLock = identityLock;
  if (naturalLook !== undefined) body.naturalLook = naturalLook;
  if (aspectRatio) body.aspectRatio = aspectRatio;
  if (duration !== undefined) body.duration = duration;
  if (resolution) body.resolution = resolution;
  if (sourceVideo) {body.sourceVideo = sourceVideo;body.enhanced=enhanced;}
  if (generateAudio !== undefined) body.generateAudio = generateAudio;
  if (strength !== undefined) body.strength = strength;
  const { studioVideoJob } = await import('./mediaJobService');
  return studioVideoJob(personaId, body,progress);
}

export interface PersonaMediaRequest extends VisualReviewSelection {
  type: 'image' | 'video';
  prompt: string;
  persona: Persona;
  imageModelId?: string;
  videoModelId?: string;
  referenceImage?: string;
  revisionImage?: string;
  additionalImages?: string[];
  creatorProfile?: object | null;
  aspectRatio?: string;
  allowNsfw?: boolean;
  strictFidelity?: boolean;
}

export interface PersonaMediaQualityReport {
  reviewModelId?: string;
  status: 'passed' | 'failed' | 'unavailable';
  identityStatus?: 'passed'|'failed'|'unavailable';
  expressionStatus?: 'passed'|'failed'|'unavailable'|'not-requested';
  expressionCheck?: {satisfied:boolean|null;confidence:number|null};
  sceneStatus?: 'passed'|'failed'|'unavailable'|'not-requested';
  temporalStatus?: 'passed'|'failed'|'unavailable'|'not-requested';
  expectedParticipantCount: number;
  observedParticipantCount: number | null;
  countConfidence: number | null;
  identities: Array<{
    name: string;
    present: boolean | null;
    verdict: 'match' | 'mismatch' | 'uncertain';
    confidence: number | null;
  }>;
  promptFidelity: Array<{
    criterion: 'pose' | 'setting' | 'gaze' | 'wardrobe' | 'lighting' | 'framing' | 'text';
    applicable: boolean;
    satisfied: boolean | null;
    confidence: number | null;
  }>;
  reasons: string[];
  attempt: number;
  checkedAt: string;
}

export interface PersonaMediaResult {
  success: boolean;
  type: 'image' | 'video';
  url?: string;
  model?: string;
  promptUsed?: string;
  message: string;
  error?: string;
  participants?: string[];
  isRevision?: boolean;
  parentImageUrl?: string;
  quality?: PersonaMediaQualityReport | null;
  qualityRetried?: boolean;
}

export async function requestPersonaMedia(params: PersonaMediaRequest): Promise<PersonaMediaResult> {
  const response = await authFetch('/api/persona/media-request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const contentType = response.headers.get('content-type');
  if (!contentType?.includes('application/json')) {
    throw new Error(`Media request failed (${response.status}). Please try again.`);
  }

  const data = await response.json() as PersonaMediaResult;
  if (!response.ok || !data.success || !data.url) {
    throw new Error(data.message || data.error || `${params.type === 'image' ? 'Image' : 'Video'} generation failed.`);
  }
  if(params.type==='image')data.url=await checkedImage(data.url,personaPlan(params,data));
  return data;
}

export async function createPrompts(params: {
  request: string;
  count: number;
  persona: { name: string; niche: string; tone: string; visualStyle?: string; platform?: string };
}): Promise<string[]> {
  const response = await authFetch('/api/create-prompts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const contentType = response.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    throw new Error('Prompt API not reachable. Make sure the backend server is running.');
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Prompt creation failed.');
  }
  return data.prompts as string[];
}

export async function enhancePrompt(text: string): Promise<string> {
  const response = await authFetch('/api/enhance-prompt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });

  const contentType = response.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    throw new Error('Prompt API not reachable. Make sure the backend server is running.');
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Prompt enhancement failed.');
  }
  return data.enhanced as string;
}

export async function generateContent(
  type: 'prompt' | 'transcript' | 'multi-scene',
  topic: string,
  persona: { name: string; niche: string; tone: string; platform: string; bio: string },
  sceneCount?: number
): Promise<string> {
  const body: Record<string, unknown> = { type, topic, persona };
  if (sceneCount) body.sceneCount = sceneCount;

  const response = await authFetch('/api/generate-content', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const contentType = response.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    throw new Error('Content API not reachable. Make sure the backend server is running.');
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Content generation failed.');
  }
  return data.content;
}

export async function generateAngleImage(params: {
  imageBase64: string;
  modelId: string;
  horizontalAngle: string | number;
  verticalAngle: string | number;
  distance: string | number;
}): Promise<{ imageUrl: string; model: string }> {
  const response = await authFetch('/api/angle-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const contentType = response.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    throw new Error('Angle API not reachable. Make sure the backend server is running.');
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Angle generation failed.');
  }
  return { imageUrl: await checkedImage(data.imageUrl,{reference:params.imageBase64,mode:'review'}), model: data.model };
}

export async function generateReferenceImage(prompt: string, modelId: string): Promise<GenerateImageResult> {
  const response = await authFetch('/api/generate-reference', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, modelId }),
  });

  const contentType = response.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    throw new Error('Image API not reachable. Make sure the backend server is running.');
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Reference image generation failed.');
  }

  return {
    imageUrl: data.imageUrl,
    model: data.model,
    promptUsed: data.promptUsed || '',
  };
}

export async function faceSwap(
  targetImage: string, 
  swapImage: string, 
  faceEnhance = true,
  swapMode: 'face' | 'head' | 'body' = 'face',
  checkMode?:CheckMode
): Promise<{ imageUrl: string; model: string }> {
  const compressedTarget = await compressForUpload(targetImage);
  const compressedSwap = await compressForUpload(swapImage);
  const response = await authFetch('/api/face-swap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetImage: compressedTarget, swapImage: compressedSwap, faceEnhance, swapMode }),
  });
  const contentType = response.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    const text = await response.text().catch(() => '');
    if (response.status === 413) throw new Error('Request too large — try with smaller images.');
    throw new Error(text ? `Server error (${response.status}): ${text.substring(0, 150)}` : `Server error (${response.status}). Please try again.`);
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Swap failed.');
  return { imageUrl: await checkedImage(data.imageUrl,{reference:swapImage,mode:checkMode}), model: data.model };
}

export async function lookSwap(params: {
  sourceImage: string;
  faceReferenceImage?: string;
  prompt: string;
  swapType: 'outfit' | 'background' | 'hairstyle' | 'full-scene';
  modelId?: string;
  aspectRatio?: string;
  postProcessFaceSwap?: boolean;
}): Promise<{ imageUrl: string; model: string; promptUsed: string }> {
  const compressedSource = await compressForUpload(params.sourceImage);
  const compressedFaceRef = params.faceReferenceImage ? await compressForUpload(params.faceReferenceImage) : undefined;
  const response = await authFetch('/api/look-swap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...params, sourceImage: compressedSource, faceReferenceImage: compressedFaceRef }),
  });
  const contentType = response.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    const text = await response.text().catch(() => '');
    if (response.status === 413) throw new Error('Request too large — try with smaller images.');
    throw new Error(text ? `Server error (${response.status}): ${text.substring(0, 150)}` : `Server error (${response.status}). Please try again.`);
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Look swap failed.');
  return { imageUrl: await checkedImage(data.imageUrl,{reference:params.faceReferenceImage||params.sourceImage,prompt:params.prompt}), model: data.model, promptUsed: data.promptUsed || '' };
}

export async function removeBackground(image: string): Promise<{ imageUrl: string; model: string }> {
  const compressed = await compressForUpload(image);
  const response = await authFetch('/api/remove-background', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: compressed }),
  });
  const contentType = response.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    const text = await response.text().catch(() => '');
    if (response.status === 413) throw new Error('Request too large — try with a smaller image.');
    throw new Error(text ? `Server error (${response.status}): ${text.substring(0, 150)}` : `Server error (${response.status}).`);
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Background removal failed.');
  return { imageUrl: await checkedImage(data.imageUrl,{reference:image,mode:'review'}), model: data.model };
}

export interface TTSVoice {
  id: string;
  name: string;
  gender: string;
  desc: string;
  engine: 'gemini' | 'openai' | 'elevenlabs' | 'grok-tts';
  previewUrl?: string;
}

export const TTS_VOICES: TTSVoice[] = [
  // Gemini Voices (Prebuilt)
  { id: 'Aoede', name: 'Aoede', gender: 'Female', desc: 'Warm, bright', engine: 'gemini' },
  { id: 'Charon', name: 'Charon', gender: 'Male', desc: 'Deep, authoritative', engine: 'gemini' },
  { id: 'Fenrir', name: 'Fenrir', gender: 'Male', desc: 'Smooth, modern', engine: 'gemini' },
  { id: 'Kore', name: 'Kore', gender: 'Female', desc: 'Clear, natural', engine: 'gemini' },
  { id: 'Puck', name: 'Puck', gender: 'Male', desc: 'Energetic, youthful', engine: 'gemini' },
  
  // OpenAI Voices
  { id: 'alloy', name: 'Alloy', gender: 'Neutral', desc: 'Balanced, versatile', engine: 'openai' },
  { id: 'echo', name: 'Echo', gender: 'Male', desc: 'Warm, relaxed', engine: 'openai' },
  { id: 'fable', name: 'Fable', gender: 'Neutral', desc: 'British, expressive', engine: 'openai' },
  { id: 'onyx', name: 'Onyx', gender: 'Male', desc: 'Deep, confident', engine: 'openai' },
  { id: 'nova', name: 'Nova', gender: 'Female', desc: 'Bright, energetic', engine: 'openai' },
  { id: 'shimmer', name: 'Shimmer', gender: 'Female', desc: 'Clear, soulful', engine: 'openai' },
];

export async function fetchElevenLabsVoices(): Promise<TTSVoice[]> {
  try {
    const response = await authFetch('/api/elevenlabs-voices');
    if (!response.ok) return [];
    const data = await response.json();
    return (data.voices || []).map((v: any) => ({
      id: v.voice_id,
      name: v.name,
      gender: v.labels?.gender || 'Neutral',
      desc: v.labels?.description || v.category || 'ElevenLabs Voice',
      engine: 'elevenlabs',
      previewUrl: v.preview_url,
    }));
  } catch (err) {
    console.error('Failed to fetch ElevenLabs voices:', err);
    return [];
  }
}

export async function textToSpeech(params: {
  text: string;
  voiceName?: string;
  engine?: 'gemini' | 'openai' | 'elevenlabs' | 'grok-tts';
  voiceId?: string;
  speed?: number;
}): Promise<{ audioUrl: string; voice: string; model: string }> {
  const grok = params.engine === 'grok-tts';
  if (grok && !params.voiceId) throw new Error('Select a saved Grok voice first.');
  const response = await authFetch(grok ? '/api/generate-speech' : '/api/text-to-speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Text-to-speech failed.');
  if (grok && (data.engine !== params.engine || data.voiceId !== params.voiceId || !data.audioUrl)) {
    throw new Error('Could not confirm the selected Grok voice.');
  }
  return { audioUrl: data.audioUrl, voice: data.voice ?? data.voiceId, model: data.model };
}

export async function generateTalkingHead(params: {
  personaId?: string;
  portraitImage?: string;
  video?: string;
  model?: string;
  audioUrl?: string;
  script?: string;
  voiceName?: string;
  engine?: string;
  heygenEngine?: 'avatar_iv' | 'avatar_v';
  heygenApiKey?: string;
  heygenAvatarId?: string;
  camera?: string;
  expression?: string;
  lighting?: string;
}): Promise<{ videoUrl: string; model: string; sceneImageUrl?: string; sceneVerified?: boolean }> {
  const { talkingAvatarJob } = await import('./mediaJobService');
  return talkingAvatarJob(params.personaId, params);
}

export async function virtualTryOn(
  personImage: string,
  garmentImage: string,
  garmentDescription?: string
): Promise<{ imageUrl: string; model: string }> {
  const compressedPerson = await compressForUpload(personImage);
  const compressedGarment = await compressForUpload(garmentImage);
  const response = await authFetch('/api/virtual-tryon', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ personImage: compressedPerson, garmentImage: compressedGarment, garmentDescription }),
  });
  const contentType = response.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    const text = await response.text().catch(() => '');
    if (response.status === 413) throw new Error('Request too large — try with smaller images.');
    throw new Error(text ? `Server error (${response.status}): ${text.substring(0, 150)}` : `Server error (${response.status}).`);
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Virtual try-on failed.');
  return { imageUrl: await checkedImage(data.imageUrl,{reference:personImage}), model: data.model };
}

export async function generateMotionControl(params: {
  motionVersion: '3.0' | '2.6';
  refImage: string;
  motionVideoUrl?: string;
  motionVideoBase64?: string;
}): Promise<{ videoUrl: string; model: string; sceneImageUrl?: string; sceneVerified?: boolean }> {
  const compressedRef = await compressForUpload(params.refImage);
  const response = await authFetch('/api/motion-control', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...params, refImage: compressedRef }),
  });
  const contentType = response.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    const text = await response.text().catch(() => '');
    if (response.status === 413) throw new Error('Request too large — try with smaller assets.');
    throw new Error(text ? `Server error (${response.status}): ${text.substring(0, 150)}` : `Server error (${response.status}).`);
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Motion control generation failed.');
  if(!data.ticket)throw Error('Missing motion job ticket.');
  for(let attempt=0;attempt<360;attempt++){
    await new Promise(resolve=>setTimeout(resolve,5000));
    const status=await authFetch('/api/motion-control/status',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket:data.ticket}),
    }).catch(()=>null);
    if(!status||status.status===202||status.status===429||status.status>=500)continue;
    const result=await status.json();
    if(!status.ok||!result.videoUrl)throw Error(result.error||'Unable to retrieve the motion clip.');
    return result;
  }
  throw Error('The motion job is taking longer than 30 minutes. Check provider history before retrying.');
}

export async function extractLastFrame(videoUrl: string): Promise<string> {
  const response = await authFetch('/api/extract-last-frame', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ videoUrl }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Failed to extract last frame');
  return data.frameDataUrl;
}

export async function stitchVideos(urls:string[],durations?:(number|null)[]): Promise<string> {
  const {prepareWorkspaceValueForStorage,isWorkspaceMediaReference,uploadWorkspaceVideo}=await import('./workspaceMediaService');
  const {loadClip}=await import('./segmentEdits');
  const videoUrls:string[]=[];
  for(const url of urls){
    let ref=await prepareWorkspaceValueForStorage(url);
    if(!isWorkspaceMediaReference(ref)){
      ref=await uploadWorkspaceVideo(await loadClip(url));
    }
    videoUrls.push(ref);
  }
  const response = await authFetch('/api/stitch-videos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ videoUrls,durations }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Failed to stitch video clips');
  return data.videoUrl;
}

export interface BatchEditResult {
  index: number;
  originalUrl: string;
  resultUrl: string;
  status: 'success' | 'error';
  error?: string;
}

export async function processBatchEdit(
  images: string[],
  prompt: string,
  modelId?: string
): Promise<BatchEditResult[]> {
  const response = await authFetch('/api/batch-edit-images', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ images, prompt, modelId }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Failed to process batch image edit');
  const results:BatchEditResult[]=data.results;
  return Promise.all(results.map(async item=>item.status==='success'
    ? {...item,resultUrl:await checkedImage(item.resultUrl,{reference:images[item.index]||item.originalUrl,prompt})}
    : item));
}

export async function extendVideo(params: {
  originalVideoUrl: string;
  extensionPrompt: string;
  modelId?: string;
}): Promise<{ videoUrl: string; lastFrameUrl: string; extensionSegmentUrl: string; model: string }> {
  const lastFrameUrl = await extractLastFrame(params.originalVideoUrl);
  const modelId = params.modelId || 'wavespeed-i2v:wavespeed-ai/wan-2.2-i2v-720p';
  const genRes = await generateVideo(
    params.extensionPrompt,
    modelId,
    lastFrameUrl,
    true,
    true,
    '16:9',
    5
  );
  const stitchedUrl = await stitchVideos([params.originalVideoUrl, genRes.videoUrl]);
  return {
    videoUrl: stitchedUrl,
    lastFrameUrl,
    extensionSegmentUrl: genRes.videoUrl,
    model: genRes.model
  };
}
