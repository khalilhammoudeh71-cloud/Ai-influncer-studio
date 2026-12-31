import type { SpokenImagePrice } from '../../shared/spokenImageCommand';
import { canRecheckJob, readSavedJob, waitForConnection } from './mediaJobRecovery';
import {checkedImage,portraitPlan,personaPlan,type CheckMode} from './portraitCheck';
import { authFetch, type PersonaMediaQualityReport, type PersonaMediaRequest, type PersonaMediaResult } from './imageService';
import { compressForUpload } from '../utils/imageProcessing';
import { persistMediaStringsForPlayback } from './workspaceMediaService';

import { prepareStudioVideoSource } from './studioVideoSource';

export type MediaJobKind = 'image' | 'video' | 'edit' | 'upscale' | 'avatar';
export type MediaJobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled';

export interface MediaJobResult {
  sceneImageUrl?: string;
  sceneVerified?: boolean;
  sceneImageGenerated?: boolean;
  url: string;
  type?: 'image' | 'video';
  model?: string;
  imageUrl?: string;
  images?: Array<{ imageUrl: string; model?: string; promptUsed?: string }>;
  videoUrl?: string;
  promptUsed?: string;
  message?: string;
  participants?: string[];
  isRevision?: boolean;
  parentImageUrl?: string;
  quality?: PersonaMediaQualityReport | null;
  qualityRetried?: boolean;
}

export interface MediaJob {
  resultDeferred?: boolean;
  id: string;
  personaClientId: string | null;
  kind: MediaJobKind;
  status: MediaJobStatus;
  summary: string;
  result: MediaJobResult | null;
  avatarReview?: {url:string;portrait?:string};
  error: string | null;
  modelId: string | null;
  fallbackModelId: string | null;
  attempt: number;
  usedFallback: boolean;
  progress: number;
  stage: string;
  cancelRequested: boolean;
  isStale: boolean;
  createdAt: string;
  startedAt: string | null;
  updatedAt: string;
  completedAt: string | null;
}

function notifyMediaJobsChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('media-job-updated'));
}

async function readJobResponse(response: Response): Promise<{ job?: MediaJob; error?: string }> {
  if (response.status === 413) return { error: 'The media is too large to send. Try a smaller source file.' };
  const contentType = response.headers.get('content-type');
  if (!contentType?.includes('application/json')) {
    return { error: `Media job request failed (${response.status})` };
  }
  return response.json();
}

export async function createMediaJob(kind: MediaJobKind, personaClientId: string | undefined, request: Record<string, unknown>): Promise<MediaJob> {
  const response = await authFetch('/api/media-jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, personaClientId, request }),
  });
  const data = await readJobResponse(response);
  if (!response.ok || !data.job) throw new Error(data.error || 'Could not save this media job');
  notifyMediaJobsChanged();
  return data.job;
}

export async function runMediaJob(jobId: string, useFallback = false): Promise<MediaJob> {
  let data;
  try {
    const response = await authFetch(`/api/media-jobs/${encodeURIComponent(jobId)}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ useFallback }),
    });
    data = await readJobResponse(response);
    notifyMediaJobsChanged();
    if (!response.ok || !data.job) {
      const error = new Error(data.error || 'Media generation failed') as Error & { job?: MediaJob };
      error.job = data.job;
      throw Object.assign(error, {status:response.status});
    }
  } catch (error) {
    if (!canRecheckJob(error)) throw error;
    return waitForMediaJob(jobId);
  }
  if (data.job.status === 'succeeded') return data.job;
  return waitForMediaJob(jobId, data.job);
}

export async function getMediaJob(jobId: string): Promise<MediaJob> {
  const response = await authFetch(`/api/media-jobs/${encodeURIComponent(jobId)}`);
  const data = await readJobResponse(response);
  if (!response.ok || !data.job) throw Object.assign(new Error(data.error || 'Could not load this media job'), {status:response.status});
  return data.job;
}

export async function waitForMediaJob(jobId: string, initialJob?: MediaJob, onProgress?: (job: MediaJob) => void): Promise<MediaJob> {
  const deadline = Date.now() + 45 * 60 * 1000;
  const read = () => readSavedJob(() => getMediaJob(jobId), deadline);
  let job = initialJob || await read();
  while (job.status === 'queued' || job.status === 'running') {
    if (Date.now() >= deadline) {
      const error = new Error('This generation is still running in the background. You can close this page and check Jobs later.') as Error & { job?: MediaJob };
      error.job = job;
      throw error;
    }
    await waitForConnection(2500);
    job = await read();
    onProgress?.(job);
    notifyMediaJobsChanged();
  }
  if (job.status === 'failed' || job.status === 'canceled') {
    const error = new Error(job.status === 'canceled' ? 'Media generation canceled' : job.error || 'Media generation failed') as Error & { job?: MediaJob };
    error.job = job;
    throw error;
  }
  return job;
}

export async function cancelMediaJob(jobId: string): Promise<MediaJob> {
  const response = await authFetch(`/api/media-jobs/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' });
  const data = await readJobResponse(response);
  if (!response.ok || !data.job) throw new Error(data.error || 'Could not cancel this media job');
  notifyMediaJobsChanged();
  return data.job;
}

export async function createAndRunMediaJob(kind: MediaJobKind, personaClientId: string | undefined, request: Record<string, unknown>): Promise<MediaJob> {
  const job = await createMediaJob(kind, personaClientId, request);
  return runMediaJob(job.id);
}

export async function listMediaJobs(personaClientId?: string, view?: 'notices'): Promise<MediaJob[]> {
  const suffix = view === 'notices' ? '?view=notices' : personaClientId ? `?personaId=${encodeURIComponent(personaClientId)}` : '';
  const response = await authFetch(`/api/media-jobs${suffix}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Could not load media jobs');
  return Array.isArray(data.jobs) ? data.jobs : [];
}

export async function deleteMediaJob(jobId: string): Promise<void> {
  const response = await authFetch(`/api/media-jobs/${encodeURIComponent(jobId)}`, { method: 'DELETE' });
  if (!response.ok && response.status !== 204) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || 'Could not remove media job');
  }
  notifyMediaJobsChanged();
}

export async function requestPersonaMediaJob(params: PersonaMediaRequest): Promise<PersonaMediaResult> {
  // Keep the saved request small while retaining enough context for unsaved/local personas.
  // The server reloads the canonical persona and creator profile for the signed-in account.
  const persona = params.persona;
  const compactRequest = {
    ...params,
    persona: {
      id: persona.id,
      name: persona.name,
      niche: persona.niche,
      tone: persona.tone,
      bio: persona.bio,
      visualStyle: persona.visualStyle,
      faceDescriptor: persona.faceDescriptor,
      avatar: persona.avatar,
      referenceImage: persona.referenceImage,
      alternateReferenceImage: persona.alternateReferenceImage,
      additionalReferenceImages: persona.additionalReferenceImages,
    },
  };
  const job = await createAndRunMediaJob(params.type, persona.id, compactRequest as unknown as Record<string, unknown>);
  const result = job.result;
  if (!result?.url) throw new Error(job.error || `${params.type === 'image' ? 'Image' : 'Video'} generation failed`);
  return {
    success: true,
    type: params.type,
    url: params.type==='image' ? await checkedImage(result.url,personaPlan(params,result)) : result.url,
    model: result.model,
    promptUsed: result.promptUsed,
    message: result.message || `Done — your ${params.type} is ready.`,
    participants: result.participants,
    isRevision: result.isRevision,
    parentImageUrl: result.parentImageUrl,
    quality: result.quality,
    qualityRetried: result.qualityRetried,
  };
}

async function compressRequestImages(request: Record<string, unknown>) {
  const compressed = { ...request };
  for (const key of ['referenceImage', 'sourceImage', 'additionalImage', 'maskImage'] as const) {
    if (typeof compressed[key] === 'string' && compressed[key]) {
      compressed[key] = await compressForUpload(compressed[key] as string);
    }
  }
  if (Array.isArray(compressed.additionalImages)) {
    compressed.additionalImages = await Promise.all(compressed.additionalImages.map(image => (
      typeof image === 'string' && image ? compressForUpload(image) : image
    )));
  }
  return compressed;
}

export async function studioImageJob(personaClientId: string | undefined, request: Record<string, unknown>) {
  const compactRequest = await compressRequestImages({ ...request, requestMode: 'studio' });
  const job = await createAndRunMediaJob('image', personaClientId, compactRequest);
  if (!job.result?.url) throw new Error(job.error || 'Image generation failed');
  if (job.result.images?.length) {
    return Promise.all(job.result.images.map(async image => ({
      imageUrl: await checkedImage(image.imageUrl,portraitPlan(request)),
      model: image.model || job.result?.model || String(request.modelId || ''),
      promptUsed: image.promptUsed || job.result?.promptUsed || '',
    })));
  }
  return {
    imageUrl: await checkedImage(job.result.url,portraitPlan(request)),
    model: job.result.model || String(request.modelId || ''),
    promptUsed: job.result.promptUsed || '',
  };
}

export async function studioVideoJob(personaClientId:string|undefined,request:Record<string,unknown>,progress:(s:string)=>void=()=>{}){
  const url=request.sourceVideo;
  if(typeof url!=='string'||!url||url.startsWith('data:image')||/extend|motion-control|reference-to-video|lip-sync|avatar/i.test(String(request.modelId)))
    return singleVideoJob(personaClientId,request);
  const {editVideo,encodeVideo,loadClip}=await import('./segmentEdits');
  const source=await loadClip(url);
  if(String(request.modelId).startsWith('wavespeed-v2v:'))return queueEdit(personaClientId,source,request,progress);
  const {supabase}=await import('../lib/supabase');
  const {data}=await supabase.auth.getSession();
  if(!data.session)throw Error('Please sign in to edit a video.');
  return editVideo(source,request,r=>singleVideoJob(personaClientId,r),async blob=>{
    const [url]=await persistMediaStringsForPlayback([await encodeVideo(blob)]);
    return url;
  },JSON.stringify([data.session.user.id,personaClientId]),progress);
}

export async function queueEdit(persona:string|undefined,source:Blob,settings:Record<string,unknown>,
  progress:(s:string)=>void,sections?:import('../../shared/continuity').Section[]){
  const {videoLength}=await import('../components/retakeVideo');
  const {prepareWorkspaceValueForStorage}=await import('./workspaceMediaService');
  const {encodeVideo}=await import('./segmentEdits');
  const measured=await videoLength(source);
  if(!Number.isFinite(measured)||measured<.5||measured>30.05)throw Error('Choose a clip between 0.5 and 30 seconds.');
  const length=Math.min(measured,30);
  const {prepareEditSource}=await import('./videoCleanup');
  const prepared=await prepareEditSource(source,String(settings.prompt||''),sections,length,progress);
  progress('Uploading privately… Keep this tab open.');
  const ref=await prepareWorkspaceValueForStorage(await encodeVideo(new Blob([prepared],{type:prepared.type.split(';')[0]||'video/mp4'})));
  if(!ref.startsWith('supabase-media://'))throw Error('Private upload failed.');
  const {sourceVideo,enhanced,...request}=settings;
  const project={obstructionPrepared:prepared!==source,source:ref.slice('supabase-media://'.length),length,enhanced:enhanced===true,
    sections:sections?.map(s=>({...s,end:Math.min(s.end,length)}))??[{start:0,end:length}]};
  const queued=await createMediaJob('video',persona,{...request,requestMode:'studio',project});
  const update=(job:MediaJob)=>progress((job.stage||'Queued')+' · Safe to leave. Find it in Jobs.');
  update(queued);
  const job=await waitForMediaJob(queued.id,queued,update).catch(e=>{
    throw Error((e.message||'Edit interrupted.')+' Open Jobs to check or retry this edit without starting over.');
  });
  if(!job.result?.url)throw Error('Check Jobs for this edit.');
  return {videoUrl:job.result.url,model:job.result.model||String(request.modelId),sceneImageUrl:undefined,sceneVerified:undefined};
}

export async function singleVideoJob(personaClientId: string | undefined, request: Record<string, unknown>) {
  const compactRequest = await compressRequestImages({ ...request, requestMode: 'studio' });
  if (typeof compactRequest.sourceVideo === 'string') {
    compactRequest.sourceVideo = await prepareStudioVideoSource(compactRequest.sourceVideo, persistMediaStringsForPlayback);
  }
  const job = await createAndRunMediaJob('video', personaClientId, compactRequest);
  if (!job.result?.url) throw new Error(job.error || 'Video generation failed');
  return { videoUrl: job.result.url, model: job.result.model || String(request.modelId || ''),sceneImageUrl:job.result.sceneImageUrl,sceneVerified:job.result.sceneVerified };
}

export async function editImageJob(
  personaClientId: string | undefined,
  sourceImage: string,
  prompt: string,
  modelId: string,
  additionalImage?: string,
  maskImage?: string,
  aspectRatio?: string,
  photoFrame?: import("../../shared/photoFrame").PhotoFrame | import("../../shared/photoFrame").FaceFocus,
  referenceRole?: import("../../shared/referenceRoles").ReferenceRole,
  checkMode?:CheckMode,
) {
  const compressedSource = await compressForUpload(sourceImage);
  const compressedAdditional = additionalImage ? await compressForUpload(additionalImage) : undefined;
  const compressedMask = maskImage ? await compressForUpload(maskImage) : undefined;
  const job = await createAndRunMediaJob('edit', personaClientId, {
    sourceImage: compressedSource,
    prompt,
    modelId,
    additionalImage: compressedAdditional,
    maskImage: compressedMask,
    photoFrame,
    referenceRole,
    aspectRatio,
  });
  if (!job.result?.url) throw new Error(job.error || 'Image editing failed');
  const plan=portraitPlan({sourceImage,additionalImage,maskImage,photoFrame,referenceRole,prompt});
  if(checkMode)plan.mode=checkMode;
  return { jobId:job.id, imageUrl: await checkedImage(job.result.url,plan), model: job.result.model || modelId };
}

export async function upscaleImageJob(personaClientId: string | undefined, sourceImage: string, modelId: string, targetResolution?: string) {
  const compressedSource = await compressForUpload(sourceImage);
  const job = await createAndRunMediaJob('upscale', personaClientId, { sourceImage: compressedSource, modelId, targetResolution });
  if (!job.result?.url) throw new Error(job.error || 'Image upscaling failed');
  return { jobId:job.id, imageUrl: await checkedImage(job.result.url,{reference:sourceImage,mode:'review'}), model: job.result.model || modelId };
}

export async function createTalkingAvatarJob(personaClientId: string | undefined, request: Record<string, unknown>) {
  const portraitImage = typeof request.portraitImage === 'string'
    ? await compressForUpload(request.portraitImage)
    : request.portraitImage;
  // Keep both tracks out of the JSON request, including audio from voice synthesis.
  const media = {...request};
  if (typeof request.video === 'string' && request.video) {
    const [video, audio] = await persistMediaStringsForPlayback([
      request.video, typeof request.audioUrl === 'string' ? request.audioUrl : '',
    ]);
    media.video = video;
    if (audio) media.audioUrl = audio;
  } else if (typeof request.audioUrl === 'string' && request.audioUrl.startsWith('data:audio/')) {
    [media.audioUrl] = await persistMediaStringsForPlayback([request.audioUrl]);
  }
  return createMediaJob('avatar', personaClientId, { ...media, portraitImage });
}

export async function talkingAvatarJob(personaClientId: string | undefined, request: Record<string, unknown>) {
  const queued = await createTalkingAvatarJob(personaClientId, request);
  const job = await runMediaJob(queued.id);
  if (!job.result?.url) throw new Error(job.error || 'Talking avatar generation failed');
  return { jobId:job.id, videoUrl: job.result.url, model: job.result.model || String(request.model || 'Talking Avatar'),sceneImageUrl:job.result.sceneImageUrl,sceneVerified:job.result.sceneVerified };
}

export async function quoteSpokenImage(requestedModel: string | null, requireReferences: boolean, signal: AbortSignal) {
  const response = await authFetch('/api/persona/spoken-image/quote', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestedModel, requireReferences }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
  });
  const data = await readJobResponse(response) as { prices?: SpokenImagePrice[]; error?: string };
  if (!response.ok || !Array.isArray(data.prices) || !data.prices.length ||
      !data.prices.every(price => price?.id && price.name && Number.isSafeInteger(price.credits) && price.credits > 0)) {
    throw new Error(data.error || 'Could not verify image pricing.');
  }
  return data.prices;
}

export class SpokenImageDeclined extends Error {}

export async function startSpokenPersonaImage(input: {
  imageReviewModelId?: string;
  approvedPrices: SpokenImagePrice[];
  portraitShortcut?: boolean;
  personaId?: string; surface: 'super-agent' | 'persona-chat'; conversationId?: string; finalizedTurn: string; prompt: string; requestedModel: string | null; confirmationId: string;
}, signal: AbortSignal) {
  const response = await authFetch('/api/persona/spoken-image/confirm', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input), signal,
  });
  const data = await readJobResponse(response) as { job?: MediaJob; modelName?: string; error?: string; submitted?: boolean };
  if (data.submitted === false) throw new SpokenImageDeclined(data.error);
  if (!response.ok || !data.job) throw new Error(data.error || 'Could not verify or queue that spoken image.');
  notifyMediaJobsChanged();
  return { job: data.job, modelName: data.modelName || data.job.modelId || 'the selected model' };
}
