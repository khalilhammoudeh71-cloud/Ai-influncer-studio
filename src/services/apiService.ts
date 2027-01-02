import type { DubInput, DubStatus } from '../../shared/dubbing';
import {checkCreditShortage} from './creditShortage';
import type { PlanningModel } from '../../shared/planningModels';
import { withDeadline } from '../utils/requestDeadline';
import { voiceCloningModel } from '../../shared/voiceCloningModels';
import type { CloneResult } from '../../shared/personaVoiceLifecycle';
import type { VoiceRemixInput, VoiceRemixResult, SaveRemixedVoiceInput, SavedRemixedVoiceResult } from '../../shared/voiceRemix';
import type { Persona, GeneratedImage, RevenueEntry, PlannedPost } from '../types';
import { supabase } from '../lib/supabase';
import { preparePersonaMediaForStorage, resolvePersonaMediaFromStorage, persistMediaStringsForPlayback } from './workspaceMediaService';
import { apiRetryDelayMs, shouldRetryApiRequest } from './apiResilience';

export type SocialPlatform = 'instagram' | 'tiktok';

export interface SocialTrend {
  id: string;
  platform: SocialPlatform;
  title: string;
  description: string;
  sourceUrl: string;
  thumbnailUrl: string | null;
  videoUrl: string | null;
  authorName: string;
  authorHandle: string;
  authorAvatarUrl: string | null;
  publishedAt: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  engagementRate: number | null;
  trendScore: number;
  region: string | null;
}

export interface SocialCreatorSignal {
  id: string;
  platform: SocialPlatform;
  name: string;
  handle: string;
  avatarUrl: string | null;
  profileUrl: string;
  postsObserved: number;
  averageViews: number | null;
  averageEngagementRate: number | null;
  topPostUrl: string;
}

export interface SocialTrendsResponse {
  trends: SocialTrend[];
  creators: SocialCreatorSignal[];
  collectedAt: string;
  cached: boolean;
  partial: boolean;
  sources: SocialPlatform[];
  errors: Array<{ platform: SocialPlatform; message: string }>;
  credits: Partial<Record<SocialPlatform, { charged: number | null; remaining: number | null }>>;
  methodology: string;
}

export interface ModelCatalogNotification {
  id: string;
  modelId: string;
  name: string;
  provider: string;
  type: string;
  discoveredAt: string;
}

export interface ModelCatalogStatus {
 activeFlashModel: string;
 scheduledRefreshConfigured: boolean;
 checkedAt: string | null;
 stale: boolean;
 providers: Record<string,{configured:boolean;ok:boolean;discovered?:number;error?:string}>;
 adapterManagedProviders: string[];
}

export interface ModelCatalogNotificationsResponse {
  checkedAt: string | null;
  notifications: ModelCatalogNotification[];
  unreadCount: number;
}

export type ChannelPostPerformance = 'top' | 'typical' | 'needs-attention';

export interface SocialChannelPost extends SocialTrend {
  performance: ChannelPostPerformance;
  performanceVsMedian: number | null;
}

export interface SocialChannelAnalysisResponse {
  platform: SocialPlatform;
  handle: string;
  profileUrl: string;
  collectedAt: string;
  cached: boolean;
  postsAnalyzed: number;
  averageViews: number | null;
  medianViews: number | null;
  averageLikes: number | null;
  averageComments: number | null;
  averageShares: number | null;
  averageEngagementRate: number | null;
  posts: SocialChannelPost[];
  topPosts: SocialChannelPost[];
  opportunityPosts: SocialChannelPost[];
  insights: string[];
  credits: { charged: number | null; remaining: number | null };
  methodology: string;
}

export async function getAuthHeaders(expectedOwner?: string): Promise<HeadersInit> {
  try {
    const sessionRes = await withDeadline(supabase.auth.getSession(), 'Sign-in connection timed out. Retry your request.');
    if (expectedOwner && sessionRes?.data?.session?.user?.id !== expectedOwner) {
      throw new Error('Your sign-in changed. Start a new call to clone your voice.');
    }
    const token = sessionRes?.data?.session?.access_token;
    return token ? { 'Authorization': `Bearer ${token}` } : {};
  } catch (e) {
    console.error('Error fetching Supabase auth session:', e);
    throw e;
  }
}

let authRefreshPromise: Promise<void> | null = null;

async function refreshAuthSessionOnce(): Promise<void> {
  if (authRefreshPromise) return authRefreshPromise;
  authRefreshPromise = (async () => {
    const result = await withDeadline(supabase.auth.refreshSession(), 'Session refresh timed out. Retry your request.');
    if (result.error) throw result.error;
  })().finally(() => {
    authRefreshPromise = null;
  });
  return authRefreshPromise;
}

async function extractErrorMessage(res: Response): Promise<string> {
  try {
    const text = await res.text();
    try {
      const err = JSON.parse(text);
      const raw = typeof err === 'string' ? err : (err?.error || err?.message || err?.detail || err?.msg);
      if (raw && typeof raw === 'string' && raw.trim()) return raw;
    } catch {
      if (text && text.trim() && text.length < 200 && !text.includes('<!DOCTYPE')) return text;
    }
  } catch {}
  if (res.status >= 500) {
    return `The service is temporarily unavailable (${res.status} ${res.statusText || 'Server Error'}). Please try again.`;
  }
  return res.statusText ? `${res.statusText} (${res.status})` : `Request failed with status ${res.status}`;
}

async function requestWithBody<T>(url: string, body: unknown, scope?: { signal: AbortSignal; owner: string }): Promise<T> {
  const authHeaders = await getAuthHeaders(scope?.owner);
  const res = await fetch(`/api${url}`, {
    signal: scope?.signal,
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      ...authHeaders
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    await checkCreditShortage(res);
    const errMsg = await extractErrorMessage(res);
    throw Object.assign(new Error(errMsg), { status: res.status });
  }
  return res.json();
}

async function hydrateAndMigratePersonaMedia(persona: Persona): Promise<Persona> {
  try {
    const prepared = await preparePersonaMediaForStorage(persona);
    if (JSON.stringify(prepared) !== JSON.stringify(persona)) {
      await request<Persona>(`/personas/${encodeURIComponent(persona.id)}`, {
        method: 'PUT',
        body: JSON.stringify(prepared),
      });

      await Promise.all((prepared.visualLibrary || []).map(async (media, index) => {
        if (JSON.stringify(media) === JSON.stringify(persona.visualLibrary?.[index])) return;
        await request<GeneratedImage>(`/personas/${encodeURIComponent(persona.id)}/images`, {
          method: 'POST',
          body: JSON.stringify(media),
        });
      }));
    }
    return resolvePersonaMediaFromStorage(prepared);
  } catch (error) {
    console.warn('[Persona Media Migration] Using the existing media for this session:', error);
    return persona;
  }
}

const API_BASE = '/api';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const method = String(options?.method || 'GET').toUpperCase();
  let lastNetworkError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const authHeaders = await getAuthHeaders();
    let res: Response;
    try {
      res = await fetch(`${API_BASE}${url}`, {
        ...options,
        signal: method === 'GET' || url.startsWith('/workspace') ? (options?.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000)) : options?.signal,
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
          ...options?.headers,
        },
      });
    } catch (error) {
      options?.signal?.throwIfAborted();
      lastNetworkError = error;
      if (!shouldRetryApiRequest({ method, attempt, networkError: true })) throw error;
      await new Promise(resolve => setTimeout(resolve, apiRetryDelayMs(attempt)));
      continue;
    }

    await checkCreditShortage(res);
    if (res.ok) return res.json();
    if (shouldRetryApiRequest({ method, attempt, status: res.status })) {
      if (res.status === 401) {
        await refreshAuthSessionOnce().catch(() => {});
      } else {
        await new Promise(resolve => setTimeout(resolve, apiRetryDelayMs(attempt)));
      }
      continue;
    }
    const errMsg = await extractErrorMessage(res);
    throw Object.assign(new Error(errMsg), { status: res.status });
  }
  throw lastNetworkError instanceof Error ? lastNetworkError : new Error('The service is temporarily unavailable. Please try again.');
}

export const api = {
  personaIdentity: {
    review: (anchorImage:string,candidateImage:string) => request<{status:'passed'|'failed'|'uncertain'|'unavailable';reasons:string[]}>('/persona-identity/review',{method:'POST',body:JSON.stringify({anchorImage,candidateImage})}),
  },
  modelCatalog: {
    planning: () => request<PlanningModel[]>('/agent/planning-models'),
    status: () => request<ModelCatalogStatus>('/model-catalog/status'),
    notifications: () => request<ModelCatalogNotificationsResponse>('/model-catalog/notifications'),
    markNotificationsRead: () => request<{ readAt: string; unreadCount: number }>('/model-catalog/notifications/read', { method: 'POST' }),
  },
  workspaceState: {
    list: () => request<Array<{ key: string; value: string; updatedAt: string }>>('/workspace-state'),
    save: (key: string, value: string, clientUpdatedAt?: string) =>
      request<{ key: string; value: string; updatedAt: string }>(`/workspace-state/${encodeURIComponent(key)}`, {
        method: 'PUT',
        body: JSON.stringify({ value, clientUpdatedAt }),
      }),
    delete: (key: string) =>
      request<{ success: boolean }>(`/workspace-state/${encodeURIComponent(key)}`, { method: 'DELETE' }),
  },

  personas: {
    setAvatar: async (id: string, image: string) => {
      const prepared = await preparePersonaMediaForStorage({ avatar: image });
      const saved = await request<{ avatar: string; referenceImage?: string; voiceRevision: string }>(
        `/personas/${encodeURIComponent(id)}/avatar`, { method: 'PUT', body: JSON.stringify(prepared) },
      );
      if (!saved.avatar || saved.avatar !== prepared.avatar) throw new Error('Avatar change was not confirmed.');
      return resolvePersonaMediaFromStorage(saved);
    },
    removeSavedVoice: async (personaId: string, voiceId: string) => resolvePersonaMediaFromStorage(await request<Persona>(`/personas/${encodeURIComponent(personaId)}/saved-voices/${encodeURIComponent(voiceId)}`, { method: 'DELETE' })),
    list: async () => Promise.all((await request<Persona[]>('/personas')).map(hydrateAndMigratePersonaMedia)),
    create: async (p: Persona) => {
      const prepared = await preparePersonaMediaForStorage(p);
      return resolvePersonaMediaFromStorage(await request<Persona>('/personas', { method: 'POST', body: JSON.stringify(prepared) }));
    },
    update: async (p: Persona, options?: { preserveIdentity?: boolean }) => {
      const prepared = await preparePersonaMediaForStorage(p);
      return resolvePersonaMediaFromStorage(await request<Persona>(`/personas/${encodeURIComponent(p.id)}`, { method: 'PUT', body: JSON.stringify({ ...prepared, preserveIdentity: options?.preserveIdentity }) }));
    },
    delete: (id: string) => request<void>(`/personas/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    analyzeFace: (id: string, referenceImage?: string) => requestWithBody<{ faceDescriptor: string }>(`/personas/${encodeURIComponent(id)}/analyze-face`, { referenceImage }),
  },

  library: {
    list: async () => (await resolvePersonaMediaFromStorage(
      await request<Array<GeneratedImage & { personaId: string }>>('/library/images'),
    )),
  },

  images: {
    listByPersona: async (personaId: string) =>
      Promise.all((await request<GeneratedImage[]>(`/personas/${encodeURIComponent(personaId)}/images`)).map(resolvePersonaMediaFromStorage)),
    create: async (personaId: string, img: GeneratedImage) => {
      const prepared = await preparePersonaMediaForStorage(img);
      const saved = await request<GeneratedImage>(`/personas/${encodeURIComponent(personaId)}/images`, {
        method: 'POST',
        body: JSON.stringify(prepared),
      });
      return resolvePersonaMediaFromStorage(saved);
    },
    delete: (personaId: string, imageId: string) =>
      request<void>(`/personas/${encodeURIComponent(personaId)}/images/${encodeURIComponent(imageId)}`, { method: 'DELETE' }),
    generateVideo: async (params: { personaClientId?: string; prompt: string; modelId: string; sourceImage?: string | null; sourceVideo?: string | null; strength?: number; identityLock?: boolean; naturalLook?: boolean }) => {
      const { studioVideoJob } = await import('./mediaJobService');
      return studioVideoJob(params.personaClientId, params);
    },
  },

  revenue: {
    listByPersona: (personaId: string) => request<RevenueEntry[]>(`/revenue/${encodeURIComponent(personaId)}`),
    create: (entry: RevenueEntry) => request<RevenueEntry>('/revenue', { method: 'POST', body: JSON.stringify(entry) }),
    delete: (id: string) => request<void>(`/revenue/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },

  plannedPosts: {
    get: (personaId: string, platform: string) =>
      request<PlannedPost[]>(`/planned-posts/${encodeURIComponent(personaId)}?platform=${encodeURIComponent(platform)}`),
    save: (personaId: string, platform: string, posts: PlannedPost[]) =>
      request<PlannedPost[]>(`/planned-posts/${encodeURIComponent(personaId)}`, {
        method: 'PUT',
        body: JSON.stringify({ platform, posts }),
      }),
  },

  migrate: (data: {
    personas: Persona[];
    revenueEntries: Record<string, RevenueEntry[]>;
    plannedPosts: Record<string, Record<string, PlannedPost[]>>;
  }) => request<{ success: boolean }>('/migrate', { method: 'POST', body: JSON.stringify(data) }),

  updatePersonaInVault: async (persona: Persona) => {
    const prepared = await preparePersonaMediaForStorage(persona);
    const saved = await request<Persona>(`/personas/${encodeURIComponent(persona.id)}`, {
      method: 'PUT',
      body: JSON.stringify(prepared),
    });
    const hydrated = await resolvePersonaMediaFromStorage(saved);
    window.dispatchEvent(new CustomEvent('persona-updated', { detail: hydrated }));
    return hydrated;
  },

  getConfigStatus: async (options?: { throwOnError?: boolean }) => {
    try {
      return await request<{
        openai: boolean;
        gemini: boolean;
        wavespeed: boolean;
        higgsfield: boolean;
        elevenlabs: boolean;
        heygen: boolean;
        scrapeCreators: boolean;
        database: boolean;
        databaseConnected: boolean | null;
      }>('/config-status');
    } catch (error) {
      if (options?.throwOnError) throw error;
      return { openai: false, gemini: false, wavespeed: false, higgsfield: false, elevenlabs: false, heygen: false, scrapeCreators: false, database: false, databaseConnected: false };
    }
  },

  social: {
    getTrends: (params?: { platform?: 'all' | SocialPlatform; region?: string; refresh?: boolean }) => {
      const query = new URLSearchParams({
        platform: params?.platform || 'all',
        region: params?.region || 'US',
      });
      if (params?.refresh) query.set('refresh', 'true');
      return request<SocialTrendsResponse>(`/social/trends?${query.toString()}`);
    },
    getChannelAnalysis: (params: { platform: SocialPlatform; handle: string; region?: string; refresh?: boolean }) => {
      const query = new URLSearchParams({
        platform: params.platform,
        handle: params.handle,
        region: params.region || 'US',
      });
      if (params.refresh) query.set('refresh', 'true');
      return request<SocialChannelAnalysisResponse>(`/social/channel-analysis?${query.toString()}`);
    },
    generateTrendScript: (params: {
      trendName: string;
      trendDescription: string;
      trendNiche: string;
      persona: Persona | null;
    }) => requestWithBody<{
      concept: string;
      hook: string;
      voiceoverScript: string;
      visualPrompts: string[];
      hashtags: string[];
    }>('/generate-trend-script', params),
  },

  dubbing: {
    availability: () => request<{available:boolean;reason?:string}>('/dubbing'),
    submit: (input:DubInput) => request<{accepted:true}>('/dubbing',{
      method:'POST',body:JSON.stringify(input),signal:AbortSignal.timeout(55000),
    }),
    status: (id:string) => request<DubStatus>('/dubbing/'+encodeURIComponent(id)),
    async download(id:string,track:string,kind:'audio'|'captions') {
      const response = await fetch(API_BASE+'/dubbing/'+encodeURIComponent(id)+'/'+encodeURIComponent(track)+'/'+kind,
        {headers:await getAuthHeaders(),signal:AbortSignal.timeout(150000)});
      if (!response.ok) throw new Error('Could not download the dub. Refresh its status and try again.');
      return response.blob();
    },
  },
  voice: {
    elevenLabsToolData: (kind:string,params:Record<string,string>={})=>request<any>(`/elevenlabs-tools/${encodeURIComponent(kind)}?${new URLSearchParams(params)}`),
    transcribeReel: async (audio:string,signal:AbortSignal) => {
      const [ref] = await persistMediaStringsForPlayback([audio]);
      signal.throwIfAborted();
      return request<{lines:import('../../shared/callReel').RecordedLine[]}>('/conversation/recording',{
        method:'POST',body:JSON.stringify({audio:ref}),signal:AbortSignal.any([signal,AbortSignal.timeout(145_000)]),
      });
    },
    runElevenLabsTool: async (input:Record<string,any>)=>request<any>('/elevenlabs-tools',{method:'POST',body:JSON.stringify({...input,...(input.audio?{audio:await persistMediaStringsForPlayback(input.audio)}:{})}),signal:AbortSignal.timeout(input.action==='enhance'?265_000:65_000)}),
    elevenLabsToolStatus: (id:string)=>request<any>(`/elevenlabs-tools/operations/${encodeURIComponent(id)}`),
    remixVoice: (input: VoiceRemixInput) => request<VoiceRemixResult>('/voice-remixes', {method:'POST',body:JSON.stringify(input),signal:AbortSignal.timeout(65_000)}),
    remixVoiceStatus: (operationId: string) => request<VoiceRemixResult>(`/voice-remixes/${encodeURIComponent(operationId)}`),
    saveRemixedVoice: (input: SaveRemixedVoiceInput) => request<SavedRemixedVoiceResult>(`/voice-remixes/${encodeURIComponent(input.operationId)}/save`, {method:'POST',body:JSON.stringify(input),signal:AbortSignal.timeout(65_000)}),
    remixedVoiceSaveStatus: (operationId: string, generatedVoiceId: string) => request<SavedRemixedVoiceResult>(`/voice-remixes/${encodeURIComponent(operationId)}/saves/${encodeURIComponent(generatedVoiceId)}`),
    getVoices: (signal?: AbortSignal) =>
      request<{ voices: Array<{
        voice_id: string;
        readiness?: 'available' | 'processing' | 'verification_required';
        name: string;
        category: string;
        description: string;
        preview_url: string;
        labels: Record<string, string>;
        settings: { stability: number; similarity_boost: number; style: number };
      }> }>('/elevenlabs-voices', {signal}),
    getElevenLabsVoices: () =>
      request<{ voices: Array<{
        is_owner?: boolean;
        voice_id: string;
        name: string;
        category: string;
        description: string;
        preview_url: string;
        labels: Record<string, string>;
        settings: { stability: number; similarity_boost: number; style: number };
      }> }>('/elevenlabs-voices'),
    getHeyGenVoices: (signal?: AbortSignal) =>
      request<{ voices: Array<{
        voice_id: string;
        readiness?: 'available' | 'processing' | 'verification_required';
        name: string;
        language: string;
        gender: string;
        support_pause: boolean;
        support_locale: boolean;
        preview_audio_url: string;
      }>; hasMore: boolean; nextToken: string | null }>('/heygen-voices', {signal}),
    // A one-minute mono 24 kHz WAV fits inline. No separate copy of the
    // caller's sample is needed in the workspace media bucket.
    cloneFromCall: (engine: 'elevenlabs' | 'grok-tts' | 'minimax-clone', name: string, audio: string, speakerAuthorized: boolean, scope: {signal: AbortSignal; owner: string}) => {
      if (!speakerAuthorized) throw new Error('Confirm you are the speaker before cloning.');
      const common = {name, speakerAuthorized, retryRejected: false};
      if (engine === 'elevenlabs') return requestWithBody<CloneResult>('/elevenlabs-clone-voice',
        {...common, description: 'Super Agent voice call', sampleBase64: audio}, scope);
      if (engine === 'grok-tts') return requestWithBody<CloneResult>('/grok-voice-clones', {...common, reference: audio}, scope);
      return requestWithBody<CloneResult>('/voice-model-clones', {...common, engine, reference: audio, text: 'Hello. This is my voice preview.'}, scope);
    },
    cloneVoice: async (name: string, description: string, sampleBase64: string | string[], speakerAuthorized: boolean, retryRejected = false) =>
      requestWithBody<CloneResult>('/elevenlabs-clone-voice', {
        speakerAuthorized,
        retryRejected,
        name,
        description,
        ...(Array.isArray(sampleBase64) ? { sampleBase64s: await persistMediaStringsForPlayback(sampleBase64) } : { sampleBase64: (await persistMediaStringsForPlayback([sampleBase64]))[0] })
      }),
    voiceStatus: (id: string, personaId: string) => request<{ voiceId: string; name?: string; status: string }>(`/persona-voice-status/${encodeURIComponent(id)}?personaId=${encodeURIComponent(personaId)}`),
    cloneStatus: (id: string) => request<CloneResult>(`/voice-clones/${encodeURIComponent(id)}`),
    cloneWithModel: async (input:{engine:string;name:string;reference:string;text:string;speakerAuthorized:boolean;retryRejected?:boolean})=>requestWithBody<CloneResult>('/voice-model-clones',{...input,reference:(await persistMediaStringsForPlayback([input.reference]))[0]}),
    savedModelClones:()=>request<Array<{id:string;name:string;engine:string}>>('/voice-model-clones'),
    savedGrokClones:()=>request<{voices:Array<{id:string;name:string}>}>('/native-voice/grok/voices'),
    createGrokClone: async (name: string, sample: string, speakerAuthorized: boolean, retryRejected = false) => {
      if (!speakerAuthorized) throw new Error('Confirm permission to clone this speaker first.');
      const [reference] = await persistMediaStringsForPlayback([sample]);
      return requestWithBody<CloneResult>('/grok-voice-clones', {name, reference, speakerAuthorized, retryRejected});
    },
    grokCloneStatus: (id:string) => request<CloneResult>(`/grok-voice-clones/${encodeURIComponent(id)}`),
    modelCloneStatus:(id:string)=>request<CloneResult>(`/voice-model-clones/${encodeURIComponent(id)}`),
    previewVoice: (voiceId: string, text: string, voiceSettings?: Record<string, number>, emotion?: string, speechModel?: string, languageCode?: 'ar' | 'en', activePersona?:Partial<Persona>) => requestWithBody<{ audioUrl: string; voiceId: string }>('/persona-voice-preview', { voiceId, text, voiceSettings, emotion, speechModel, languageCode,activePersona }),
    generateScript: (params: { topic: string; persona: Persona; mode?: string; existingScript?: string; length?: string }) =>
      requestWithBody<{ script: string }>('/generate-voice-script', params),
    generateSpeech: async (params: {
      activePersona?: Partial<Persona>;
      text: string;
      voice?: string;
      emotion?: string;
      speechModel?: string;
      performancePrompt?: string;
      backgroundAtmosphere?: string;
      engine?: 'elevenlabs' | 'heygen' | 'openai' | 'gemini' | 'omnivoice' | 'minimax-clone' | 'qwen3-clone' | 'seed-speech' | 'chatterbox' | 'mureka-vocal' | 'qwen-tts' | string;
      voiceId?: string;
      voiceSettings?: { stability?: number; similarity_boost?: number; style?: number; speed?: number };
      voiceReference?: string;
      voiceReferenceText?: string;
      voiceReferences?: string[];
      personaName?: string;
      isPreview?: boolean;
      voicePrompt?: string;
      voiceLikeness?: number;
      voiceStability?: number;
      voiceStyleExaggeration?: number;
      voiceSpeakingSpeed?: number;
    }, options?: { signal?: AbortSignal }) =>
      (async () => {
        options?.signal?.throwIfAborted();
        if (params.engine === 'grok-tts') {
          if (!params.voiceId) throw new Error('Select a Grok voice first.');
          const result = await requestWithBody<{engine:string;voiceId:string;audioUrl:string}>('/generate-speech', {
            engine:params.engine, voiceId:params.voiceId, text:params.text, isPreview:params.isPreview,
            activePersona:params.activePersona?.id ? {id:params.activePersona.id} : undefined,
          });
          if (result.engine !== params.engine || result.voiceId !== params.voiceId || !result.audioUrl) {
            throw new Error('Grok did not confirm the selected voice.');
          }
          return result;
        }
        const prepared = await resolvePersonaMediaFromStorage(await preparePersonaMediaForStorage(params));
        options?.signal?.throwIfAborted();
        const model = voiceCloningModel(params.engine);
        if (model?.provider !== 'WaveSpeed' || !['reference','preset'].includes(model.kind)) return requestWithBody<{audioUrl:string;engine?:string}>('/generate-speech', prepared);
        type PreviewJob = {id:string;status:string;engine:string;audioUrl?:string};
        let job = await requestWithBody<PreviewJob>('/voice-preview-jobs', prepared);
        const deadline = Date.now() + 10 * 60 * 1000;
        options?.signal?.throwIfAborted();
        while (!job.audioUrl) {
          if (Date.now() > deadline) throw new Error('The provider is still rendering. Click Render voice again to check the same job without submitting another render.');
          await new Promise(resolve => setTimeout(resolve, 3000));
          options?.signal?.throwIfAborted();
          job = await request<PreviewJob>(`/voice-preview-jobs/${encodeURIComponent(job.id)}`, { signal: options?.signal });
        }
        return {audioUrl:job.audioUrl,engine:job.engine};
      })(),
    translateText: (params: { text: string; targetLanguage: string }) =>
      requestWithBody<{ translatedText: string }>('/translate-text', params),
    testVoiceClone: (params: {
      voiceId?: string;
      sampleBase64?: string;
      sampleBase64s?: string[];
      model: string;
      voiceSettings: { stability: number; similarityBoost: number; style: number; speed: number };
      testText?: string;
    }) => requestWithBody<{ audioUrl: string }>('/agent/test-voice-clone', params),
    setDefaultVoice: (params: {
      voiceId?: string;
      speakerAuthorized?: boolean;
      voiceReference?: string;
      voiceReferences?: string[];
      voiceName: string;
      model: string;
      voiceSettings: { stability: number; similarityBoost: number; style: number; speed: number };
    }) => requestWithBody<{ success: boolean; activeVoice: string; voiceId?: string; model?: string }>('/agent/set-default-voice', params),
  },

  influencer: {
    trending: (platform: 'tiktok' | 'instagram') =>
      request<any[]>(`/influencer/trending?platform=${platform}`),
  },

  runware: {
    getModelsAndLoras: () =>
      request<{
        models: Array<{ id: string; name: string; description: string; price: number }>;
        loras: Array<{ id: string; name: string; category: string; description: string; defaultWeight: number }>;
      }>('/runware/models'),
  },

  wiro: {
    getModels: () =>
      request<{
        models: Array<{ id: string; name: string; description: string; price: number }>;
        videoModels: Array<{ id: string; name: string; description: string; price: number }>;
        voiceModels?: Array<{ id: string; name: string; description: string; provider: string }>;
      }>('/wiro/models'),
  },

  billing: {
    promotions: (body:Record<string,unknown>)=>requestWithBody<{code:string;credits:number;cents:number;expires:string;enabled:boolean;used:number;claim_limit:number}[]>('/billing/promotions',body),
    redeem: (code:string)=>requestWithBody<{credits:number;cents:number;repeat?:boolean}>('/billing/redeem',{code}),
    checkoutStatus: (session:string) => request<{posted:boolean;granted?:number;reversed?:number}>('/stripe/checkout-status?session='+encodeURIComponent(session)),
    get: () => request<{ email: string; subscriptionStatus: string; credits: number; stripeCustomerId?: string; subscriptionPriceId?: string }>('/billing'),
    createCheckout: (priceId: string, type: 'subscription' | 'credits', amountCents?: number) => requestWithBody<{ url: string }>('/stripe/create-checkout', { priceId, type, amountCents }),
    portal: () => request<{ url: string }>('/stripe/portal', { method: 'POST' }),
  },
};
