import { useCallVideo } from '../components/call-avatar/useCallVideo';
import { CallButtons } from '../components/call-avatar/CallButtons';
import { interruptVideoReply, prepareReplyPlayer } from '../utils/avatarPlayback';
import {Grid2x2} from 'lucide-react';
import {appShortcut, findStudioApp, readAppDraft, refersToExport, type AppDraft} from '../../shared/agentApps';
import {originalFile} from '../components/AgentBrief';
import {WorkflowCard, WorkflowHistory, useWorkflows} from '../components/AgentWorkflow';
import {workflowRequest, workflowDescription, executableApps, workflowProblem} from '../utils/agentWorkflow';
import {requiresApproval} from '../utils/agentFlowRun';
import {beginFlow} from '../services/agentFlowStore';
import {AppCards, StudioPanel, StudioPicker, type AppSession, type StudioRenderer} from '../components/AgentApps';
import { GrokClonePanel } from '../components/GrokClonePanel';
import { grokVoiceStorageKey } from '../../shared/grokVoice';
import {channelIntent} from '../../shared/channelAgent';
import {checkedImage,personaPlan} from '../services/portraitCheck';
import {useMode,readMode,updateMode} from '../components/StudioRouting';
import {automatic} from '../../shared/studioRouting';
import {WalletCalls,CallPrice} from '../components/WalletCallContext';
import { VoiceAudioBuffer, wavDataUrl } from '../utils/voiceAudioCapture';
import { BrowserSpeechWatch, StudioVoiceTurns } from '../utils/studioVoiceTurns';
import { createSpokenImageDraft, SpokenImageCallHelp, type SpokenImageDraft } from '../components/SpokenImageCallHelp';
import { spokenImageCommand, type SpokenImagePrice } from '../../shared/spokenImageCommand';
import { spokenImageQueued, spokenImageFinished, spokenImageClarification, SPOKEN_IMAGE_FALLBACK_STATUS } from '../utils/spokenImageStatus';
import './AgentComposer.css';
import { AgentTaskResult } from '../components/AgentTaskResult';
import { isTaskDocument, type GeneralTaskResult } from '../../shared/agentGeneralTask';
import { AgentIdeaCard } from '../components/AgentIdeaCard';
import { ideaKey, readIdeaLibrary, rememberIdea, remixIdeaBrief, type IdeaEntry, type IdeaStatus } from '../../shared/agentIdeaLibrary';
import { readSavedCreatorProject, type CreatorProfile, type CustomShotPreset } from '../../shared/agentCreatorProfile';
import { AgentCreatorProfile } from '../components/AgentCreatorProfile';
import { buildReelIdeaBrief, type ReelIdea } from '../../shared/agentReelIdeas';
import { isProductionShot, legacyDrHPresets, productionStepsForExecution, setProductionPreset, suggestProductionPresets } from '../../shared/agentProductionPresets';
import type { PlanningModel } from '../../shared/planningModels';
import CompanyModelSelect from '../components/CompanyModelSelect';
import { visibleAgentExchange, reuseCampaignAssets } from '../utils/agentExchange';
import { readProjectBrief, serializeProjectBrief, projectBriefContext } from '../utils/agentProjectMemory';
import { CallClonePanel, useAgentCallClone, type CloneReceipt } from '../components/AgentCallClone';
import { CallAvatar } from '../components/call-avatar/CallAvatar';
import { AgentPhotoDialog, AgentPhotoThumbnail, useAgentPhoto } from '../components/call-avatar/AgentPhoto';
import { NativeVoiceCall } from '../components/NativeVoiceCall';
import { createStreamingSpeech } from '../utils/streamingSpeech';
import { SpeechEnginePilot } from '../components/SpeechEnginePilot';
import { shouldInterruptPersonaSpeech, isLikelyPersonaEcho, mergeVoiceTranscriptSegments, getVoiceTurnCommitDelay } from '../utils/voiceStability';
import { recognitionLanguage } from '../../shared/personaLanguage';
import { AgentCampaignCard } from '../components/AgentCampaignCard';
import { validateCampaign, type AgentCampaign } from '../../shared/agentCampaign';
import { readAgentChatResponse } from '../utils/agentChatResponse';
import { AgentRecovery } from '../components/AgentRecovery';
import { AgentAllowance } from '../components/AgentAllowance';
import { FirstShotReview } from '../components/FirstShotReview';
import { AgentPlanApproval, type PlanApproval } from '../components/AgentPlanApproval';
import { firstShotNeedsApproval, supportsBackground, type FirstShotTake } from '../../shared/agentRun';
import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Cpu, 
  Send, 
  Terminal, 
  Loader2, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles, 
  UserPlus, 
  CalendarRange, 
  Image as ImageIcon,
  ArrowRight,
  ShieldCheck,
  Zap,
  Paperclip,
  X,
  Check,
  Volume2,
  Video as VideoIcon,
  FileText,
  Mic,
  PhoneOff,
  DollarSign,
  Layers,
  Heart,
  Save,
  Clock,
  Coins,
  MessageSquare,
  Globe,
  TrendingUp,
  Award,
  Users,
  ChevronRight,
  ChevronLeft,
  ThumbsUp,
  ThumbsDown,
  Play,
  Pause,
  RefreshCw,
  Bot,
  Sliders,
  Film,
  Download,
  Edit3,
  Copy,
  Flame,
  RotateCcw,
  User,
  Plus,
  Link
} from 'lucide-react';
import { Persona, Tab } from '../types';
import VoiceCloneStudioModal from '../components/VoiceCloneStudioModal';
import { api } from '../services/apiService';
import { generatePersonaPlan } from '../utils/personaEngine';
import { generateImage, upscaleImage, authFetch, faceSwap, virtualTryOn, removeBackground } from '../services/imageService';
import { editImageJob, talkingAvatarJob, requestPersonaMediaJob, quoteSpokenImage, startSpokenPersonaImage, waitForMediaJob } from '../services/mediaJobService';
import { cn } from '../utils/cn';
import { SampleCloneForm } from '../components/AvatarVoiceClone';
import { SpokenModelPicker } from '../components/SpokenModels';
import { cloneFields, cloneSpeech, type SpokenClone } from '../services/spokenClones';
import { canAutoRun, restoreConversation, imagePersona, requireOutput, previousImage, taskContext } from '../utils/agentWorkspace';
import { readVoiceSetting, saveVoiceSetting, temporaryVoiceNotice } from '../utils/browserPreferences';
import { accountLocalStorage, getActiveStorageUserId } from '../utils/accountStorage';
import { withResultVersion, ResultVersion } from '../utils/agentVersions';
import { projectKeys, readProjects, AgentProject } from '../utils/agentProjects';
import { saveAgentHistory } from '../utils/agentHistoryPersistence';
import { prepareWorkspaceValueForStorage, resolveWorkspaceValueFromStorage } from '../services/workspaceMediaService';
import toast from 'react-hot-toast';
import { DEFAULT_VIDEO_MODEL_ID, DEFAULT_IMAGE_MODEL_ID } from '../../shared/mediaDefaults';
import { buildVoiceConversationHistory } from '../../shared/voiceConversationContext';
import { normalizeAgentSteps } from '../utils/agentStepValidation';
import { readVoiceTextStream, VoiceTurnScope } from '../utils/voiceStream';
import { buildAgentSpeechRequest, validateAgentSpeechResponse } from '../utils/agentVoice';
import { agentCostLabel, agentEscalationLabel } from '../utils/agentMode';

interface AgentViewProps {
  renderStudio: StudioRenderer;
  personas: Persona[];
  setPersonas: React.Dispatch<React.SetStateAction<Persona[]>>;
  selectedPersonaId?: string;
  onSelectPersona: (id: string) => void;
  nav: {
    push: (entry: { view: Tab | 'persona-builder'; subView?: string; params?: any }) => void;
    pop: () => void;
    replace: (entry: { view: Tab | 'persona-builder'; subView?: string; params?: any }) => void;
  };
}

interface Attachment {
  [originalFile]?: File;
  name: string;
  dataUrl: string;
  mimeType: string;
}

interface CollaborationMsg {
  agent: string;
  message: string;
}

const exportScope = Symbol('studio-export-scope');

function localAttachment(file: File): Attachment {
  return {name: file.name, mimeType: file.type, dataUrl: '', [originalFile]: file};
}

interface Message {
  [exportScope]?: {personaId?: string; owner: ReturnType<typeof getActiveStorageUserId>};
  studioApps?: AppDraft[];
  appResult?: string;
  [originalFile]?: File;
  appTurnId?: string;
  generalTask?: GeneralTaskResult;
  planningFailed?: boolean;
  reelIdeas?: { ideas: ReelIdea[]; pick: number; reason: string };
  nativeVoicePlan?: boolean;
  callVoice?: CloneReceipt;
  spokenImage?: { jobId?: string; model?: string; url?: string; pending?: boolean };
  campaign?: AgentCampaign;
  backgroundRunId?: string;
  backgroundUpdatedAt?: string;
  backgroundStatus?: string;
  backgroundRunError?: string;
  backgroundBudgetCredits?: number;
  backgroundUsedCredits?: number;
  id: string;
  role: 'user' | 'model';
  content: string;
  attachments?: Attachment[];
  status?: 'clarifying' | 'executing' | 'normal' | 'done';
  suggestedSteps?: any[];
  critiqueLogs?: string[];
  collaborationLogs?: CollaborationMsg[];
  creativeReview?: { status: 'reviewed' | 'unavailable'; kind: 'ideas' | 'production'; provider?: string; model?: string; promptTokens?: number; completionTokens?: number };
  agentMode?: {
    provider: string;
    model: string;
    effort: string;
    research: boolean;
    toolRounds: number;
    promptTokens?: number;
    completionTokens?: number;
    costUsd?: number;
    attemptCount?: number;
    escalatedFrom?: string[];
  };
  sources?: Array<{title:string;url:string}>;
  replanDepth?: number;
  planCard?: { title: string; steps: { title: string; estimatedCost: string }[]; totalCost: string };
  isExecuting?: boolean;
  execLogs?: string[];
  execSteps?: { 
    type: string; 
    params: any; 
    status: 'pending' | 'running' | 'success' | 'error' | 'done' | 'executing';
    resultUrl?: string;
    reviewBeforeContinuing?: boolean;
    jobId?: string;
    firstShotTakes?: FirstShotTake[];
    quality?: {status:string;summary?:string};
    resultUrls?: string[];
    resultVersions?: ResultVersion[];
    isActionLoading?: 'video' | 'upscale' | 'swap' | null;
  }[];
}

interface CustomPreset {
  name: string;
  prompt: string;
}

const GenerationProgressFrame: React.FC<{
  stepType: string;
  modelId?: string;
  prompt?: string;
}> = ({ stepType, modelId, prompt }) => {
  const [percent, setPercent] = useState(5);

  useEffect(() => {
    const isVideo = stepType === 'generate_video' || stepType === 'storyboard_sequence' || stepType === 'generate_talking_head';
    const totalDurationSeconds = isVideo ? 16 : 8;
    const intervalMs = 200;
    const totalTicks = (totalDurationSeconds * 1000) / intervalMs;
    const incrementPerTick = 90 / totalTicks;

    const timer = setInterval(() => {
      setPercent(prev => {
        if (prev >= 95) return 95;
        return Math.min(95, Math.floor(prev + incrementPerTick));
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [stepType]);

  const isVideo = stepType === 'generate_video' || stepType === 'storyboard_sequence' || stepType === 'generate_talking_head';
  const isVoice = stepType === 'generate_voice' || stepType === 'clone_voice';
  const isPersona = stepType === 'create_persona' || stepType === 'generate_content_plan';

  const resolvedModelName = modelId ? (
    modelId.includes('seedream') ? 'ByteDance SeeDream 5.0 Pro' :
    modelId.includes('gpt-image-2') || modelId.includes('gpt-image-1') ? 'GPT Image 2' :
    modelId.includes('imagen') ? 'Google Imagen 3 Fast' :
    modelId.includes('wan') ? 'Wan 2.2 Video' :
    modelId.includes('veo') ? 'Google Veo Omni' :
    modelId.includes('kling') ? 'Kling 3.0 Pro' :
    modelId.includes('elevenlabs') ? 'ElevenLabs Audio' :
    modelId.includes('omnivoice') ? 'Wavespeed OmniVoice' : modelId
  ) : (isVoice ? 'ElevenLabs / OmniVoice' : isPersona ? 'Studio Persona Engine' : 'Google Imagen 3 Fast');

  const stepTitle = isVoice 
    ? 'Synthesizing Voiceover Audio' 
    : isVideo 
      ? 'Rendering AI Video Story' 
      : isPersona 
        ? 'Architecting Persona Profile' 
        : 'Synthesizing Visual Asset';

  return (
    <div className="mt-2.5 p-3.5 bg-black/80 border border-amber-500/40 rounded-xl space-y-3 relative overflow-hidden shadow-2xl">
      {/* Background Animated Shimmer Glow */}
      <div 
        className="absolute inset-0 bg-gradient-to-r from-amber-500/10 via-amber-500/15 to-amber-500/10 transition-all duration-300 pointer-events-none"
        style={{ width: `${percent}%` }}
      />

      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
            {isVoice ? <Mic className="w-4 h-4 text-amber-400 animate-pulse" /> : isVideo ? <Film className="w-4 h-4 text-amber-400 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-400 animate-spin" />}
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-black text-white flex items-center gap-1.5">
              <span className="truncate">{stepTitle}</span>
              <span className="text-[9px] font-bold text-amber-300 bg-amber-500/20 border border-amber-500/30 px-2 py-0.5 rounded-full shrink-0">
                {resolvedModelName}
              </span>
            </div>
            {prompt && (
              <p className="text-[9px] text-zinc-400 truncate max-w-xs italic">
                "{prompt}"
              </p>
            )}
          </div>
        </div>

        {/* Live Percentage Badge */}
        <div className="text-right shrink-0">
          <div className="flex items-baseline gap-0.5 justify-end">
            <span className="text-xl font-black text-amber-400 tracking-tight font-mono">{percent}</span>
            <span className="text-xs font-bold text-amber-400 font-mono">%</span>
          </div>
          <span className="block text-[8px] font-extrabold uppercase tracking-wider text-zinc-400">
            {percent < 95 ? `${Math.ceil((100 - percent) * (isVideo ? 0.16 : 0.08))}s remaining` : 'Finalizing output...'}
          </span>
        </div>
      </div>

      {/* Visual Frame Skeleton Box */}
      <div className="relative z-10 w-full h-36 rounded-lg bg-zinc-950/90 border border-amber-500/30 flex flex-col items-center justify-center space-y-2.5 overflow-hidden shadow-inner">
        {/* Animated Progress Bar Fill */}
        <div className="w-56 bg-zinc-900 rounded-full h-2.5 overflow-hidden border border-white/10 p-0.5">
          <div 
            className="h-full bg-gradient-to-r from-amber-500 via-amber-500 to-amber-400 transition-all duration-300 rounded-full shadow-lg"
            style={{ width: `${percent}%` }}
          />
        </div>
        <div className="flex items-center gap-1.5">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
          <span className="text-[10px] font-black text-zinc-300 uppercase tracking-widest">
            Generating Matrix ({percent}%)
          </span>
        </div>
      </div>
    </div>
  );
};

const BASE_PRESETS: CustomPreset[] = [
  {
    name: "📸 Photoshoot",
    prompt: "Generate 3 photorealistic portrait photos of my AI influencer in a luxury penthouse wearing elegant evening outfit."
  },
  {
    name: "🎬 1-Min Video Storyboard",
    prompt: "Create a 1-minute video storyboard with 4 scenes: talking avatar intro, workout action shot, protein shake, and call to action."
  },
  {
    name: "🎙️ Voice Clone & Avatar",
    prompt: "Clone the voice from my uploaded video sample and generate a talking avatar saying 'Welcome to my exclusive channel!'."
  },
  {
    name: "📈 7-Day Content Plan",
    prompt: "Architect a 7-day content schedule for Instagram with high-converting hooks, viral caption ideas, and revenue strategies."
  }
];

// Helper to extract the last frame of a video segment in the browser
async function extractLastFrameFromVideo(videoUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.src = videoUrl;
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    
    // Set a timeout to reject if video doesn't load/seek
    const timeout = setTimeout(() => {
      video.onloadeddata = null;
      video.onseeked = null;
      reject(new Error('Video frame extraction timed out'));
    }, 12000);

    video.onloadeddata = () => {
      // Seek to 0.2 seconds before the end of the video
      video.currentTime = Math.max(0, video.duration - 0.2);
    };

    video.onseeked = () => {
      clearTimeout(timeout);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 480;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const base64 = canvas.toDataURL('image/jpeg', 0.9);
          resolve(base64);
        } else {
          reject(new Error('Failed to get canvas context'));
        }
      } catch (err) {
        reject(err);
      }
    };

    video.onerror = (e) => {
      clearTimeout(timeout);
      reject(new Error('Video loading error: ' + e));
    };
  });
}

// Helper to stitch multiple video segments into one WebM movie client-side
// Helper to stitch multiple video segments into one WebM movie client-side
async function stitchVideoSegments(
  videoUrls: string[],
  settingsMap?: Record<number, { start: number; end: number; speed: number; transition: 'none' | 'fade' | 'slide' | 'zoom' }>
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create canvas context');

  const stream = canvas.captureStream(30); // 30 fps
  const recordedChunks: Blob[] = [];
  
  const mediaRecorder = new MediaRecorder(stream, {
    mimeType: 'video/webm;codecs=vp9'
  });

  mediaRecorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      recordedChunks.push(event.data);
    }
  };

  const playAndRecordSegment = (url: string, idx: number): Promise<void> => {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      video.src = url;
      video.crossOrigin = 'anonymous';
      video.muted = true;
      video.autoplay = true;
      video.playsInline = true;

      const settings = settingsMap?.[idx] || { start: 0, end: 10, speed: 1.0, transition: 'none' };
      
      // Set playback speed
      video.playbackRate = settings.speed;

      let isEnded = false;
      let animFrameId: number;
      let frameCount = 0;
      const transitionFrames = 15; // 0.5s transition at 30fps

      // Trigger start trim time once metadata is loaded
      video.onloadedmetadata = () => {
        video.currentTime = settings.start;
      };

      const renderFrame = () => {
        if (isEnded) return;
        
        ctx.save();
        
        // Handle transitions (Fade, Slide, Zoom)
        if (settings.transition !== 'none' && frameCount < transitionFrames) {
          const progress = frameCount / transitionFrames;
          if (settings.transition === 'fade') {
            ctx.globalAlpha = progress;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          } else if (settings.transition === 'slide') {
            const xOffset = (1 - progress) * -canvas.width;
            ctx.drawImage(video, xOffset, 0, canvas.width, canvas.height);
          } else if (settings.transition === 'zoom') {
            const scale = 0.85 + progress * 0.15;
            const w = canvas.width * scale;
            const h = canvas.height * scale;
            const x = (canvas.width - w) / 2;
            const y = (canvas.height - h) / 2;
            ctx.drawImage(video, x, y, w, h);
          }
        } else {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        }

        ctx.restore();
        frameCount++;

        // Handle End Time trim limit check
        if (settings.end > 0 && video.currentTime >= settings.end) {
          isEnded = true;
          cancelAnimationFrame(animFrameId);
          resolve();
          return;
        }

        animFrameId = requestAnimationFrame(renderFrame);
      };

      video.onplay = () => {
        renderFrame();
      };

      video.onended = () => {
        if (!isEnded) {
          isEnded = true;
          cancelAnimationFrame(animFrameId);
          resolve();
        }
      };

      video.onerror = (e) => {
        isEnded = true;
        cancelAnimationFrame(animFrameId);
        reject(new Error('Error playing segment: ' + e));
      };
    });
  };

  return new Promise(async (resolve, reject) => {
    mediaRecorder.start();

    try {
      for (let i = 0; i < videoUrls.length; i++) {
        await playAndRecordSegment(videoUrls[i], i);
      }
      
      // Wait briefly to commit final frames
      await new Promise(r => setTimeout(r, 500));
      
      mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: 'video/webm' });
        const finalUrl = URL.createObjectURL(blob);
        resolve(finalUrl);
      };

      mediaRecorder.stop();
    } catch (err) {
      reject(err);
    }
  });
}
// Simple WAV encoder helper for Web Audio API buffers
function audioBufferToWav(buffer: AudioBuffer): Blob {
  const numOfChan = buffer.numberOfChannels;
  const length = buffer.length * numOfChan * 2 + 44;
  const bufferArr = new ArrayBuffer(length);
  const view = new DataView(bufferArr);
  const channels = [];
  let sampleRate = buffer.sampleRate;
  let offset = 0;
  let pos = 0;

  const setUint32 = (data: number) => { view.setUint32(pos, data, true); pos += 4; };
  const setUint16 = (data: number) => { view.setUint16(pos, data, true); pos += 2; };

  setUint32(0x46464952); // "RIFF"
  setUint32(length - 8); // file length - 8
  setUint32(0x45564157); // "WAVE"
  setUint32(0x20746d66); // "fmt " chunk
  setUint32(16);         // length of format chunk
  setUint16(1);          // PCM format
  setUint16(numOfChan);
  setUint32(sampleRate);
  setUint32(sampleRate * numOfChan * 2); // byte rate
  setUint16(numOfChan * 2);              // block align
  setUint16(16);                         // bits per sample
  setUint32(0x61746164); // "data" chunk
  setUint32(length - pos - 4); // chunk length

  for (let i = 0; i < numOfChan; i++) {
    channels.push(buffer.getChannelData(i));
  }

  while (pos < length) {
    for (let i = 0; i < numOfChan; i++) {
      let sample = Math.max(-1, Math.min(1, channels[i][offset]));
      sample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
      view.setInt16(pos, sample, true);
      pos += 2;
    }
    offset++;
  }

  return new Blob([bufferArr], { type: 'audio/wav' });
}
export default function AgentView(props: AgentViewProps) {
  const [projects,setProjects] = useState(() => readProjects(accountLocalStorage.getItem('super_agent_projects')));
  const [projectId,setProjectId] = useState('default');
  function createProject(name: string) {
    if (!name.trim()) return;
    const project = {id:crypto.randomUUID(),name:name.trim().slice(0,80)};
    const next = [...projects,project];
    try { accountLocalStorage.setItem('super_agent_projects',JSON.stringify(next)); }
    catch { toast.error('Project could not be saved.'); return; }
    setProjects(next); setProjectId(project.id);
  }
  return <AgentProjectView key={projectId} {...props} projectId={projectId} projects={projects} onProjectChange={setProjectId} onCreateProject={createProject} />;
}
function AgentProjectView({ renderStudio: renderAppScreen, personas, setPersonas, selectedPersonaId: propSelectedPersonaId, onSelectPersona, nav, projectId, projects, onProjectChange, onCreateProject }: AgentViewProps & {projectId:string;projects:AgentProject[];onProjectChange:(id:string)=>void;onCreateProject:(name:string)=>void}) {
  const walletCalls=React.useContext(WalletCalls);
  const keys = projectKeys(projectId);
  const presetPreferenceKey = `super_agent_production_presets_${projectId}`;
  const [productionPresetsEnabled, setProductionPresetsEnabled] = useState(() => accountLocalStorage.getItem(presetPreferenceKey) === 'true');
  const creatorProjectKey = `super_agent_creator_project_${projectId}`;
  const [creatorProject, setCreatorProject] = useState(() => {
    const saved = accountLocalStorage.getItem(creatorProjectKey);
    const defaults = readSavedCreatorProject(saved);
    return saved === null && accountLocalStorage.getItem(presetPreferenceKey) !== null
      ? { ...defaults, presets: legacyDrHPresets } : defaults;
  });

  function saveCreatorProject(profile: CreatorProfile, presets: CustomShotPreset[]) {
    const next = { profile, presets };
    accountLocalStorage.setItem(creatorProjectKey, JSON.stringify(next));
    setCreatorProject(next);
  }

  const ideaLibraryKey = `super_agent_idea_library_${projectId}`;
  const [ideaLibrary, setIdeaLibrary] = useState<IdeaEntry[]>(() => {
    try { return readIdeaLibrary(JSON.parse(accountLocalStorage.getItem(ideaLibraryKey) || '[]')); }
    catch { return []; }
  });
  const [ideaLibraryOpen, setIdeaLibraryOpen] = useState(false);
  const [ideaLibraryFilter, setIdeaLibraryFilter] = useState('saved');
  function persistIdeaLibrary(next: IdeaEntry[]): boolean {
    if (!getActiveStorageUserId()) { toast.error('Sign in to save project idea feedback.'); return false; }
    try {
      accountLocalStorage.setItem(ideaLibraryKey, JSON.stringify(next));
      setIdeaLibrary(next);
      return true;
    } catch { toast.error('Could not save idea feedback.'); return false; }
  }
  function recordIdea(idea: ReelIdea, status: IdeaStatus, reason?: string) {
    const next = rememberIdea(ideaLibrary, idea, status, reason);
    return persistIdeaLibrary(next) ? next : ideaLibrary;
  }
  function forgetIdea(idea: ReelIdea) {
    persistIdeaLibrary(ideaLibrary.filter(entry => ideaKey(entry.idea) !== ideaKey(idea)));
  }
  function renderIdeaCard(idea: ReelIdea, picked = false) {
    return <AgentIdeaCard key={ideaKey(idea)} idea={idea} picked={picked} busy={isSending}
      entry={ideaLibrary.find(entry => ideaKey(entry.idea) === ideaKey(idea))}
      onFeedback={(status, reason) => recordIdea(idea, status, reason)} onForget={() => forgetIdea(idea)}
      onBuild={() => { setIdeaLibraryOpen(false); const feedback = recordIdea(idea, 'built'); void sendMessage(buildReelIdeaBrief(idea, inputText), 'reel-build', feedback); }}
      onRemix={() => { setIdeaLibraryOpen(false); const feedback = recordIdea(idea, 'remixed'); void sendMessage(remixIdeaBrief(idea, inputText), 'reel-ideas', feedback); }} />;
  }

  const [backgroundError,setBackgroundError]=useState('');
  const [messages, setMessages] = useState<Message[]>(() => restoreConversation(accountLocalStorage.getItem(keys.history)));
  // Restore ongoing plans so a completion while Studio was closed is announced on return.
  const [observedRuns]=useState(()=>new Map(messages.flatMap(m=>m.backgroundRunId?
    [[m.backgroundRunId,{status:m.backgroundStatus,updated:m.backgroundUpdatedAt}] as const]:[])));
  const syncBackgroundRun = (run:any) => {
    const prior=observedRuns.get(run.id);
    if(prior?.updated&&Date.parse(prior.updated)>Date.parse(run.updatedAt))return;
    observedRuns.set(run.id,{status:run.status,updated:run.updatedAt});
    if(prior?.status==='running'&&run.status==='succeeded')toast.success('Super Agent finished a background plan.');
    if(prior?.status==='running'&&run.status==='failed')toast.error('A background plan needs attention. Check the last step.');
    if(prior?.status==='running'&&run.status==='paused'&&firstShotNeedsApproval(run.steps))toast('The first shot is ready for review.');
    setMessages(prev=>{
    const index=prev.findIndex(m=>m.id===run.messageId);
    const original:Message=index>=0?prev[index]:{id:run.messageId,role:'model' as const,content:'Saved background plan'};
    if(original.backgroundUpdatedAt && Date.parse(original.backgroundUpdatedAt)>Date.parse(run.updatedAt))return prev;
    const updated:Message={...original,studioApps:undefined,backgroundUpdatedAt:run.updatedAt,campaign:run.campaign || original.campaign,backgroundRunId:run.id,backgroundStatus:run.status,backgroundRunError:run.error || undefined,backgroundBudgetCredits:run.budgetCredits,backgroundUsedCredits:run.usedCredits,
      isExecuting:run.status==='running',status:run.status==='succeeded'?'done':run.status==='running'?'executing':'normal',
      execSteps:run.steps.map((step:any,i:number)=>({...original.execSteps?.[i],...step})),
      execLogs:run.error?[run.error]:[run.status==='running'?'Saved on the server. You can close this page.':run.status==='paused'?(firstShotNeedsApproval(run.steps)?'First shot ready for your approval.':'Paused before the next step. The current generation may still finish.'):run.status==='succeeded'?'All steps completed. Check the results below or in Generation progress.':'Plan needs attention.'],
    };
    if(index<0)return [...prev,updated];
    if(JSON.stringify(original)===JSON.stringify(updated))return prev;
    return prev.map((m,i)=>i===index?updated:m);
    });
  };
  useEffect(()=>{
    let disposed=false;
    const owner=getActiveStorageUserId();
    const refresh=async()=>{
      try{
        const res=await authFetch(`/api/agent-runs?projectId=${encodeURIComponent(projectId)}`);
        const data=await res.json();if(!res.ok)throw new Error(data.error||'Background status unavailable');
        if(!disposed&&owner===getActiveStorageUserId()){
          setBackgroundError('');
          for(const run of data.runs||[]){
            syncBackgroundRun(run);
          }
        }
      }catch(e){if(!disposed)setBackgroundError(e instanceof Error?e.message:'Background status unavailable');}
    };
    void refresh();const timer=setInterval(refresh,5000);
    return()=>{disposed=true;clearInterval(timer);};
  },[projectId]);
  const backgroundAction=async(id:string,action:string)=>{
    try{const res=await authFetch(`/api/agent-runs/${encodeURIComponent(id)}/${action}`,{method:'POST'});const data=await res.json();if(!res.ok)throw new Error(data.error);syncBackgroundRun(data.run);}catch(e){toast.error(e instanceof Error?e.message:'Could not update plan');}
  };

  const [historySaving,setHistorySaving] = useState(false);
  const [historySaveFailed,setHistorySaveFailed] = useState(false);
  const effectiveSelectedPersonaId = propSelectedPersonaId;
  const agentPhoto = useAgentPhoto(personas.find(p => p.id === effectiveSelectedPersonaId));
  const agentFace = agentPhoto.face;
  const hasSavedPersonaForBackground = personas.some(p => p.id === effectiveSelectedPersonaId && p.id !== 'empty');
  const [inputText, setInputText] = useState('');
  const [composerExpanded,setComposerExpanded] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [pendingDocumentUploads, setPendingDocumentUploads] = useState(0);
  const [generalTaskMode, setGeneralTaskMode] = useState(false);
  const viewMounted = useRef(false);
  useEffect(() => { viewMounted.current = true; return () => { viewMounted.current = false; }; }, []);
  const currentExchangeMessages = visibleAgentExchange(messages);
  const [showApps,setShowApps] = useState(false);
  const [nextInput,setNextInput] = useState<File>();
  const [appSession,setAppSession] = useState<AppSession>();
  const activeLaunch = useRef<string>('');
  const flowOwner=getActiveStorageUserId()||'';
  const callClone=useAgentCallClone(JSON.stringify([flowOwner,projectId,effectiveSelectedPersonaId]),(id,content,callVoice)=>{
    setMessages(prev=>prev.some(m=>m.id===id)
      ?prev.map(m=>m.id===id?{...m,content,callVoice}:m)
      :[...prev.slice(-99),{id,role:'model',content,callVoice}]);
  });
  const callVideo = useCallVideo(agentFace, true);
  const cloningInCall=callClone.activeCall==='studio';
  useEffect(() => { if (cloningInCall) callVideo.select(false); }, [cloningInCall, callVideo.select]);
  const flowPersona=personas.find(p=>p.id===effectiveSelectedPersonaId&&p.id!=='empty');
  const flowScope=(message:string)=>({owner:flowOwner,project:projectId,persona:flowPersona?.id||'',message});
  const flows=useWorkflows(flowOwner,projectId,flowPersona?.id||'');
  const flowFor=(message:string)=>flows.find(r=>r.scope.message===message);
  const latestAppTurn = currentExchangeMessages.find(m=>m.studioApps?.length);
  function openApp(draft:AppDraft,source?:Message) {
    const app = findStudioApp(draft.appId);
    if (!app || appSession) return;
    const owner=getActiveStorageUserId();
    const id=source?.id || crypto.randomUUID();
    const original=source ? messages.find(m=>m.id===source.appTurnId) : undefined;
    const inputs=source ? original?.attachments : attachments;
    const files=!source && nextInput ? [nextInput] : (inputs||[]).flatMap(a=>a[originalFile] ? [a[originalFile]!] : []);
    if (source && inputs?.length && !files.length) toast('Please choose the original file again in the app.');
    if (!source) {
      const turnId=crypto.randomUUID();
      const user:Message={id:turnId,role:'user',content:draft.prompt || 'Open '+app.title,attachments:nextInput ? [localAttachment(nextInput)] : attachments};
      const reply:Message={id,role:'model',content:'Selected '+app.title+'.',studioApps:[draft],appTurnId:turnId};
      setMessages(prev=>[...prev.slice(-98),user,reply]);
      if(!nextInput){setInputText('');setAttachments([]);}
      setNextInput(undefined);
    }
    setShowApps(false);
    const launchId = crypto.randomUUID();
    activeLaunch.current = launchId;
    setAppSession({
      owner, id: launchId,
      brief: {...draft, files, result: (summary,output) => {
        if (!viewMounted.current || owner !== getActiveStorageUserId() || activeLaunch.current !== launchId) return;
        setMessages(prev => prev.map(m => m.id === id ? {
          ...m, [originalFile]: output, [exportScope]: {owner, personaId: effectiveSelectedPersonaId},
          appResult: app.title + '\n' + summary,
        } : m));
      }},
    });
  }

  function prepareApp(draft:AppDraft, text:string, inputs:Attachment[]=[],chain?:AppDraft[],auto=false) {
    const last = messages[messages.length - 1];
    const scope = last?.[exportScope];
    const lastFlow = last && flowFor(last.id);
    const output = lastFlow?.status==='done' ? lastFlow.completed.at(-1)?.files[0] : last?.[originalFile];
    if (!inputs.length && output && (lastFlow?.status==='done' || (scope && scope.personaId === effectiveSelectedPersonaId &&
        scope.owner === getActiveStorageUserId())) && refersToExport(text)) {
      inputs = [localAttachment(output)];
    }
    const turnId=crypto.randomUUID();
    const user:Message={id:turnId,role:'user',content:text,attachments:inputs};
    const reply:Message={id:crypto.randomUUID(),role:'model',content:chain?'Here’s the workflow.':'Review the details in '+findStudioApp(draft.appId)!.title+'.',studioApps:chain||[draft],appTurnId:turnId};
    setMessages(prev=>[...prev.slice(-98),user,reply]);
    setComposerExpanded(false);
    const files=inputs.flatMap(a=>a[originalFile]?[a[originalFile]!]:[]);
    if(auto&&chain&&files.length&&flowOwner&&!requiresApproval(chain)&&!workflowProblem(chain,files,!!flowPersona)){
      beginFlow({scope:flowScope(reply.id),steps:chain,models:[],files,persona:flowPersona,permission:false,confirmed:false});
    }
    return reply;
  }

  // Providers can revise a transcript using the same turn ID. Only final user
  // text can propose an app, and a revised turn replaces the original card.
  function receiveCallMessage(message:Pick<Message,'role'|'id'|'content'>) {
    const route=message.role==='user' && !callClone.busy();
    const draft=route ? appShortcut(message.content) : undefined;
    const chain=route ? workflowRequest(message.content) : undefined;
    const updated={...message,appTurnId:message.id,studioApps:chain || (draft?[draft]:undefined)};
    setMessages(previous=>previous.some(m=>m.id===message.id)
      ?previous.map(m=>m.id===message.id?{...m,...updated}:m)
      :[...previous.slice(-99),updated]);
  }
  function appCards(message:Message) {
    const source=messages.find(m=>m.id===message.appTurnId);
    const files=source?.attachments?.flatMap(a=>a[originalFile]?[a[originalFile]!]:[])||[];
    const run=flowFor(message.id);
    const plan=run?.steps||(!message.appResult&&executableApps(message.studioApps,source?.content||''));
    const cards=<AppCards drafts={message.studioApps} open={draft=>openApp(draft,message)}/>;
    if(!plan)return cards;
    return <>
      <WorkflowCard key={message.id+flowOwner+flowScope(message.id).persona} steps={plan} files={files} persona={flowPersona} scope={flowScope(message.id)} run={run}
        background={(steps,approval,file)=>void runPipeline(message.id,{...message,execSteps:steps},approval,steps,file)}/>
      {run?.completed.at(-1)?.files.map((file,i)=><button key={i} className="mt-2 mr-2 rounded-lg bg-amber-200/10 px-3 py-2 text-xs font-semibold text-amber-200" onClick={()=>{setNextInput(file);setShowApps(true);}}>Use {file.name} in another app</button>)}
      {!run&&plan.length===1?cards:<details className="mt-2"><summary className="cursor-pointer text-xs text-zinc-300">Edit manually</summary>{cards}</details>}
    </>;
  }

  const latestVoiceImage = messages.slice().reverse().find(message => message.spokenImage);

  const clearAllConversationHistory = async () => {
    setHistorySaving(true);
    setHistorySaveFailed(false);
    try {
      const remoteEntries = await api.workspaceState.list();
      const historyKeys = new Set([
        ...projects.map(project => projectKeys(project.id).history),
        ...remoteEntries
          .map(entry => entry.key)
          .filter(key => key.startsWith('chat_history_super_agent')),
      ]);

      historyKeys.forEach(key => accountLocalStorage.removeItem(key));
      await Promise.all([...historyKeys].map(key => api.workspaceState.delete(key)));
      setMessages([]);
      toast.success('All Super Agent conversation history was erased.');
    } catch (error) {
      setHistorySaveFailed(true);
      toast.error(error instanceof Error ? error.message : 'Conversation history could not be erased.');
    } finally {
      setHistorySaving(false);
    }
  };
  
  useEffect(() => {
    let current = true;
    setHistorySaving(true);
    setHistorySaveFailed(false);
    const accountId = getActiveStorageUserId();
    void saveAgentHistory(JSON.stringify(messages), async value =>
      resolveWorkspaceValueFromStorage(await prepareWorkspaceValueForStorage(value)),
      value => accountLocalStorage.setItem(keys.history, value),
      () => current && accountId === getActiveStorageUserId(),
    ).catch(() => { if (current) { setHistorySaveFailed(true); toast.error('Conversation could not be saved. Keep this page open while working.'); } }).finally(() => { if (current) setHistorySaving(false); });
    return () => { current = false; };
  }, [messages]);

  const [isSending, setIsSending] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [canvasTab, setCanvasTab] = useState<'studio' | 'chat' | 'marketing' | 'media' | 'downloader'>('studio');
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>([]);

  // Autopilot, Sub-Agent Delegation & Approval Queue States
  const runningPlans = useRef(new Set<string>());
  const stoppedPlans = useRef(new Set<string>());
  const [workspaceBrief, setWorkspaceBrief] = useState(() => readProjectBrief(accountLocalStorage.getItem(keys.brief)).text);
  const [autoApprove, setAutoApprove] = useState(false);
  const {adult:allowNsfw}=useMode();
  const [planningModel,setPlanningModel]=useState(()=>accountLocalStorage.getItem("agent_planning_model")||"");
  const controlsRef = useRef<HTMLDetailsElement>(null);
  const controlsTriggerRef = useRef<HTMLElement>(null);
  function closeControls() {
    if (controlsRef.current) controlsRef.current.open = false;
    controlsTriggerRef.current?.focus();
  }
  const [planningCatalog, setPlanningCatalog] = useState<PlanningModel[] | null>(null);
  const [planningCatalogError, setPlanningCatalogError] = useState(false);
  useEffect(() => {
    let active = true;
    api.modelCatalog.planning().then(
      models => { if (active) setPlanningCatalog(models); },
      () => { if (active) setPlanningCatalogError(true); },
    );
    return () => { active = false; };
  }, []);
  const legacyPlanningNames: Record<string, string> = {
    'frontier-grok': 'Grok 4.6',
    'frontier-gemini-pro': 'Gemini 3.1 Pro Preview',
    'frontier-gemini-flash': 'Gemini 3.8 Flash',
  };
  const legacyCatalogIds: Record<string, string> = {
    'frontier-grok': 'catalog:grok-4.6',
    'frontier-gemini-pro': 'catalog:gemini-3.1-pro-preview',
    'frontier-gemini-flash': 'catalog:gemini-3.8-flash',
  };
  const displayedPlanningModel = planningCatalog?.some(model => model.id === legacyCatalogIds[planningModel])
    ? legacyCatalogIds[planningModel] : planningModel;
  const planningChoices = [
    { id: '', name: 'Adaptive' },
    ...(planningCatalog ?? []).map(model => ({
      id: model.id, name: model.name, detail: '',
      provider: '',
    })),
  ];
  if (displayedPlanningModel && !planningChoices.some(model => model.id === displayedPlanningModel)) {
    planningChoices.push({
      id: planningModel,
      name: legacyPlanningNames[planningModel] || planningModel.replace(/^catalog:/, ''),
      detail: planningModel.startsWith('catalog:') ? 'Saved selection' : 'Saved model',
      provider: '',
    });
  }

  const [interactionMode, setInteractionMode] = useState<'plan' | 'build'>(() =>
    accountLocalStorage.getItem('super_agent_interaction_mode') === 'plan' ? 'plan' : 'build'
  );
  const [voiceLlmModel, setVoiceLlmModel] = useState<string>(() => {
    const brainVersion = readVoiceSetting('super_agent_brain_version');
    const saved = readVoiceSetting('agent_voice_llm');
    if (brainVersion !== '3') {
      saveVoiceSetting('super_agent_brain_version', '3');
      saveVoiceSetting('agent_voice_llm', 'adaptive');
      return 'adaptive';
    }
    if (!saved || saved.includes('ollama') || saved.startsWith('venice-')) return 'adaptive';
    return saved;
  });
  const [deepResearchActive, setDeepResearchActive] = useState(false);
  const [socialResearchActive, setSocialResearchActive] = useState(false);
  const [webpageResearchActive, setWebpageResearchActive] = useState(false);
  const [webpageUrlInput, setWebpageUrlInput] = useState('');
  const [showWebpageUrlModal, setShowWebpageUrlModal] = useState(false);
  const [isPlusMenuOpen, setIsPlusMenuOpen] = useState(false);
  const [composerMenuSpace, setComposerMenuSpace] = useState(320);
  const composerToolsRef = useRef<HTMLDivElement>(null);
  const composerToolsButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isPlusMenuOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (!composerToolsRef.current?.contains(event.target as Node)) setIsPlusMenuOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsPlusMenuOpen(false);
        composerToolsButtonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [isPlusMenuOpen]);
  const [pendingApprovals, setPendingApprovals] = useState<{
    id: string;
    type: 'image' | 'video' | 'voice' | 'plan' | 'revenue';
    title: string;
    url?: string;
    payload: any;
    personaId: string;
    timestamp: number;
  }[]>([]);
  const [subAgentLogs, setSubAgentLogs] = useState<{
    id: string;
    agent: 'visual' | 'copywriter' | 'business';
    message: string;
    timestamp: string;
  }[]>([]);

  const emitSubAgentLog = (agent: 'visual' | 'copywriter' | 'business', message: string) => {
    const entry = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      agent,
      message,
      timestamp: new Date().toLocaleTimeString()
    };
    setSubAgentLogs(prev => [entry, ...prev].slice(0, 25));
  };

  const handleApproveItem = async (itemId: string) => {
    const item = pendingApprovals.find(i => i.id === itemId);
    if (!item) return;

    try {
      if (item.type === 'image' || item.type === 'video') {
        await api.images.create(item.personaId, item.payload);
        toast.success(`Approved & published ${item.type} asset to Gallery Vault!`);
      } else if (item.type === 'plan') {
        await api.plannedPosts.save(item.personaId, item.payload.platform, item.payload.plan);
        toast.success('Approved & scheduled 7-day Content Plan!');
      } else if (item.type === 'revenue') {
        await api.revenue.create(item.payload);
        toast.success(`Approved & logged $${item.payload.amount} revenue!`);
      }
      setPendingApprovals(prev => prev.filter(i => i.id !== itemId));
    } catch (err: any) {
      toast.error('Failed to commit approved item: ' + (err.message || 'Unknown error'));
    }
  };

  const handleRejectItem = (itemId: string) => {
    setPendingApprovals(prev => prev.filter(i => i.id !== itemId));
    toast('Item rejected and discarded', { icon: '🗑️' });
  };
  
  // Clone & Talking Avatar Studio states
  const [studioScript, setStudioScript] = useState('');
  const [studioClone, setStudioClone] = useState<SpokenClone>();
  const [sessionVoice, setSessionVoice] = useState<SpokenClone>();
  const [isCloningVoice, setIsCloningVoice] = useState(false);
  const [studioAvatarImage, setStudioAvatarImage] = useState<Attachment | null>(null);
  const [isStudioLoading, setIsStudioLoading] = useState<boolean>(false);
  const [studioResultAudioUrl, setStudioResultAudioUrl] = useState<string | null>(null);
  const [studioResultVideoUrl, setStudioResultVideoUrl] = useState<string | null>(null);

  // Voice engine states
  const [studioGrokVoice, setStudioGrokVoice] = useState('');
  const [voiceEngine, setVoiceEngine] = useState('wavespeed:omnivoice');
  const grokStudio = voiceEngine === 'grok-tts';
  const selectedStudioClone = studioClone?.engine === voiceEngine ? studioClone : undefined;
  const canRenderVoice = !isStudioLoading && !isCloningVoice && !!studioScript.trim() && (grokStudio ? !!studioGrokVoice : !!selectedStudioClone);
  const grokAgent = () => accountLocalStorage.getItem('superagent_cloned_voice_engine') === 'grok-tts';
  const grokSpeech = async (voiceId:string, text:string) => {
    if (!voiceId) throw new Error('Select a Grok voice first.');
    const result = await api.voice.generateSpeech({engine:'grok-tts',voiceId,text});
    if (!result.audioUrl) throw new Error('Grok did not return speech.');
    return result.audioUrl;
  };
  const [clonedVoiceId, setClonedVoiceId] = useState<string | null>(() => {
    return accountLocalStorage.getItem('superagent_cloned_voice_id') || accountLocalStorage.getItem('agent_default_voice_id') || null;
  });

  // Social Downloader States
  const [downloaderUrl, setDownloaderUrl] = useState('');

  // Enlarged Fullscreen Lightbox State
  const [expandedImageUrl, setExpandedImageUrl] = useState<string | null>(null);
  const [agentZoomMode, setAgentZoomMode] = useState<'fit' | 'fill' | 'zoom'>('fit');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedImageUrl(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const agentTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const handleInputTextChange = (val: string) => {
    stopAllAgentAudio();
    setInputText(val);
    if (agentTextareaRef.current) {
      agentTextareaRef.current.style.height = 'auto';
      agentTextareaRef.current.style.height = `${Math.min(agentTextareaRef.current.scrollHeight, 180)}px`;
    }
  };
  const [downloaderLoading, setDownloaderLoading] = useState(false);
  const [downloaderResult, setDownloaderResult] = useState<{
    videoUrl: string;
    title: string;
    cover: string;
    platform: 'instagram' | 'tiktok';
  } | null>(null);

  // Chat Sandbox States
  const [personaChatMessages, setPersonaChatMessages] = useState<{ role: 'user' | 'model'; content: string; voiceUrl?: string; isReading?: boolean }[]>([
    { role: 'model', content: "Hey! Ready to talk about our content goals?" }
  ]);
  const [personaChatInput, setPersonaChatInput] = useState('');
  const [isPersonaTyping, setIsPersonaTyping] = useState(false);

  // In-chat swap context
  const [activeSwapTarget, setActiveSwapTarget] = useState<{ msgId: string; stepIdx: number } | null>(null);

  // Panel Collapsed state (Default to collapsed for clean workspace)
  const [isPanelCollapsed, setIsPanelCollapsed] = useState(true);

  // Guided Tour Onboarding states
  const [tourStep, setTourStep] = useState<number | null>(null);

  // Segment Settings interface
  interface SegmentSetting {
    start: number;
    end: number;
    speed: number;
    transition: 'none' | 'fade' | 'slide' | 'zoom';
  }

  // Storyboard Segment Settings State
  const [segmentSettings, setSegmentSettings] = useState<Record<number, SegmentSetting>>({});

  // Copywriter Sandbox States
  const [copywriterTopic, setCopywriterTopic] = useState('');
  const [copywriterPlatform, setCopywriterPlatform] = useState<'onlyfans' | 'instagram' | 'tiktok'>('instagram');
  const [isGeneratingCopy, setIsGeneratingCopy] = useState(false);
  const [copyLogs, setCopyLogs] = useState<{ agent: string; msg: string }[]>([]);
  const [copyOptions, setCopyOptions] = useState<{ type: string; text: string; tags: string }[] | null>(null);

  const getAttachmentIcon = (mimeType: string) => {
    if (mimeType.startsWith('image/')) return <ImageIcon className="w-5 h-5 text-amber-400" />;
    if (mimeType.startsWith('audio/')) return <Volume2 className="w-5 h-5 text-amber-400" />;
    if (mimeType.startsWith('video/')) return <VideoIcon className="w-5 h-5 text-amber-400" />;
    return <FileText className="w-5 h-5 text-amber-400" />;
  };

  // Helper to retrieve the active model plan details for the Canvas preview
  const getActiveDraftState = () => {
    const activeMsg = [...messages].reverse().find(m => m.suggestedSteps);
    if (!activeMsg || !activeMsg.execSteps) return null;

    const createStep = activeMsg.execSteps.find(s => s.type === 'create_persona');
    const planStep = activeMsg.execSteps.find(s => s.type === 'generate_content_plan');
    const imgStep = activeMsg.execSteps.find(s => s.type === 'generate_image');
    const videoStep = activeMsg.execSteps.find(s => s.type === 'generate_video');
    const voiceStep = activeMsg.execSteps.find(s => s.type === 'generate_voice');
    const revStep = activeMsg.execSteps.find(s => s.type === 'log_revenue');

    return {
      createStep,
      planStep,
      imgStep,
      videoStep,
      voiceStep,
      revStep,
      messageId: activeMsg.id
    };
  };

  const activeDraft = getActiveDraftState();

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const swapFileInputRef = useRef<HTMLInputElement>(null);
  const studioAvatarRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  // Load custom presets from localStorage on mount
  useEffect(() => {
    try {
      const stored = accountLocalStorage.getItem('agent_presets');
      if (stored) {
        setCustomPresets(JSON.parse(stored));
      }
    } catch (e) {
      console.error('Failed to load presets:', e);
    }
  }, []);

  // Guided Tour Tab auto-switching handler
  useEffect(() => {
    if (tourStep === 2) setCanvasTab('studio');
    else if (tourStep === 3) setCanvasTab('marketing');
    else if (tourStep === 4) setCanvasTab('marketing');
  }, [tourStep]);

  const onboardingSteps = [
    {
      title: "👋 Welcome to AI Influencer Studio!",
      desc: "This studio empowers you to manage virtual personas, clone voices, synthesize videos, download public Reels/TikToks, and analyze real public channel performance."
    },
    {
      title: "🤖 The Step Pipeline (Left Panel)",
      desc: "Here, you propose and execute content pipeline steps. You can generate ideas, synthesize model profiles, render voiceover tracks, and compile stitched video stories."
    },
    {
      title: "🎙️ Voice & Avatar Cloning Studio",
      desc: "Choose a cloning model, record or upload a sample, then render speech or a talking avatar.",
    },
    {
      title: "📲 Reels & TikTok Downloader",
      desc: "Paste any public Instagram Reels or TikTok video link. The studio extracts the available video file for direct download or saves it as a Planner draft."
    },
    {
      title: "📊 Live Social Intelligence & Planning",
      desc: "Analyze public Instagram and TikTok channels, identify content outliers, and prepare honest drafts or manual schedules. Direct publishing requires an official connected platform account."
    }
  ];

  // Initialize Speech Recognition
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = recognitionLanguage(personas.find(p => p.id === effectiveSelectedPersonaId) || {}).browser;
      
      rec.onstart = () => {
        setIsListening(true);
        toast.success('Microphone active... Speak now!');
      };
      
      rec.onresult = (e: any) => {
        const text = e.results[0][0].transcript;
        setInputText(prev => (prev ? prev + ' ' + text : text));
      };
      
      rec.onerror = () => {
        toast.error('Speech recognition failed or permission denied.');
        setIsListening(false);
      };
      
      rec.onend = () => {
        setIsListening(false);
      };
      
      recognitionRef.current = rec;
    }
  }, []);

  // Global Default Cloned Voice State
  const [clonedVoiceRef, setClonedVoiceRef] = useState<string | null>(() => accountLocalStorage.getItem('superagent_cloned_voice') || null);
  const [planCloneName,setPlanCloneName] = useState('');
  const pendingPlanClone = useRef<((voiceId?:string)=>void) | null>(null);
  useEffect(()=>()=>{pendingPlanClone.current?.();},[projectId]);
  function requestPlanVoice(name:string) {
    if (pendingPlanClone.current) throw new Error('Finish the current Grok voice selection first.');
    return new Promise<string>((resolve,reject)=>{
      pendingPlanClone.current = id=>{
        pendingPlanClone.current = null;
        setPlanCloneName('');
        if (id) resolve(id);
        else reject(new Error('Grok voice selection canceled.'));
      };
      setPlanCloneName(name || 'Agent voice');
    });
  }
  const [isVoiceCloneModalOpen, setIsVoiceCloneModalOpen] = useState(false);
  const clearClonedVoice = async () => {
    if (sessionVoice) {
      sampleAudioRef.current?.pause();
      setIsPlayingVoiceSample(false);
      setSessionVoice(undefined);
      return;
    }
    setClonedVoiceRef(null);
    setClonedVoiceId(null);
    accountLocalStorage.removeItem('superagent_cloned_voice');
    if (grokAgent() && accountLocalStorage.getItem(grokVoiceStorageKey()) === clonedVoiceId) accountLocalStorage.removeItem(grokVoiceStorageKey());
    accountLocalStorage.removeItem('superagent_cloned_voice_engine');
    accountLocalStorage.removeItem('superagent_cloned_voice_id');
    accountLocalStorage.removeItem('superagent_cloned_voice_audio');
    try {
      await authFetch('/api/agent/set-default-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voiceReference: null })
      });
      toast('Cloned voice cleared. Returned to default studio voice.');
    } catch {}
  };

  const [isPlayingVoiceSample, setIsPlayingVoiceSample] = useState(false);
  const sampleAudioRef = useRef<HTMLAudioElement | null>(null);

  const handlePlayVoiceSample = async () => {
    if (isPlayingVoiceSample && sampleAudioRef.current) {
      sampleAudioRef.current.pause();
      sampleAudioRef.current = null;
      setIsPlayingVoiceSample(false);
      return;
    }

    setIsPlayingVoiceSample(true);
    const toastId = toast.loading("Synthesizing active voice sample...");
    try {
      const savedAudio = accountLocalStorage.getItem('superagent_cloned_voice_audio') || accountLocalStorage.getItem('voice_sample_1');
      let targetAudioUrl = sessionVoice
        ? (await api.voice.generateSpeech({...cloneSpeech(sessionVoice), text: 'Hi, this is your selected voice.', isPreview: true})).audioUrl
        : grokAgent() ? await grokSpeech(clonedVoiceId || '', 'Hi, this is your selected Grok voice.') : savedAudio;

      if (!targetAudioUrl) {
        const res = await authFetch('/api/agent/test-voice-clone', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            textToSpeak: "Hey there! This is your AI agent's active voice. Everything is configured and ready to go!",
            model: 'elevenlabs-v3'
          })
        });
        const data = await res.json();
        if (data.audioUrl) {
          targetAudioUrl = data.audioUrl;
        }
      }

      if (targetAudioUrl) {
        toast.dismiss(toastId);
        const audio = new Audio(targetAudioUrl);
        sampleAudioRef.current = audio;
        audio.onended = () => setIsPlayingVoiceSample(false);
        audio.onerror = () => setIsPlayingVoiceSample(false);
        await audio.play();
      } else {
        toast.error("No voice audio clip available.", { id: toastId });
        setIsPlayingVoiceSample(false);
      }
    } catch (err) {
      console.error('[Play Voice Sample Exception]:', err);
      toast.error("Failed to play voice sample.", { id: toastId });
      setIsPlayingVoiceSample(false);
    }
  };

  // Hands-Free Live Voice Call State with Barge-In Interruption & Acoustic Feedback Safeguard
  const [isLiveVoiceCallActive, setIsLiveVoiceCallActive] = useState(false);
  const [directCallRequest, setDirectCallRequest] = useState(0);
  const isLiveVoiceCallActiveRef = useRef(false);
  const isAgentSpeakingRef = useRef(false);
  const lastDispatchedTextRef = useRef('');
  const liveVoiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const liveVoiceRecRef = useRef<any>(null);
  const [callMicOff,setCallMicOff] = useState(false);
  const micOffRef = useRef(false);
  const energyMic = useRef<MediaStream | undefined>(undefined);
  const resumeHandsFree = useRef(false);
  const [callDuration, setCallDuration] = useState(0);
  const [callInput, setCallInput] = useState('');
  const [microphoneStatus, setMicrophoneStatus] = useState('Connecting microphone…');
  const microphoneNeedsRetry = useRef(false);
  const speechWatch = useRef(new BrowserSpeechWatch());
  const [inputActivity, setInputActivity] = useState<'quiet' | 'hearing' | 'stalled'>('quiet');
  const [captureReady, setCaptureReady] = useState(false);
  const [micAttempt, setMicAttempt] = useState(0);
  const captureAttempt = useRef(0);
  const [studioVoiceState, setStudioVoiceState] = useState<'idle' | 'starting' | 'listening' | 'transcribing'>('idle');
  const [studioVoiceNotice, setStudioVoiceNotice] = useState('');
  const studioCapture = useRef<(() => Promise<VoiceAudioBuffer>) | null>(null);
  const studioRecording = useRef<{ buffer: VoiceAudioBuffer; turns: StudioVoiceTurns } | null>(null);
  const submitStudioAudio = useRef<(audio: Uint8Array) => void>(() => {});
  const studioVoiceRequest = useRef<AbortController | null>(null);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [isAgentSpeakingState, setIsAgentSpeakingState] = useState(false);
  
  // Parallel sentence-by-sentence queue states
  const sentenceIndexRef = useRef<number>(0);
  const playbackIndexRef = useRef<number>(0);
  const audioSegmentsRef = useRef<Record<number, any>>({});
  const audioPlayingRef = useRef<boolean>(false);
  const streamActiveRef = useRef<boolean>(false);
  const voiceTurnScopeRef = useRef(new VoiceTurnScope());

  useEffect(() => {
    isLiveVoiceCallActiveRef.current = isLiveVoiceCallActive;
    if (!isLiveVoiceCallActive) {
      setCallDuration(0);
      setIsUserSpeaking(false);
      setIsAgentSpeakingState(false);
    }
  }, [isLiveVoiceCallActive]);

  // Call duration timer
  useEffect(() => {
    if (!isLiveVoiceCallActive) return;
    const interval = setInterval(() => setCallDuration(d => d + 1), 1000);
    return () => clearInterval(interval);
  }, [isLiveVoiceCallActive]);

  // Sync isAgentSpeakingRef to state for UI rendering
  useEffect(() => {
    if (!isLiveVoiceCallActive) return;
    const interval = setInterval(() => {
      setIsAgentSpeakingState(isAgentSpeakingRef.current);
    }, 100);
    return () => clearInterval(interval);
  }, [isLiveVoiceCallActive]);

  const recentAgentSpeechRef = useRef({ text: '', until: 0 });
  const agentSegmentTextRef = useRef<Record<number, string>>({});
  const voiceEnergyUntilRef = useRef(0);
  const pendingSpeechRef = useRef('');
  const lastVoiceDispatchAtRef = useRef(0);
  const voiceSenderRef = useRef<(text: string, spoken?: boolean) => void>(() => {});
  const activeVoiceMessageRef = useRef<string | null>(null);
  const [voiceImageDraft, setVoiceImageDraft] = useState<SpokenImageDraft | null>(null);
  const voiceImageVerification = useRef<AbortController | null>(null);

  // Acoustic energy corroborates non-echo transcripts; it never interrupts alone.
  useEffect(() => {
    if (!isLiveVoiceCallActive) return;
    let disposed = false;
    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    let frame = 0;
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: {
          echoCancellation: true, noiseSuppression: true, autoGainControl: true,
        } });
        if (disposed) { stream.getTracks().forEach(track => track.stop()); return; }
        energyMic.current=stream;
        if (micOffRef.current) stream.getAudioTracks().forEach(t=>t.enabled=false);
        context = new AudioContext();
        await context.resume();
        if (disposed) return;
        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        const source = context.createMediaStreamSource(stream);
        source.connect(analyser);
        let capture: Promise<VoiceAudioBuffer> | undefined;
        studioCapture.current = () => {
          capture ??= (async () => {
            const ctx = context!;
            await ctx.audioWorklet.addModule('/voice-capture.worklet.js');
            if (disposed) throw new Error('Call has ended.');
            const buffer = new VoiceAudioBuffer(ctx.sampleRate, 16000);
            const worklet = new AudioWorkletNode(ctx, 'voice-capture');
            const silent = ctx.createGain();
            silent.gain.value = 0;
            worklet.port.onmessage = ({ data }) => {
              const recording = studioRecording.current;
              if (disposed || recording?.buffer !== buffer) return;
              if (studioVoiceRequest.current || voiceCallBusyRef.current || audioPlayingRef.current || Date.now() < recentAgentSpeechRef.current.until) {
                recording.turns.reset();
                buffer.clear();
                return;
              }
              const end = Date.now();
              buffer.push(data, end);
              const turn = recording.turns.frame(data, ctx.sampleRate, end);
              if (!turn) return;
              const audio = buffer.wavSince(turn.start, turn.end);
              buffer.clear();
              if (audio) submitStudioAudio.current(audio);
            };
            source.connect(worklet).connect(silent).connect(ctx.destination);
            return buffer;
          })().catch(error => { capture = undefined; throw error; });
          return capture;
        };
        setCaptureReady(true);
        const samples = new Float32Array(analyser.fftSize);
        let previousActivity = 'quiet';
        const data = new Uint8Array(analyser.frequencyBinCount);
        let aboveSince = 0;
        const tick = () => {
          if (disposed) return;
          analyser.getByteFrequencyData(data);
          const first = Math.floor(180 * analyser.fftSize / context!.sampleRate);
          const last = Math.min(data.length - 1, Math.ceil(3200 * analyser.fftSize / context!.sampleRate));
          let sum = 0;
          for (let i = first; i <= last; i++) sum += data[i];
          const energy = sum / ((last - first + 1) * 255);
          const now = performance.now();
          const watch = speechWatch.current;
          const monitoring = !micOffRef.current && !studioRecording.current && !microphoneNeedsRetry.current
            && !voiceCallBusyRef.current && Date.now() >= recentAgentSpeechRef.current.until;
          if (!monitoring) watch.reset();
          analyser.getFloatTimeDomainData(samples);
          let power = 0;
          for (const sample of samples) power += sample * sample;
          const activity = watch.sample(now, monitoring && Math.sqrt(power / samples.length) >= 0.01);
          if (activity !== previousActivity) {
            previousActivity = activity;
            setInputActivity(activity);
          }
          if (energy > 0.12) {
            aboveSince ||= now;
            if (now - aboveSince >= 120) voiceEnergyUntilRef.current = Date.now() + 750;
          } else aboveSince = 0;
          frame = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        stream?.getTracks().forEach(track => track.stop());
        if (context && context.state !== 'closed') void context.close().catch(() => {});
        if (!disposed) setCaptureReady(false);
        // Explicit spoken interruptions and the visible stop control remain usable.
      }
    })();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach(track => track.stop());
      if (context && context.state !== 'closed') void context.close().catch(() => {});
      energyMic.current=undefined;
      voiceEnergyUntilRef.current = 0;
      captureAttempt.current++;
      speechWatch.current.reset();
      setInputActivity('quiet');
      setCaptureReady(false);
      studioCapture.current = null;
      studioRecording.current?.buffer.clear();
      studioRecording.current = null;
      studioVoiceRequest.current?.abort();
      studioVoiceRequest.current = null;
      setVoiceImageDraft(null);
      voiceImageVerification.current?.abort();
    };
  }, [isLiveVoiceCallActive, effectiveSelectedPersonaId, micAttempt]);

  const lastRestartTimeRef = useRef<number>(0);
  const restartCountRef = useRef<number>(0);

  const stopAllAgentAudio = () => {
    interruptVideoReply(liveVoiceAudioRef);
    if (activeVoiceMessageRef.current && voiceCallBusyRef.current) {
      const id = activeVoiceMessageRef.current;
      setMessages(prev => prev.map(message => message.id === id
        ? { ...message, content: `${message.content}\n[Voice reply interrupted; some text may not have played.]` }
        : message));
    }
    activeVoiceMessageRef.current = null;
    if (audioPlayingRef.current) recentAgentSpeechRef.current.until = Date.now() + 1500;
    voiceTurnScopeRef.current.cancel();
    voiceCallBusyRef.current = false;
    console.log('[Voice] 🛑 Stopping all audio playback and flushing queues');
    if (liveVoiceAudioRef.current) {
      try {
        liveVoiceAudioRef.current.pause();
        liveVoiceAudioRef.current.currentTime = 0;
      } catch {}
      liveVoiceAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    
    // Flush streaming voice queues and reset flags
    sentenceIndexRef.current = 0;
    playbackIndexRef.current = 0;
    audioSegmentsRef.current = {};
    audioPlayingRef.current = false;
    streamActiveRef.current = false;
    isAgentSpeakingRef.current = false;
  };

  const speechDebounceTimerRef = useRef<any>(null);
  const voiceCallBusyRef = useRef(false);

  async function handleSpokenAgentImage(spokenText: string, command: ReturnType<typeof spokenImageCommand>, confirmationId?: string, approvedPrices?: SpokenImagePrice[]) {
    const owner = getActiveStorageUserId();
    if (!owner) return;
    const write = (record: Message) => {
      if (owner !== getActiveStorageUserId()) return;
      const add = (previous: Message[]) => previous.some(message => message.id === record.id)
        ? previous.map(message => message.id === record.id ? record : message) : [...previous.slice(-99), record];
      if (viewMounted.current) setMessages(add);
      else accountLocalStorage.setItem(keys.history, JSON.stringify(add(restoreConversation(accountLocalStorage.getItem(keys.history)))));
    };
    const id = crypto.randomUUID();
    setMessages(previous => [...previous.slice(-99), { id: `${id}:user`, role: 'user', content: spokenText }]);
    setInputText('');
    const notice = (content: string) => write({ id, role: 'model', content, spokenImage: {} });
    if (command.kind !== 'image') { notice(spokenImageClarification(command)); return; }
    if (!confirmationId || !approvedPrices) return;

    const controller = new AbortController();
    voiceImageVerification.current?.abort();
    voiceImageVerification.current = controller;
    write({ id, role: 'model', content: 'Queueing your image…', spokenImage: { pending: true } });
    try {
      const { job, modelName } = await startSpokenPersonaImage({
        surface: 'super-agent', conversationId: projectId, personaId: effectiveSelectedPersonaId === 'empty' ? undefined : effectiveSelectedPersonaId,
        finalizedTurn: spokenText, prompt: command.prompt, requestedModel: command.requestedModel, confirmationId, approvedPrices,
      }, controller.signal);
      if (voiceImageVerification.current === controller) voiceImageVerification.current = null;
      const status = (content: string, pending: boolean, model = modelName, url?: string) => write({
        id, role: 'model', content, spokenImage: { jobId: job.id, pending, model, url },
        ...(url ? { execSteps: [{ type: 'generate_image', params: { prompt: command.prompt, model }, status: 'success' as const, jobId: job.id, resultUrl: url }] } : {}),
      });
      status(spokenImageQueued(job, modelName), true);
      let fallback = job.usedFallback;
      const done = await waitForMediaJob(job.id, job, next => {
        if (next.usedFallback && !fallback && (next.status === 'queued' || next.status === 'running')) {
          fallback = true;
          status(SPOKEN_IMAGE_FALLBACK_STATUS, true);
        }
      });
      if (!done.result?.url) throw new Error('The image job did not return a result.');
      const actual = done.result.model || modelName;
      const subject=personas.find(p=>p.id===effectiveSelectedPersonaId&&p.id!=='empty');
      const photo=subject?await checkedImage(done.result.url,personaPlan({persona:subject,prompt:command.prompt},done.result)):done.result.url;
      status(spokenImageFinished(done, actual), false, actual, photo);
    } catch (error) {
      notice(error instanceof Error && error.name === 'AbortError'
        ? 'Image verification stopped. Check Jobs if the request had already been accepted.'
        : error instanceof Error ? error.message : 'Could not finish that image. Check Jobs.');
    } finally {
      if (voiceImageVerification.current === controller) voiceImageVerification.current = null;
    }
  }

  // ─── REBUILT: Standalone voice message sender (separate from sendMessage) ─────
  const sendVoiceMessage = async (spokenText: string) => {
    if (!spokenText.trim() || !isLiveVoiceCallActiveRef.current) return;
    if (voiceCallBusyRef.current) {
      console.log('[Voice] ⏳ Already processing, queuing will retry after current finishes');
      return;
    }

    const turn = voiceTurnScopeRef.current.start();
    callVideo.reactions.listen(spokenText);
    const isCurrentTurn = () => turn.isCurrent() && isLiveVoiceCallActiveRef.current;
    voiceCallBusyRef.current = true;
    isAgentSpeakingRef.current = true;
    console.log('[Voice] 📤 Sending:', spokenText);

    // Watchdog timer: automatically recover state if pipeline stalls >12 seconds
    const watchdogTimer = setTimeout(() => {
      if (isCurrentTurn() && voiceCallBusyRef.current) {
        console.warn('[Voice Watchdog] ⏰ Processing timed out after 12s, auto-recovering...');
        stopAllAgentAudio();
        if (isLiveVoiceCallActiveRef.current) restartSpeechRecognition();
      }
    }, 12000);
    turn.signal.addEventListener('abort', () => clearTimeout(watchdogTimer), { once: true });

    setIsUserSpeaking(false);

    // Add user message to chat
    const userMsg: Message = {
      id: Math.random().toString(),
      role: 'user',
      content: spokenText
    };
    setMessages(prev => [...prev.slice(-99), userMsg]);
    setInputText('');

    // Clear queues & flags
    sentenceIndexRef.current = 0;
    playbackIndexRef.current = 0;
    audioSegmentsRef.current = {};
    audioPlayingRef.current = false;
    streamActiveRef.current = true; // Stream is starting

    // Create a placeholder agent message object so we can update its content in real-time as text streams in
    const agentMsgId = Math.random().toString();
    const agentMsgObj: Message = {
      id: agentMsgId,
      role: 'model',
      content: '',
      status: 'normal'
    };
    activeVoiceMessageRef.current = agentMsgId;
    setMessages(prev => [...prev.slice(-99), agentMsgObj]);

    const restartMic = () => {
      if (!isCurrentTurn()) return;
      clearTimeout(watchdogTimer);
      console.log('[Voice] 🎤 Restarting mic...');
      voiceCallBusyRef.current = false;
      isAgentSpeakingRef.current = false;
      activeVoiceMessageRef.current = null;
      lastDispatchedTextRef.current = '';
      if (isLiveVoiceCallActiveRef.current && !liveVoiceRecRef.current) restartSpeechRecognition();
    };

    const checkPlaybackFinished = () => {
      if (!isCurrentTurn()) return;
      const nextIdx = playbackIndexRef.current;
      const totalSentences = sentenceIndexRef.current;

      if (nextIdx < totalSentences) {
        // There are more segments to play
        playPlaybackQueue();
      } else if (!streamActiveRef.current) {
        // Stream is fully complete and all sentences have been played/processed
        console.log('[Voice Queue] ✅ Stream completed & all parallel audio played!');
        restartMic();
      }
    };

    const playPlaybackQueue = async () => {
      const connecting = callVideo.waiting();
      if (connecting) await connecting;
      if (!isCurrentTurn() || audioPlayingRef.current) return;

      const nextIdx = playbackIndexRef.current;
      const segment = audioSegmentsRef.current[nextIdx];

      if (segment === undefined) {
        // Next segment in sequence is still loading, wait for it
        return;
      }

      // Mark that we are processing this index
      playbackIndexRef.current++;

      if (segment === 'failed') {
        // Skip failed segment and check next / completion
        playPlaybackQueue();
        checkPlaybackFinished();
        return;
      }

      callVideo.reactions.reply(agentSegmentTextRef.current[nextIdx] || '');
      audioPlayingRef.current = true;
      clearTimeout(watchdogTimer); // The setup watchdog must not cut off audible replies.
      liveVoiceAudioRef.current = segment; prepareReplyPlayer(liveVoiceAudioRef, segment);
      recentAgentSpeechRef.current = { text: agentSegmentTextRef.current[nextIdx] || '', until: Infinity };
      isAgentSpeakingRef.current = true;

      const safetyTimer = setTimeout(() => {
        if (!isCurrentTurn()) return;
        console.warn(`[Voice Playback] ⏰ Segment ${nextIdx} safety timeout`);
        try { segment.pause(); } catch {}
        recentAgentSpeechRef.current.until = Date.now() + 1500;
        audioPlayingRef.current = false;
        isAgentSpeakingRef.current = false;
        checkPlaybackFinished();
      }, 120000); // 2 minute safety timeout to prevent long sentence cutoffs

      turn.signal.addEventListener('abort', () => clearTimeout(safetyTimer), { once: true });
      segment.onended = () => {
        clearTimeout(safetyTimer);
        if (!isCurrentTurn()) return;
        recentAgentSpeechRef.current.until = Date.now() + 1500;
        audioPlayingRef.current = false;
        isAgentSpeakingRef.current = false;
        checkPlaybackFinished();
      };

      segment.onerror = () => {
        clearTimeout(safetyTimer);
        if (!isCurrentTurn()) return;
        console.warn(`[Voice Playback] ❌ Audio play error on segment ${nextIdx}`);
        recentAgentSpeechRef.current.until = Date.now() + 1500;
        audioPlayingRef.current = false;
        isAgentSpeakingRef.current = false;
        checkPlaybackFinished();
      };

      try {
        await segment.play();
      } catch (err) {
        if (!isCurrentTurn()) return;
        console.warn(`[Voice Playback] ❌ segment.play() error on segment ${nextIdx}:`, err);
        clearTimeout(safetyTimer);
        recentAgentSpeechRef.current.until = Date.now() + 1500;
        audioPlayingRef.current = false;
        isAgentSpeakingRef.current = false;
        checkPlaybackFinished();
      }
    };

    const turnPersona = (effectiveSelectedPersonaId && effectiveSelectedPersonaId !== 'empty')
        ? personas.find(p => p.id === effectiveSelectedPersonaId)
        : undefined;

    const savedAgentVoiceId = accountLocalStorage.getItem('superagent_cloned_voice_id') || undefined;
    let savedAgentSettings: any = {};
    try { savedAgentSettings = JSON.parse(accountLocalStorage.getItem('superagent_voice_settings') || '{}'); } catch {}
    const turnSpeechRequest = buildAgentSpeechRequest('', turnPersona, sessionVoice ? cloneFields(sessionVoice) : {
        voiceId: savedAgentVoiceId,
        voiceStability: savedAgentSettings.stability === undefined ? undefined : savedAgentSettings.stability * 100,
        voiceLikeness: savedAgentSettings.similarityBoost === undefined ? undefined : savedAgentSettings.similarityBoost * 100,
        voiceStyleExaggeration: savedAgentSettings.styleExaggeration === undefined ? undefined : savedAgentSettings.styleExaggeration * 100,
        voiceSpeakingSpeed: savedAgentSettings.speechSpeed,
        voiceSampleUrl: accountLocalStorage.getItem('superagent_cloned_voice_audio') || undefined,
        voiceEngine: savedAgentVoiceId ? (grokAgent() ? 'grok-tts' : 'elevenlabs') : 'omnivoice',
      });

    let voiceFailureReported = false;

    const fetchTtsSegment = async (sentence: string, index: number) => {
      if (!isCurrentTurn()) return;
      agentSegmentTextRef.current[index] = sentence;
      const emotion = callVideo.reactions.reply(sentence, index === 0);
      const speechRequest = { ...turnSpeechRequest, text: sentence, ...(emotion ? {
        emotion, videoBeat: callVideo.reactions.voiceBeat(emotion, index === 0),
      } : {}) };

      // All segment requests belong to this turn, including their body reads.
      const controller = new AbortController();
      const cancelRequest = () => controller.abort();
      turn.signal.addEventListener('abort', cancelRequest, { once: true });
      const ttsTimeout = setTimeout(cancelRequest, 30000);
      try {

        const ttsRes = await authFetch('/api/generate-speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ ...speechRequest, allowNsfw, stream: speechRequest.engine === 'elevenlabs' })
        });

        if (!isCurrentTurn()) return;
        if (!ttsRes.ok) throw new Error(`Speech unavailable (${ttsRes.status})`);
        if (speechRequest.engine === 'elevenlabs' && speechRequest.voiceId) {
          audioSegmentsRef.current[index] = await createStreamingSpeech(ttsRes, speechRequest.voiceId, turn.signal);
        } else {
          const ttsData = await ttsRes.json();
          if (!isCurrentTurn()) return;
          audioSegmentsRef.current[index] = new Audio(validateAgentSpeechResponse(speechRequest, ttsData));
        }
        playPlaybackQueue();
        return;
      } catch (err) {
        if (!isCurrentTurn()) return;
        console.warn(`[Voice TTS] Cloud TTS timed out/failed for segment ${index}`, err);
      } finally {
        clearTimeout(ttsTimeout);
        turn.signal.removeEventListener('abort', cancelRequest);
      }
      if (!isCurrentTurn()) return;

      if (!voiceFailureReported) {
        voiceFailureReported = true;
        toast.error('Voice unavailable. Your reply is still available as text; retry or choose a voice in Voice Studio.');
      }
      audioSegmentsRef.current[index] = 'failed';
      playPlaybackQueue();
    };

    try {
      // Build history
      const history = buildVoiceConversationHistory([...messages, userMsg], spokenText, { maxMessages: 10 }).map(m => ({
        role: m.role,
        content: m.content
      }));

      let authHeader: Record<string, string> = {};
      try {
        const { supabase } = await import('../lib/supabase');
        const sessionRes = await supabase.auth.getSession();
        const token = sessionRes?.data?.session?.access_token;
        if (token) authHeader = { 'Authorization': `Bearer ${token}` };
      } catch {}

      const activePersonaObj = (effectiveSelectedPersonaId && effectiveSelectedPersonaId !== 'empty')
        ? personas.find(p => p.id === effectiveSelectedPersonaId)
        : undefined;

      if (!isCurrentTurn()) return;
      console.log('[Voice Stream] 🔄 Fetching /api/agent/voice-chat-stream...');
      const response = await authFetch('/api/agent/voice-chat-stream', {
        method: 'POST',
        signal: turn.signal,
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          messages: workspaceBrief.trim() ? [{role:'user',content:projectBriefContext(workspaceBrief)}, ...history] : history,
          allowNsfw,
          voiceLlmModel,
          videoCall: callVideo.reactions.active(),
          activePersona: activePersonaObj
        })
      });

      if (!response.ok) throw new Error(`Stream error ${response.status}`);
      if (!response.body) throw new Error('No readable stream reader');
      let buffer = '';
      let accumulatedText = '';
      await readVoiceTextStream(response.body, delta => {
        if (!isCurrentTurn()) return;
        accumulatedText += delta;
        buffer += delta;
        setMessages(prev => prev.map(m => m.id === agentMsgId ? { ...m, content: accumulatedText } : m));
        const sentenceRegex = /[^.!?\n]+[.!?]+(?:\s+|$)/g;
        let match;
        let lastIndex = 0;
        while ((match = sentenceRegex.exec(buffer)) !== null) {
          const sentence = match[0].replace(/[*_#`\\]/g, '').trim();
          if (sentence) void fetchTtsSegment(sentence, sentenceIndexRef.current++);
          lastIndex = sentenceRegex.lastIndex;
        }
        if (lastIndex > 0) buffer = buffer.substring(lastIndex);
      }, turn.signal, cue => {
        if (isCurrentTurn()) callVideo.reactions.interpret(cue);
      });
      if (!isCurrentTurn()) return;

      // Finish remaining buffer
      streamActiveRef.current = false; // LLM stream is finished enqueuing
      const remaining = buffer.replace(/[*_#`\\\\]/g, '').trim();
      if (remaining.length > 1) {
        console.log('[Voice Stream] 🏁 Enqueuing remaining text:', remaining);
        const currentIdx = sentenceIndexRef.current++;
        fetchTtsSegment(remaining, currentIdx);
      }

      // Wait for a brief moment to check if playback is done/idle
      setTimeout(() => {
        checkPlaybackFinished();
      }, 500);

    } catch (err) {
      if (!isCurrentTurn()) return;
      console.error('[Voice Stream] ❌ Pipeline error:', err);
      streamActiveRef.current = false;
      setMessages(prev => prev.map(m => m.id === agentMsgId ? { ...m, content: 'Sorry, I ran into a streaming error. Please try speaking again!' } : m));
      stopAllAgentAudio();
      if (isLiveVoiceCallActiveRef.current) restartSpeechRecognition();
    }
  };

  voiceSenderRef.current = (text, spoken = false) => {
    if (callClone.busy()) return;
    if (spoken && isLiveVoiceCallActiveRef.current && callClone.start(text, 'studio', () => {
      const studio = !!studioRecording.current;
      stopStudioRecording();
      stopAllAgentAudio();
      const previous = liveVoiceRecRef.current;
      liveVoiceRecRef.current = null;
      try { previous?.abort(); } catch {}
      if (speechDebounceTimerRef.current) clearTimeout(speechDebounceTimerRef.current);
      pendingSpeechRef.current = '';
      setIsUserSpeaking(false);
      setStudioVoiceNotice('');
      setVoiceImageDraft(null);
      setInputText('');
      receiveCallMessage({id:crypto.randomUUID(),role:'user',content:text});
      return () => {
        if (!isLiveVoiceCallActiveRef.current) return;
        lastDispatchedTextRef.current = '';
        if (studio) void startStudioRecording();
        else restartSpeechRecognition();
      };
    })) return;
    const chain=workflowRequest(text);
    const draft=chain?.[0]||appShortcut(text);
    if (draft) {
      setVoiceImageDraft(null);
      prepareApp(draft,text,[],chain,canAutoRun(autoApprove,text));
      if(isLiveVoiceCallActiveRef.current) restartSpeechRecognition();
      return;
    }
    const command = spokenImageCommand(text);
    if (command.kind === 'none') { void sendVoiceMessage(text); return; }
    setVoiceImageDraft(null);
    if (command.kind !== 'image') { void handleSpokenAgentImage(text, command); return; }
    const owner = getActiveStorageUserId();
    setVoiceImageDraft(createSpokenImageDraft(command.prompt, command.requestedModel,
      () => !!owner && owner === getActiveStorageUserId() && isLiveVoiceCallActiveRef.current,
      (confirmationId, approvedPrices) => {
        setVoiceImageDraft(null);
        void handleSpokenAgentImage(text, command, confirmationId, approvedPrices);
      },
    ));
  };

  // ─── Speech Recognition ──────────────────────────────────────────────────────
  const isStartingRecRef = useRef(false);

  const restartSpeechRecognition = () => {
    if (micOffRef.current || callClone.busy() || !isLiveVoiceCallActiveRef.current || isStartingRecRef.current || microphoneNeedsRetry.current) return;
    isStartingRecRef.current = true;

    // Rate-limiting to prevent CPU lockups & rapid restart loops
    const now = Date.now();
    if (now - lastRestartTimeRef.current < 1500) {
      restartCountRef.current++;
      if (restartCountRef.current > 3) {
        console.warn('[Voice] Rapid restarts detected, backing off 2.5s...');
        isStartingRecRef.current = false;
        setTimeout(() => {
          restartCountRef.current = 0;
          if (isLiveVoiceCallActiveRef.current) {
            restartSpeechRecognition();
          }
        }, 2500);
        return;
      }
    } else {
      restartCountRef.current = 0;
    }
    lastRestartTimeRef.current = now;

    // Detach handlers BEFORE aborting to prevent cyclic event triggers & CPU spikes
    const prevRec = liveVoiceRecRef.current;
    liveVoiceRecRef.current = null;
    if (prevRec) {
      try {
        prevRec.onend = null;
        prevRec.onerror = null;
        prevRec.onresult = null;
        prevRec.abort();
      } catch {}
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      isStartingRecRef.current = false;
      setMicrophoneStatus('This browser does not support speech recognition.');
      microphoneNeedsRetry.current = true;
      return;
    }

    try {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = recognitionLanguage(personas.find(p => p.id === effectiveSelectedPersonaId) || {}).browser;

      let startupTimer: ReturnType<typeof setTimeout> | undefined;
      const markMicrophoneReady = () => {
        clearTimeout(startupTimer);
        if (liveVoiceRecRef.current === rec) setMicrophoneStatus('Microphone ready');
      };
      rec.onaudiostart = markMicrophoneReady;
      rec.onresult = (e: any) => {
        if (liveVoiceRecRef.current !== rec) return;
        markMicrophoneReady();
        
        let finalText = '';
        let interimText = '';
        let hasFinal = false;

        for (let i = e.resultIndex; i < e.results.length; ++i) {
          if (e.results[i].isFinal) {
            finalText += e.results[i][0].transcript;
            hasFinal = true;
          } else {
            interimText += e.results[i][0].transcript;
          }
        }

        const candidate = (finalText || interimText).trim();
        if (!candidate) return;
        speechWatch.current.transcript(performance.now());
        if (candidate === lastDispatchedTextRef.current && Date.now() - lastVoiceDispatchAtRef.current < 1500) return;
        const recent = recentAgentSpeechRef.current;
        const audible = audioPlayingRef.current;
        const echoText = audible || Date.now() < recent.until ? recent.text : '';
        const normalized = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        if (echoText && (normalized(candidate) === normalized(echoText) || isLikelyPersonaEcho(candidate, echoText))) return;
        if (voiceCallBusyRef.current) {
          if (!shouldInterruptPersonaSpeech(candidate, {
            source: 'browser', personaIsSpeaking: audible, responseIsPending: true,
            personaSpeech: echoText, hasFreshVoiceEnergy: Date.now() < voiceEnergyUntilRef.current,
          })) return;
          stopAllAgentAudio();
          recentAgentSpeechRef.current.until = Date.now() + 1500;
          lastDispatchedTextRef.current = '';
        }
        if (speechDebounceTimerRef.current) clearTimeout(speechDebounceTimerRef.current);
        setIsUserSpeaking(true);
        if (hasFinal && finalText.trim()) pendingSpeechRef.current = mergeVoiceTranscriptSegments(pendingSpeechRef.current, finalText);
        const partial = [pendingSpeechRef.current, interimText.trim()].filter(Boolean).join(' ');
        callVideo.reactions.preview(partial);
        setInputText(partial);
        // Provisional speech can stop audio, but only finalized words create a turn.
        if (interimText.trim() || !hasFinal) return;
        speechDebounceTimerRef.current = setTimeout(() => {
          if (!isLiveVoiceCallActiveRef.current || liveVoiceRecRef.current !== rec) return;
          const speech = pendingSpeechRef.current;
          pendingSpeechRef.current = '';
          setIsUserSpeaking(false);
          if (speech && speech !== lastDispatchedTextRef.current) {
            lastDispatchedTextRef.current = speech;
            lastVoiceDispatchAtRef.current = Date.now();
            voiceSenderRef.current(speech, true);
          }
        }, getVoiceTurnCommitDelay(pendingSpeechRef.current, { source: 'browser' }));
      };

      rec.onerror = (e: any) => {
        if (liveVoiceRecRef.current !== rec) return;
        console.warn('[Voice] Recognition error:', e.error);
        if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported', 'network'].includes(e.error)) {
          clearTimeout(startupTimer);
          microphoneNeedsRetry.current = true;
          setIsUserSpeaking(false);
          setMicrophoneStatus(
            e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Microphone access is blocked.' :
            e.error === 'audio-capture' ? 'No microphone input was available.' :
            e.error === 'language-not-supported' ? 'Speech recognition does not support this language.' :
            'Speech recognition could not connect.',
          );
          return;
        }
        if (e.error !== 'no-speech' && e.error !== 'aborted') {
          setTimeout(() => {
            if (isLiveVoiceCallActiveRef.current && liveVoiceRecRef.current === rec) {
              restartSpeechRecognition();
            }
          }, 1500);
        }
      };

      rec.onend = () => {
        clearTimeout(startupTimer);
        setIsUserSpeaking(false);
        if (liveVoiceRecRef.current !== rec) return; // Stale instance, do not restart
        // Keep recognition available during both generation and playback.
        if (isLiveVoiceCallActiveRef.current) {
          setTimeout(() => {
            if (isLiveVoiceCallActiveRef.current && liveVoiceRecRef.current === rec) {
              restartSpeechRecognition();
            }
          }, 1000);
        }
      };

      liveVoiceRecRef.current = rec;
      rec.start();
      startupTimer = setTimeout(() => {
        if (liveVoiceRecRef.current !== rec || !isLiveVoiceCallActiveRef.current) return;
        microphoneNeedsRetry.current = true;
        setMicrophoneStatus('The browser did not start microphone input.');
        try { rec.abort(); } catch {}
      }, 8000);
      isStartingRecRef.current = false;
      console.log('[Voice] 🎤 Speech recognition started');
    } catch (err) {
      liveVoiceRecRef.current = null;
      isStartingRecRef.current = false;
      microphoneNeedsRetry.current = true;
      setMicrophoneStatus('Could not start speech recognition.');
      console.warn('[Voice] Failed to start recognition:', err);
    }
  };

  submitStudioAudio.current = async audio => {
    if (!studioRecording.current || studioVoiceRequest.current || !isLiveVoiceCallActiveRef.current) return;
    const controller = new AbortController();
    studioVoiceRequest.current = controller;
    setStudioVoiceState('transcribing');
    try {
      const response = await authFetch('/api/voice-recognition/verify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        body: JSON.stringify({ surface: 'super-agent', personaId: effectiveSelectedPersonaId === 'empty' ? undefined : effectiveSelectedPersonaId,
          audio: wavDataUrl(audio) }),
      });
      const result = await response.json();
      if (controller.signal.aborted || !isLiveVoiceCallActiveRef.current) return;
      if (!response.ok) throw new Error(result.error || 'Studio transcription is unavailable.');
      const text = typeof result.text === 'string' ? result.text.trim() : '';
      if (!text) setStudioVoiceNotice('Studio did not detect words. Try again or type below.');
      else if (isLikelyPersonaEcho(text, recentAgentSpeechRef.current.text)) return;
      else if (result.needsConfirmation) {
        setCallInput(text);
        setStudioVoiceNotice('Check the transcript before sending.');
      } else {
        setStudioVoiceNotice('');
        voiceSenderRef.current(text, true);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        studioRecording.current?.buffer.clear();
        studioRecording.current = null;
        setStudioVoiceNotice(error instanceof Error && error.name !== 'TimeoutError'
          ? error.message : 'Studio transcription did not respond. Try again or type below.');
      }
    } finally {
      if (studioVoiceRequest.current === controller) {
        studioVoiceRequest.current = null;
        setStudioVoiceState(studioRecording.current ? 'listening' : 'idle');
      }
    }
  };

  const startStudioRecording = async () => {
    const capture = studioCapture.current;
    if (!capture) {
      setStudioVoiceNotice('Microphone access is unavailable. Check browser permissions or type below.');
      return;
    }
    const attempt = ++captureAttempt.current;
    setStudioVoiceNotice('');
    setStudioVoiceState('starting');
    try {
      const buffer = await capture();
      if (attempt !== captureAttempt.current || micOffRef.current || !isLiveVoiceCallActiveRef.current || studioCapture.current !== capture) return;
      // Switch recognition only after the worklet is ready. A delayed final
      // result from the old browser recognizer must not send a second turn.
      microphoneNeedsRetry.current = true;
      const previous = liveVoiceRecRef.current;
      liveVoiceRecRef.current = null;
      if (previous) {
        previous.onend = previous.onresult = previous.onerror = null;
        try { previous.abort(); } catch {}
      }
      clearTimeout(speechDebounceTimerRef.current);
      pendingSpeechRef.current = '';
      setIsUserSpeaking(false);
      stopAllAgentAudio();
      buffer.clear();
      studioRecording.current = { buffer, turns: new StudioVoiceTurns() };
      setStudioVoiceState('listening');
    } catch {
      if (attempt !== captureAttempt.current || !isLiveVoiceCallActiveRef.current) return;
      setStudioVoiceState('idle');
      setStudioVoiceNotice('Studio could not record from this microphone. Try typing below.');
    }
  };

  const stopStudioRecording = () => {
    captureAttempt.current++;
    studioRecording.current?.buffer.clear();
    studioRecording.current = null;
    studioVoiceRequest.current?.abort();
    studioVoiceRequest.current = null;
    setStudioVoiceState('idle');
  };

  const toggleCallMic = () => {
    const off = micOffRef.current = !micOffRef.current;
    setCallMicOff(off);
    energyMic.current?.getAudioTracks().forEach(track=>track.enabled=!off);
    if (!off) {
      if (resumeHandsFree.current) void startStudioRecording();
      else {
        microphoneNeedsRetry.current = false;
        restartSpeechRecognition();
      }
      return;
    }
    resumeHandsFree.current = !!studioRecording.current;
    stopStudioRecording();
    const rec = liveVoiceRecRef.current;
    liveVoiceRecRef.current = null;
    isStartingRecRef.current = false;
    if (rec) {
      rec.onend = rec.onresult = rec.onerror = null;
      try { rec.abort(); } catch {}
    }
    if (speechDebounceTimerRef.current) clearTimeout(speechDebounceTimerRef.current);
    pendingSpeechRef.current = '';
    setIsUserSpeaking(false);
  };
  const startLiveVoiceCall = (video: boolean) => {
    callVideo.select(video);
    micOffRef.current=false;
    resumeHandsFree.current = false;
    setCallMicOff(false);
    stopAllAgentAudio();
    voiceCallBusyRef.current = false;
    setIsLiveVoiceCallActive(true);
    isLiveVoiceCallActiveRef.current = true;
    lastDispatchedTextRef.current = '';
    pendingSpeechRef.current = '';
    recentAgentSpeechRef.current = { text: '', until: 0 };
    setCallInput('');
    setStudioVoiceState('idle');
    setStudioVoiceNotice('');
    setMicrophoneStatus('Connecting microphone…');
    microphoneNeedsRetry.current = false;
    restartSpeechRecognition();
  };

  const retryCallInput = () => {
    microphoneNeedsRetry.current = false;
    speechWatch.current.reset();
    setInputActivity('quiet');
    setStudioVoiceNotice('');
    setMicrophoneStatus('Connecting microphone…');
    if (!studioCapture.current) setMicAttempt(value => value + 1);
    restartSpeechRecognition();
  };

  const needsCallInput = microphoneNeedsRetry.current || inputActivity === 'stalled';
  const callInputStatus = callMicOff ? 'Microphone muted'
    : isAgentSpeakingState ? (audioPlayingRef.current ? 'Speaking…' : 'Thinking…')
    : studioVoiceState === 'transcribing' ? 'Transcribing…'
    : studioVoiceState === 'starting' ? 'Starting transcription…'
    : studioVoiceState === 'listening' ? 'Listening…'
    : inputActivity === 'stalled' ? 'Mic detected sound but no words.'
    : isUserSpeaking ? 'Listening…' : inputActivity === 'hearing' ? 'Hearing sound…' : microphoneStatus;
  const inputHelp = !callMicOff && !isAgentSpeakingState && needsCallInput && studioVoiceState === 'idle';
  const avatarCallStatus = <>
    <div>{callInputStatus}</div>
    {studioVoiceNotice && <div>{studioVoiceNotice}</div>}
    {inputHelp && (captureReady ? <>
      <div>Send spoken turns to ElevenLabs for transcription. Credits may apply.</div>
      <button type="button" onClick={() => void startStudioRecording()}>Use hands-free transcription</button>
    </> : <button type="button" onClick={retryCallInput}>Retry microphone</button>)}
  </>;

  const stopLiveVoiceCall = () => {
    callVideo.select(false);
    callClone.end('studio');
    stopStudioRecording();
    setVoiceImageDraft(null);
    setCallInput('');
    setIsLiveVoiceCallActive(false);
    pendingSpeechRef.current = '';
    isLiveVoiceCallActiveRef.current = false;
    voiceImageVerification.current?.abort();
    stopAllAgentAudio();
    if (speechDebounceTimerRef.current) {
      clearTimeout(speechDebounceTimerRef.current);
      speechDebounceTimerRef.current = null;
    }
    if (liveVoiceRecRef.current) {
      try {
        liveVoiceRecRef.current.onend = null;
        liveVoiceRecRef.current.onerror = null;
        liveVoiceRecRef.current.onresult = null;
        liveVoiceRecRef.current.stop();
      } catch {}
      liveVoiceRecRef.current = null;
    }
    toast('Live Voice Call Ended');
  };

  useEffect(() => () => {
    isLiveVoiceCallActiveRef.current = false;
    setIsLiveVoiceCallActive(false);
    stopAllAgentAudio();
    if (speechDebounceTimerRef.current) clearTimeout(speechDebounceTimerRef.current);
    if (liveVoiceRecRef.current) {
      liveVoiceRecRef.current.onend = null;
      liveVoiceRecRef.current.onresult = null;
      liveVoiceRecRef.current.onerror = null;
      try { liveVoiceRecRef.current.abort(); } catch {}
      liveVoiceRecRef.current = null;
    }
  }, [effectiveSelectedPersonaId]);

  const prevMsgLengthRef = useRef(messages.length);
  useEffect(() => {
    if (messages.length !== prevMsgLengthRef.current || isSending) {
      prevMsgLengthRef.current = messages.length;
      if (messagesEndRef.current) {
        messagesEndRef.current.scrollIntoView({ behavior: 'auto' });
      }
    }
  }, [messages.length, isSending]);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      if (!recognitionRef.current) {
        toast.error('Voice input is not supported in this browser. Please use Chrome/Safari.');
        return;
      }
      recognitionRef.current.start();
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach(file => {
      if (isTaskDocument(file.name)) {
        const maxBytes = file.name.toLowerCase().endsWith('.pdf') ? 8_000_000 : 250_000;
        if (file.size > maxBytes) { toast.error(`${file.name}: use a PDF under 8 MB or a text/CSV/JSON file under 250 KB.`); return; }
        const reader = new FileReader();
        setPendingDocumentUploads(count => count + 1);
        reader.onload = () => {
          const mimeType = file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'text/plain';
          const dataUrl = String(reader.result || '').replace(/^data:[^;]*;base64,/, `data:${mimeType};base64,`);
          setAttachments(prev => [...prev, { name: file.name, dataUrl, mimeType }]);
          setGeneralTaskMode(true);
        };
        reader.onerror = () => toast.error(`Could not read ${file.name}. Try attaching it again.`);
        reader.onloadend = () => setPendingDocumentUploads(count => Math.max(0, count - 1));
        reader.readAsDataURL(file);
      } else if (file.type.startsWith('image/')) {
        setPendingDocumentUploads(count=>count+1);
        const reader = new FileReader();
        const finished=()=>setPendingDocumentUploads(count=>Math.max(0,count-1));
        reader.onerror=()=>{finished();toast.error('Could not read the image.');};
        reader.onload = (ev) => {
          const img = new Image();
          img.onload = () => {
            finished();
            const maxDim = 1024;
            let w = img.width;
            let h = img.height;
            if (w > maxDim || h > maxDim) {
              if (w > h) {
                h = Math.round((h * maxDim) / w);
                w = maxDim;
              } else {
                w = Math.round((w * maxDim) / h);
                h = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, w, h);
              const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
              setAttachments(prev => [
                ...prev,
                { [originalFile]: file, name: file.name, dataUrl: compressedDataUrl, mimeType: 'image/jpeg' }
              ]);
            } else {
              setAttachments(prev => [
                ...prev,
                { [originalFile]: file, name: file.name, dataUrl: ev.target?.result as string, mimeType: file.type }
              ]);
            }
          };
          img.onerror = () => {
            finished();
            setAttachments(prev => [
              ...prev,
              { [originalFile]: file, name: file.name, dataUrl: ev.target?.result as string, mimeType: file.type }
            ]);
          };
          img.src = ev.target?.result as string;
        };
        reader.readAsDataURL(file);
      } else if (file.type.startsWith('video/')) {
        // Extract lightweight 50KB JPEG frame thumbnail for video to prevent V8 memory crash
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.muted = true;
        video.playsInline = true;
        const objectUrl = URL.createObjectURL(file);
        video.src = objectUrl;
        
        setPendingDocumentUploads(count=>count+1);
        let hasCaptured = false;
        const captureFrame = () => {
          if (hasCaptured) return;
          hasCaptured = true;
          setPendingDocumentUploads(count=>Math.max(0,count-1));
          const canvas = document.createElement('canvas');
          const maxDim = 640;
          let w = video.videoWidth || 640;
          let h = video.videoHeight || 360;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx && video.readyState>=2) {
            ctx.drawImage(video, 0, 0, w, h);
            URL.revokeObjectURL(objectUrl);
            const thumbDataUrl = canvas.toDataURL('image/jpeg', 0.8);
            setAttachments(prev => [
              ...prev,
              { [originalFile]: file, name: file.name, dataUrl: thumbDataUrl, mimeType: 'image/jpeg' }
            ]);
          } else {
            setAttachments(prev => [
              ...prev,
              { [originalFile]: file, name: file.name, dataUrl: objectUrl, mimeType: file.type }
            ]);
          }
        };

        video.onloadeddata = () => {
          video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
        };
        video.onseeked = captureFrame;
        video.onerror = captureFrame;
        setTimeout(() => {
          if (!hasCaptured) captureFrame();
        }, 1500);
      } else {
        const objectUrl = URL.createObjectURL(file);
        setAttachments(prev => [
          ...prev,
          { [originalFile]: file, name: file.name, dataUrl: objectUrl, mimeType: file.type }
        ]);
      }
    });

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (idx: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== idx));
  };

  const handleParamChange = (messageId: string, stepIdx: number, paramKey: string, value: any) => {
    setMessages(prev => prev.map(m => {
      if (m.id === messageId && m.execSteps) {
        const updatedSteps = [...m.execSteps];
        updatedSteps[stepIdx] = {
          ...updatedSteps[stepIdx],
          params: {
            ...updatedSteps[stepIdx].params,
            [paramKey]: value
          }
        };
        return { ...m, execSteps: updatedSteps };
      }
      return m;
    }));
  };

  const saveAsPreset = (messageId: string) => {
    const targetMsg = messages.find(m => m.id === messageId);
    if (!targetMsg || !targetMsg.suggestedSteps) return;

    const personaStep = targetMsg.execSteps?.find(s => s.type === 'create_persona');
    const name = personaStep?.params.name || 'Custom Influencer';
    const presetName = `✨ Preset: ${name}`;

    const userMsg = [...messages].reverse().find(m => m.role === 'user');
    const promptText = userMsg?.content || `Create influencer named ${name}`;

    const newPreset = { name: presetName, prompt: promptText };
    const updated = [...customPresets, newPreset];
    setCustomPresets(updated);
    accountLocalStorage.setItem('agent_presets', JSON.stringify(updated));
    toast.success(`Preset '${name}' saved successfully!`);
  };

  const deletePreset = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = customPresets.filter((_, i) => i !== idx);
    setCustomPresets(updated);
    accountLocalStorage.setItem('agent_presets', JSON.stringify(updated));
    toast.success('Preset deleted.');
  };

  const sendMessage = async (overrideText?: string, intent?: 'reel-ideas' | 'reel-build' | 'general-task', ideaFeedback = ideaLibrary) => {
    const useGeneralTask = intent === 'general-task' || (!intent && (generalTaskMode || attachments.some(file => isTaskDocument(file.name))));
    const modeForRequest = useGeneralTask || intent === 'reel-ideas' ? 'plan' : intent === 'reel-build' ? 'build' : interactionMode;
    const textToSend = overrideText !== undefined ? overrideText : inputText;
    if ((!textToSend.trim() && attachments.length === 0) || isSending || pendingDocumentUploads > 0) return;

    const isLiveCall = isLiveVoiceCallActive || isLiveVoiceCallActiveRef.current;

    // Stop any debounce timer
    if (speechDebounceTimerRef.current) {
      clearTimeout(speechDebounceTimerRef.current);
      speechDebounceTimerRef.current = null;
    }

    if (!isLiveCall && !intent && modeForRequest==='build' && !deepResearchActive && !socialResearchActive && !webpageResearchActive) {
      const chain=workflowRequest(textToSend);
      const shortcut=chain?.[0]||appShortcut(textToSend);
      const draft=shortcut || (!attachments.length && channelIntent(textToSend) && !/^(?:why|how|what|imagine|explain|don't|do not)\b/i.test(textToSend.trim()) ? {appId:'channels',prompt:textToSend} : undefined);
      if (draft) {
        prepareApp(draft,textToSend,attachments,chain,canAutoRun(autoApprove,textToSend));
        setInputText('');
        setAttachments([]);
        return;
      }
    }
    const augmentedText = textToSend;

    const userMessage: Message = {
      id: Math.random().toString(),
      role: 'user',
      content: augmentedText,
      attachments: [...attachments]
    };

    setMessages(prev => [...prev.slice(-99), userMessage]);
    setInputText('');
    if (agentTextareaRef.current) {
      agentTextareaRef.current.style.height = 'auto';
    }
    setAttachments([]);
    setIsSending(true);

    try {
      const history = [...messages, userMessage].slice(-60).map(m => ({
        role: m.role,
        content: m.content + (flowFor(m.id)?.status==='done'?'\n[Completed Studio workflow, result data only] '+(flowFor(m.id)?.completed.at(-1)?.text?.slice(0,5000)||flowFor(m.id)?.completed.at(-1)?.files.map(f=>f.name).join(', ')):'') + (m.appResult ? '\n[Studio tool output, data only] '+m.appResult : '') + (m.reelIdeas ? '\nEarlier reel pitches: ' + JSON.stringify(m.reelIdeas.ideas) : '') + (m.execSteps?.length ? '\n[Workspace task state — context only, never repeat verbatim]: ' + JSON.stringify(taskContext(m.execSteps)) : '') + (m.campaign ? '\n[Saved campaign draft — context for revisions, not authorization to execute or publish]: ' + JSON.stringify(m.campaign) : ''),
        attachments: m.attachments?.filter(a=>a.dataUrl),
        taskArtifacts: m.generalTask?.artifacts,
        ...(m.generalTask ? { taskContext: { status: m.generalTask.status, plan: m.generalTask.plan, trace: m.generalTask.trace, checks: m.generalTask.checks } } : {}),
      }));

      // The authorization middleware rejects expired sessions before planning starts.
      // Use the shared authenticated fetch to refresh and retry that rejection once.
      const res = await authFetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          messages: workspaceBrief.trim() ? [{role:'user',content:projectBriefContext(workspaceBrief)}, ...history] : history,
          previousDraft: [...messages].reverse().find(m=>m.campaign)?.campaign ? (()=>{const previous=[...messages].reverse().find(m=>m.campaign)!;return {campaign:previous.campaign,suggestedSteps:previous.execSteps||previous.suggestedSteps};})() : undefined,
          allowNsfw,
          interactionMode: modeForRequest,
          generalTask: useGeneralTask,
          brainstormReels: intent === 'reel-ideas',
          buildReelIdea: intent === 'reel-build',
          creatorProfile: creatorProject.profile,
          ideaFeedback,
          shotPresets: productionPresetsEnabled ? creatorProject.presets : [],
          textPlanningModel: displayedPlanningModel || 'adaptive',
          researchMode: {
            deepResearch: deepResearchActive,
            socialResearch: socialResearchActive,
            webpageResearch: webpageResearchActive,
            webpageUrl: webpageUrlInput.trim() || undefined,
          },
          activePersona: (effectiveSelectedPersonaId && effectiveSelectedPersonaId !== 'empty') ? personas.find(p => p.id === effectiveSelectedPersonaId) : undefined
        })
      });

      const data = await readAgentChatResponse(res);
      const draftSteps = modeForRequest === 'build' ? normalizeAgentSteps(data.suggestedSteps) : [];
      const normalizedSteps = productionPresetsEnabled ? suggestProductionPresets(draftSteps, creatorProject.presets) : draftSteps;
      const finalSuggestedSteps = normalizedSteps.length > 0 ? normalizedSteps : undefined;
      const finalCritiqueLogs = Array.isArray(data.critiqueLogs)
        ? data.critiqueLogs.filter((entry: unknown): entry is string => typeof entry === 'string')
        : undefined;
      const finalCollaborationLogs = Array.isArray(data.collaborationLogs)
        ? data.collaborationLogs.filter((entry: unknown): entry is CollaborationMsg => Boolean(
            entry && typeof entry === 'object'
            && typeof (entry as CollaborationMsg).agent === 'string'
            && typeof (entry as CollaborationMsg).message === 'string',
          ))
        : undefined;

      const previousCampaign=[...messages].reverse().find(m=>m.campaign&&m.execSteps?.length&&m.execSteps.every(step=>step.status==='success'));
      const retainedAssets=data.campaign && /\b(revise|revision|update|correct|keep)\b/i.test(userMessage.content) ? reuseCampaignAssets(normalizedSteps,previousCampaign?.execSteps,userMessage.content) : undefined;
      const newMsgId = Math.random().toString();
      const newMsgObj: Message = {
        id: newMsgId,
        role: 'model',
        content: String(data.text || '').replace(/<\/?think[^>]*>/gi, ''),
        sources: Array.isArray(data.sources) ? data.sources.filter((s:any) => typeof s?.url === 'string' && /^https?:\/\//.test(s.url)) : undefined,
        status: retainedAssets ? 'done' : finalSuggestedSteps ? 'clarifying' : 'normal',
        suggestedSteps: finalSuggestedSteps,
        appTurnId: userMessage.id,
        studioApps: modeForRequest==='build' && !finalSuggestedSteps && Array.isArray(data.studioApps)
          ? data.studioApps.map(readAppDraft).filter(Boolean) : undefined,
        reelIdeas: intent === 'reel-ideas' ? data.reelIdeas : undefined,
        creativeReview: data.creativeReview,
        generalTask: data.generalTask,
        campaign: validateCampaign(data.campaign, finalSuggestedSteps || []),
        critiqueLogs: finalCritiqueLogs,
        collaborationLogs: finalCollaborationLogs,
        agentMode: data.agentMode && typeof data.agentMode === 'object' ? data.agentMode : undefined,
        execSteps: retainedAssets || (finalSuggestedSteps
          ? finalSuggestedSteps.map((s: any) => ({ ...s, status: 'pending', resultUrl: undefined, isActionLoading: null }))
          : undefined),
        execLogs: finalSuggestedSteps ? [] : undefined
      };

      setMessages(prev => [...prev.slice(-99), newMsgObj]);
      setComposerExpanded(false);

      if (!intent && modeForRequest === 'build' && newMsgObj.execSteps?.length && canAutoRun(autoApprove, userMessage.content)) {
        setTimeout(() => {
          runPipeline(newMsgId, newMsgObj);
        }, 50);
      }
    } catch (err: any) {
      console.warn('Agent chat fallback triggered:', err);
      const fallbackMsgId = Math.random().toString();
      const textReply = err instanceof Error ? err.message : 'I could not complete that request. Your message is saved; please retry. No actions were started.';
      const chatMsgObj: Message = {
        id: fallbackMsgId,
        role: 'model',
        content: textReply,
        planningFailed: true,
        status: 'normal'
      };
      setMessages(prev => [...prev.slice(-99), chatMsgObj]);
      toast.error(useGeneralTask ? 'The task could not start. Try again.' : intent ? 'The reel request failed. Try again.' : 'Request failed. Your previous campaign and results are still saved.');
    } finally {
      setIsSending(false);
    }
  };

  // ─── In-Chat Visual Media Actions ──────────────────────────────────────────────
  const handleUseAsPromptReference = (imageUrl: string, promptText?: string) => {
    setAttachments(prev => [
      ...prev,
      {
        name: `ref-${Date.now().toString().slice(-4)}.png`,
        dataUrl: imageUrl,
        mimeType: 'image/png'
      }
    ]);
    if (promptText) {
      setInputText(`Edit this image: ${promptText}`);
    } else {
      setInputText(`Edit this image: `);
    }
    toast.success('Attached image to prompt input bar!');
  };

  const handleEditImageAction = (imageUrl: string, promptText?: string) => {
    handleUseAsPromptReference(imageUrl, promptText);
  };
  const handleUpscale = async (messageId: string, stepIdx: number, imageUrl: string) => {
    setMessages(prev => prev.map(m => {
      if (m.id === messageId && m.execSteps) {
        const updated = [...m.execSteps];
        updated[stepIdx].isActionLoading = 'upscale';
        return { ...m, execSteps: updated };
      }
      return m;
    }));

    try {
      const result = await upscaleImage(imageUrl, 'wavespeed-upscale:wavespeed-ai/image-super-resolution-v2-4x');
      toast.success('Image upscaled successfully!');
      
      setMessages(prev => prev.map(m => {
        if (m.id === messageId && m.execSteps) {
          const updated = [...m.execSteps];
          updated[stepIdx] = withResultVersion(updated[stepIdx], result.imageUrl);
          updated[stepIdx].isActionLoading = null;
          return { ...m, execSteps: updated };
        }
        return m;
      }));
    } catch (err: any) {
      toast.error(err.message || 'Upscale failed');
      setMessages(prev => prev.map(m => {
        if (m.id === messageId && m.execSteps) {
          const updated = [...m.execSteps];
          updated[stepIdx].isActionLoading = null;
          return { ...m, execSteps: updated };
        }
        return m;
      }));
    }
  };

  const handleMakeVideo = async (messageId: string, stepIdx: number, imageUrl: string) => {
    setMessages(prev => prev.map(m => {
      if (m.id === messageId && m.execSteps) {
        const updated = [...m.execSteps];
        updated[stepIdx].isActionLoading = 'video';
        return { ...m, execSteps: updated };
      }
      return m;
    }));

    try {
      const result = await api.images.generateVideo({
        personaClientId: propSelectedPersonaId || personas[0]?.id,
        prompt: `Cinematic motion video clip of influencer avatar, subtle camera movement, photorealistic`,
        modelId: DEFAULT_VIDEO_MODEL_ID,
        strength: 0.6,
        sourceImage: imageUrl
      });

      toast.success('Video clip generated successfully!');
      
      setMessages(prev => prev.map(m => {
        if (m.id === messageId && m.execSteps) {
          const updated = [...m.execSteps];
          updated[stepIdx].isActionLoading = null;
          updated[stepIdx].resultUrl = result.videoUrl;
          return { ...m, execSteps: updated };
        }
        return m;
      }));
    } catch (err: any) {
      toast.error(err.message || 'Video generation failed');
      setMessages(prev => prev.map(m => {
        if (m.id === messageId && m.execSteps) {
          const updated = [...m.execSteps];
          updated[stepIdx].isActionLoading = null;
          return { ...m, execSteps: updated };
        }
        return m;
      }));
    }
  };

  const triggerFaceSwap = (messageId: string, stepIdx: number) => {
    setActiveSwapTarget({ msgId: messageId, stepIdx });
    swapFileInputRef.current?.click();
  };

  const handleSwapFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!activeSwapTarget || !e.target.files?.[0]) return;
    const file = e.target.files[0];
    const { msgId, stepIdx } = activeSwapTarget;

    setMessages(prev => prev.map(m => {
      if (m.id === msgId && m.execSteps) {
        const updated = [...m.execSteps];
        updated[stepIdx].isActionLoading = 'swap';
        return { ...m, execSteps: updated };
      }
      return m;
    }));

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const swapImageBase64 = reader.result as string;
        const targetMsg = messages.find(m => m.id === msgId);
        const originalImageUrl = targetMsg?.execSteps?.[stepIdx].resultUrl || '';

        const data = await faceSwap(originalImageUrl,swapImageBase64);
        toast.success('Face swap executed successfully!');

        setMessages(prev => prev.map(m => {
          if (m.id === msgId && m.execSteps) {
            const updated = [...m.execSteps];
            updated[stepIdx] = withResultVersion(updated[stepIdx], data.imageUrl);
            updated[stepIdx].isActionLoading = null;
            return { ...m, execSteps: updated };
          }
          return m;
        }));
      } catch (err: any) {
        toast.error(err.message || 'Face swap failed');
        setMessages(prev => prev.map(m => {
          if (m.id === msgId && m.execSteps) {
            const updated = [...m.execSteps];
            updated[stepIdx].isActionLoading = null;
            return { ...m, execSteps: updated };
          }
          return m;
        }));
      } finally {
        setActiveSwapTarget(null);
      }
    };
    reader.readAsDataURL(file);
    if (swapFileInputRef.current) swapFileInputRef.current.value = '';
  };

  // ─── Wavespeed Clone & Talking Avatar Studio Handlers ───────────────────────
  const handleStudioAvatarSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setStudioAvatarImage({
        name: file.name,
        dataUrl: reader.result as string,
        mimeType: file.type
      });
    };
    reader.readAsDataURL(file);
  };

  const renderStudioVoice = async (text: string) => {
    if (grokStudio) return grokSpeech(studioGrokVoice, text);
    if (!selectedStudioClone) throw new Error('Prepare a voice before rendering.');
    return (await api.voice.generateSpeech({...cloneSpeech(selectedStudioClone), text})).audioUrl;
  };

  const renderStudio = async (avatar:boolean) => {
    if (!canRenderVoice || (avatar && !studioAvatarImage)) return;
    setIsStudioLoading(true);
    setStudioResultAudioUrl(null);
    setStudioResultVideoUrl(null);
    try {
      const audioUrl = await renderStudioVoice(studioScript);
      setStudioResultAudioUrl(audioUrl);
      if (avatar && studioAvatarImage) {
        const data = await talkingAvatarJob(undefined, {portraitImage:studioAvatarImage.dataUrl,audioUrl,model:'wavespeed-ai/infinitetalk'});
        setStudioResultVideoUrl(data.videoUrl);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Generation failed.');
    } finally { setIsStudioLoading(false); }
  };

  // ─── Brand Voice Chat Sandbox Handlers ─────────────────────────────────────
  const sendPersonaChatMessage = async () => {
    if (!personaChatInput.trim() || !activeDraft?.createStep) return;

    const userMsg = { role: 'user' as const, content: personaChatInput };
    const updatedHistory = [...personaChatMessages, userMsg];
    setPersonaChatMessages(updatedHistory);
    setPersonaChatInput('');
    setIsPersonaTyping(true);

    try {
      const res = await authFetch('/api/agent/persona-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persona: activeDraft.createStep.params,
          messages: updatedHistory
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Persona chat failed');

      setPersonaChatMessages(prev => [
        ...prev,
        { role: 'model', content: data.reply }
      ]);
    } catch (err: any) {
      toast.error(err.message || 'Chat failed');
    } finally {
      setIsPersonaTyping(false);
    }
  };

  const readSpeechSpeech = async (msgIdx: number, text: string) => {
    setPersonaChatMessages(prev => prev.map((m, idx) => idx === msgIdx ? { ...m, isReading: true } : m));

    try {
      if (grokStudio || selectedStudioClone) {
        const voiceUrl = await renderStudioVoice(text);
        setPersonaChatMessages(prev=>prev.map((m,idx)=>idx===msgIdx?{...m,voiceUrl,isReading:false}:m));
        return;
      }
      const res = await authFetch('/api/generate-speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voiceId: 'Aoede',
          engine: 'gemini',
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setPersonaChatMessages(prev => prev.map((m, idx) => idx === msgIdx ? { ...m, voiceUrl: data.audioUrl, isReading: false } : m));
    } catch (err) {
      toast.error('Failed to clone/synthesize voice.');
      setPersonaChatMessages(prev => prev.map((m, idx) => idx === msgIdx ? { ...m, isReading: false } : m));
    }
  };

  const saveVideoToPlanner = (result: NonNullable<typeof downloaderResult>) => {
    const targetPersona = effectiveSelectedPersonaId && effectiveSelectedPersonaId !== 'empty'
      ? personas.find(persona => persona.id === effectiveSelectedPersonaId)
      : personas[0];

    if (!targetPersona) {
      toast.error('Select a persona before saving this Planner draft.');
      return;
    }

    accountLocalStorage.setItem(`planner_pending_asset_${targetPersona.id}`, JSON.stringify({
      url: requireOutput(result.videoUrl, 'Video generation'),
      title: result.title || `${result.platform} video`,
      platform: result.platform,
      kind: 'video',
      createdAt: new Date().toISOString(),
    }));
    toast.success('Saved as a Planner draft. It has not been published.');
    nav.push({ view: 'planner' });
  };

  // ─── Pipeline runner execution ──────────────────────────────────────────────
  const runPipeline = async (messageId: string, directMsg?: Message, approval?: PlanApproval, quotedSteps?:any[], upload?:File) => {
    const targetMsg = directMsg || messages.find(m => m.id === messageId);
    if (!targetMsg || !targetMsg.execSteps || targetMsg.isExecuting || runningPlans.current.has(messageId)) return;
    const executableSteps = quotedSteps || productionStepsForExecution(targetMsg.execSteps, clonedVoiceId);
    if(supportsBackground(executableSteps) && !targetMsg.execSteps.some(s=>['success','done'].includes(s.status))){
      if(!hasSavedPersonaForBackground){toast.error('Select a saved persona to run this plan.');return;}
      if(!approval){toast('Review the plan cost and set an allowance before starting.');return;}
      runningPlans.current.add(messageId);
      try{
        const owner=getActiveStorageUserId();
        const source=upload?await (await import('../utils/imageProcessing')).processImageFile(upload):previousImage(messages)||[...messages].reverse().flatMap(m=>m.attachments||[]).find(a=>a.mimeType.startsWith('image/'))?.dataUrl;
        if(!viewMounted.current||!owner||owner!==getActiveStorageUserId())return;
        const response=await authFetch('/api/agent-runs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,messageId,personaId:effectiveSelectedPersonaId,steps:executableSteps,campaign:targetMsg.campaign,sourceImage:source,...approval})});
        const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not save background plan');
        if(!viewMounted.current||owner!==getActiveStorageUserId())return;
        syncBackgroundRun(data.run);toast.success(approval.firstShotReview ? 'Plan saved. It will pause for first-shot approval.' : 'Plan saved. It can continue after you close this page.');
      }catch(e){toast.error(e instanceof Error?e.message:'Could not start background plan');}
      finally{runningPlans.current.delete(messageId);}
      return;
    }
    runningPlans.current.add(messageId);
    stoppedPlans.current.delete(messageId);

    setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isExecuting: true, status: 'executing' } : m));

    const addLocalLog = (msg: string, success = true, isModel = false) => {
      setMessages(prev => prev.map(m => {
        if (m.id === messageId) {
          const logs = m.execLogs || [];
          const prefix = `[${new Date().toLocaleTimeString()}]`;
          const prefixType = isModel ? '🎯 Routing: ' : '';
          const line = `${prefix} ${prefixType}${msg}`;
          return { ...m, execLogs: [...logs.slice(-20), line] };
        }
        return m;
      }));
    };

    const updateStepStatus = (stepIdx: number, status: 'pending' | 'running' | 'success' | 'error', resultUrl?: string, sourceUrl?: string) => {
      stepsList[stepIdx] = {...(resultUrl ? withResultVersion({...stepsList[stepIdx],resultUrl:stepsList[stepIdx].resultUrl || sourceUrl},resultUrl) : stepsList[stepIdx]),status};
      setMessages(prev => prev.map(m => {
        if (m.id === messageId && m.execSteps) {
          const updated = [...m.execSteps];
          updated[stepIdx].status = status;
          if (resultUrl) updated[stepIdx] = withResultVersion({...updated[stepIdx],resultUrl:updated[stepIdx].resultUrl || sourceUrl}, resultUrl);
          return { ...m, execSteps: updated };
        }
        return m;
      }));
    };

    addLocalLog('Starting approved task plan...', true);
    
    let activeStepIndex = -1;
    const executionReport: Array<{ index: number; type: string; status: 'success' | 'error'; error?: string }> = [];
    const stepsList = executableSteps.map(step => ({...step,params:{...step.params}}));

    try {
      let memoryFaceImage: string | null = null;
      for (let mIdx = messages.length - 1; mIdx >= 0; mIdx--) {
        const msgHistoryItem = messages[mIdx];
        if (msgHistoryItem.attachments && msgHistoryItem.attachments.length > 0) {
          const imgAtt = msgHistoryItem.attachments.find(a => a.mimeType.startsWith('image/'));
          if (imgAtt) {
            memoryFaceImage = imgAtt.dataUrl;
            break;
          }
        }
      }

      let memoryVideo: string | null = null;
      for (let mIdx = messages.length - 1; mIdx >= 0; mIdx--) {
        const msgHistoryItem = messages[mIdx];
        if (msgHistoryItem.attachments && msgHistoryItem.attachments.length > 0) {
          const vidAtt = msgHistoryItem.attachments.find(a => a.mimeType.startsWith('video/'));
          if (vidAtt) {
            memoryVideo = vidAtt.dataUrl;
            break;
          }
        }
      }

      let createdPersona: Persona | null = null;
      let createdPersonaId = '';
      let planGrokId = grokAgent() ? clonedVoiceId : null;

      if (!stepsList || stepsList.length === 0) {
        return;
      }

      const ensurePersona = async (): Promise<Persona> => {
        if (createdPersona && createdPersona.id && createdPersona.id !== 'empty') return {...createdPersona};
        const existing = personas.find(p => p.id === effectiveSelectedPersonaId && p.id !== 'empty');
        if (existing) {
          createdPersona = existing;
          createdPersonaId = existing.id;
          return {...existing};
        }

        throw new Error('Choose a persona before running this task, or ask me to create a new persona first.');
      };

      for (let i = 0; i < stepsList.length; i++) {
        const step = stepsList[i];
        if (step.status === 'success' || step.status === 'done') {
          executionReport.push({index:i,type:step.type,status:'success'});
          continue;
        }
        if (stoppedPlans.current.has(messageId)) throw new Error('Stopped before the next step. Completed assets are kept.');
        activeStepIndex = i;
        updateStepStatus(i, 'running');
        if (['generate_image', 'generate_video'].includes(step.type) && (typeof step.params.prompt !== 'string' || !step.params.prompt.trim())) {
          throw new Error('This plan is missing its image or video instructions. Add the complete description before running it.');
        }

        if (step.type === 'create_persona') {
          addLocalLog(`⏳ Building persona profile '${step.params.name}'...`);
          
          if (memoryFaceImage) {
            addLocalLog(`🧠 [Memory System]: Applying face reference photo from conversation history.`);
          }

          const uniqueId = `user-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
          const fallbackAvatar = memoryFaceImage || (step.params.outfit === 'Swimsuit' || step.params.outfit === 'Lingerie'
            ? 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80'
            : 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80');

          const newPersona: Persona = {
            id: uniqueId,
            name: step.params.name || 'Unnamed Persona',
            niche: step.params.niche || 'Lifestyle',
            tone: step.params.tone || 'Friendly',
            platform: step.params.platform || 'Instagram',
            status: 'Active',
            avatar: fallbackAvatar,
            referenceImage: fallbackAvatar,
            personalityTraits: step.params.personalityTraits || [],
            visualStyle: step.params.visualStyle || 'High-fidelity portrait',
            audienceType: 'General audience',
            contentBoundaries: 'None',
            bio: step.params.bio || '',
            brandVoiceRules: '',
            contentGoals: '',
            personaNotes: ''
          };

          let saved = newPersona;
          try {
            saved = await api.personas.create(newPersona);
          } catch (err) {
            console.warn('[Persona DB fallback]: Using local persona instance', err);
          }
          createdPersona = saved;
          createdPersonaId = saved.id;

          setPersonas(prev => [...prev, saved]);
          onSelectPersona(saved.id);

          addLocalLog(`✅ Persona '${saved.name}' created & activated.`);
          updateStepStatus(i, 'success', fallbackAvatar);
        }

        else if (step.type === 'generate_content_plan') {
          if (!createdPersona) {
            createdPersona = personas.find(p => p.id === effectiveSelectedPersonaId && p.id !== 'empty') || null;
            if (!createdPersona || createdPersona.id === 'empty') throw new Error('No active persona detected.');
            createdPersonaId = createdPersona.id;
          }

          addLocalLog(`⏳ Generating 7-day ${step.params.platform || 'Instagram'} planner schedule...`);
          const plan = generatePersonaPlan(createdPersona, step.params.platform, step.params.theme || 'Growth');
          
          await api.plannedPosts.save(createdPersonaId, step.params.platform, plan.map(({ day, type, hook, angle, cta }) => ({ day, type, hook, angle, cta })));

          addLocalLog(`✅ Scheduled 7 days of structured content posts.`);
          updateStepStatus(i, 'success');
        }

        else if (step.type === 'generate_image') {
          const activeP = imagePersona(await ensurePersona(), step.params);

          if (memoryFaceImage && step.params.usePersona !== false && activeP.identityLock !== false) {
            addLocalLog(`🧠 [Memory System]: Syncing reference face photo for visual generation.`);
            activeP.referenceImage = memoryFaceImage;
          }

          let modelId = step.params.modelId || automatic('image',readMode(),false);
          addLocalLog(`Chosen Model ID: ${modelId}`, true, true);
          addLocalLog(`⏳ Spinning up visual generation pipeline...`);
          addLocalLog(`📝 Prompt: "${step.params.prompt}"`);

          const modelCascade = [modelId];

          let result: any = null;
          let lastError: any = null;

          for (const currentModel of modelCascade) {
            try {
              if (activeP.identityLock !== false) {
                const generated = await requestPersonaMediaJob({type:'image',persona:activeP,prompt:step.params.prompt,imageModelId:currentModel,aspectRatio:step.params.aspectRatio || '1:1',strictFidelity:true});
                result = {imageUrl:generated.url,model:generated.model,promptUsed:generated.promptUsed};
              } else result = await generateImage({
                persona: activeP,
                modelId: currentModel,
                environment: step.params.environment,
                outfitStyle: step.params.outfit,
                framing: step.params.framing,
                prompt: step.params.prompt,
                isChatContext: true,
                chatPrompt: step.params.prompt,
                preservePromptVerbatim: true,
                identityLock: activeP.identityLock !== false && Boolean(activeP.referenceImage || activeP.avatar),
                aspectRatio: step.params.aspectRatio || '1:1',
                resolution: 'standard',
                count: 1
              });
              if (result) break;
            } catch (err: any) {
              lastError = err;
              addLocalLog(`⚠️ [Self-Correction] Model ${currentModel} failed (${err?.message || 'Error'}). Cascading to next fallback...`);
            }
          }

          if (!result) {
            throw new Error(`Image generation failed: ${lastError?.message || 'Unknown'}`);
          }

          const imageUrl = requireOutput(Array.isArray(result) ? result[0]?.imageUrl : result.imageUrl, 'Image generation');
          if (imageUrl === activeP.referenceImage || imageUrl === activeP.avatar) throw new Error('The provider returned the reference image unchanged. No new image was confirmed.');
          const promptUsed = Array.isArray(result) ? result[0].promptUsed : result.promptUsed;
          const resolvedModel = Array.isArray(result) ? result[0].model : result.model;

          const imgPayload = {
            id: 'img-' + Math.random().toString(36).substring(2, 9),
            url: imageUrl,
            prompt: promptUsed,
            timestamp: Date.now(),
            environment: step.params.environment,
            outfit: step.params.outfit,
            framing: step.params.framing,
            isFavorite: true,
            model: resolvedModel,
            mediaType: 'image' as const
          };

          const savedImage = await api.images.create(createdPersonaId, imgPayload);
          addLocalLog(`✅ Visual asset generated & saved to library.`);

          // Creating an asset never changes the persona's saved identity or avatar.

          updateStepStatus(i, 'success', requireOutput(savedImage.url, 'Saved image'));
        }

        else if (step.type === 'generate_video') {
          const activeP = await ensurePersona();

          // Check if continuity frame requested from previous step
          let finalSourceImage = activeP.avatar || null;
          if (step.params.sourceImageFromStepIndex !== undefined) {
            const prevIdx = step.params.sourceImageFromStepIndex;
            const prevStep = stepsList[prevIdx];
            if (prevStep && prevStep.status === 'success' && prevStep.resultUrl) {
              addLocalLog(`🧠 [Continuity Lock]: Extracting last frame of Step ${prevIdx + 1} to prevent identity drift...`);
              try {
                const lastFrameB64 = await extractLastFrameFromVideo(prevStep.resultUrl);
                finalSourceImage = lastFrameB64;
                addLocalLog(`✅ Frame continuity locked. Applying frame as sequential starting source.`);
              } catch (frameErr) {
                addLocalLog(`⚠️ Last frame extraction failed. Falling back to default avatar.`);
              }
            }
          }

          // Scan for uploaded reference video in history if not explicitly provided
          let finalSourceVideo = step.params.sourceVideo || null;
          if (!finalSourceVideo && memoryVideo) {
            finalSourceVideo = memoryVideo;
            addLocalLog(`🧠 [Memory System]: Applying uploaded reference video from conversation history for editing.`);
          }

          let modelId = step.params.modelId || DEFAULT_VIDEO_MODEL_ID;
          if (finalSourceVideo && !modelId.startsWith('wavespeed-v2v:')) {
            modelId = 'wavespeed-v2v:wavespeed-ai/wan-2.2-v2v-720p';
          }

          addLocalLog(`Chosen Video Model: ${modelId}`, true, true);
          addLocalLog(`⏳ Generating video segment...`);
          addLocalLog(`📝 Motion Prompt: "${step.params.prompt}"`);

          let result;
          try {
            result = await api.images.generateVideo({
              personaClientId: createdPersonaId,
              prompt: step.params.prompt,
              modelId,
              strength: step.params.strength || 0.6,
              sourceImage: finalSourceVideo ? undefined : finalSourceImage,
              sourceVideo: finalSourceVideo || undefined
            });
          } catch (firstErr: any) {
            if(finalSourceVideo)throw firstErr;
            addLocalLog(`⚠️ Video model ${modelId} failed. Fallback triggered.`);
            result = await api.images.generateVideo({
              personaClientId: createdPersonaId,
              prompt: step.params.prompt,
              modelId: 'google:veo-omni',
              strength: 0.6,
              sourceImage: finalSourceVideo ? undefined : finalSourceImage,
              sourceVideo: finalSourceVideo || undefined
            });
          }

          const videoPayload = {
            id: 'video-' + Math.random().toString(36).substring(2, 9),
            url: requireOutput(result.videoUrl, 'Video generation'),
            prompt: step.params.prompt,
            timestamp: Date.now(),
            isFavorite: true,
            model: modelId,
            mediaType: 'video' as const
          };

          await api.images.create(createdPersonaId, videoPayload);
          addLocalLog(`✅ Video segment successfully generated & saved to library.`);
          updateStepStatus(i, 'success', result.videoUrl);
        }

        else if (step.type === 'stitch_video') {
          const indices = step.params.segmentIndices || [];
          addLocalLog(`⏳ Canvas Stitcher compiling video segments: [${indices.map((idx: number) => idx + 1).join(', ')}]...`);
          
          try {
            const urlsToStitch = indices.map((idx: number) => {
              const segStep = stepsList[idx];
              if (!segStep || segStep.status !== 'success' || !segStep.resultUrl) {
                throw new Error(`Video segment step ${idx + 1} did not generate successfully.`);
              }
              return segStep.resultUrl;
            });

            const stitchedMovieUrl = await stitchVideoSegments(urlsToStitch, segmentSettings);
            addLocalLog(`✅ Stitching successfully completed! Output blob packaged.`);
            updateStepStatus(i, 'success', stitchedMovieUrl);
          } catch (stitchErr: any) {
            addLocalLog(`❌ Stitching failed: ${stitchErr.message}`);
            updateStepStatus(i, 'error');
            throw stitchErr;
          }
        }

        else if (step.type === 'generate_voice') {
          if (!createdPersona) {
            createdPersona = personas.find(p => p.id === effectiveSelectedPersonaId && p.id !== 'empty') || null;
            if (!createdPersona || createdPersona.id === 'empty') throw new Error('No active persona detected.');
            createdPersonaId = createdPersona.id;
          }

          const engine = step.params.engine || (planGrokId && (!step.params.voiceId || step.params.voiceId === planGrokId) ? 'grok-tts' : 'gemini');
          const voiceId = step.params.voiceId || (engine === 'grok-tts' ? planGrokId : 'Aoede');
          if (!voiceId) throw new Error('Choose a Grok voice before generating speech.');
          addLocalLog(`Chosen Voice: ${voiceId} (${engine})`, true, true);
          addLocalLog(`⏳ Synthesizing voice script narration...`);

          const response = await authFetch('/api/generate-speech', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: step.params.text,
              voiceId,
              engine,
              voiceName: voiceId
            })
          });

          if (!response.ok) {
            throw new Error('Speech synthesis failed');
          }

          const data = await response.json();
          addLocalLog(`✅ Audio narration generated successfully.`);
          updateStepStatus(i, 'success', requireOutput(data.audioUrl, 'Speech'));
        }

        else if (step.type === 'generate_3d') {
          if (!createdPersona) {
            createdPersona = personas.find(p => p.id === effectiveSelectedPersonaId && p.id !== 'empty') || null;
            if (!createdPersona || createdPersona.id === 'empty') throw new Error('No active persona detected.');
            createdPersonaId = createdPersona.id;
          }

          const modelId = step.params.modelId || 'wavespeed-3d:tripo3d/tripo-v2.0';
          const srcImg = step.params.sourceImage || createdPersona.avatar || undefined;
          addLocalLog(`Chosen 3D Model: ${modelId}`, true, true);
          addLocalLog(`⏳ Synthesizing 3D GLB asset mesh...`);

          const res = await authFetch('/api/generate-3d', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: step.params.prompt || 'High quality 3D asset mesh',
              modelId,
              sourceImage: srcImg
            })
          });

          const data = await res.json();
          if (!res.ok) throw new Error(data.error || '3D generation failed');

          const payload = {
            id: '3d-' + Math.random().toString(36).substring(2, 9),
            url: requireOutput(data.modelUrl, '3D generation'),
            prompt: step.params.prompt || '3D Asset Mesh',
            timestamp: Date.now(),
            model: data.model || modelId,
            mediaType: '3d' as const
          };

          await api.images.create(createdPersonaId, payload);
          addLocalLog(`✅ 3D GLB mesh asset generated & saved to library.`);
          updateStepStatus(i, 'success', data.modelUrl);
        }

        else if (step.type === 'generate_talking_head') {
          if (!createdPersona) {
            createdPersona = personas.find(p => p.id === effectiveSelectedPersonaId && p.id !== 'empty') || null;
            if (!createdPersona || createdPersona.id === 'empty') throw new Error('No active persona detected.');
            createdPersonaId = createdPersona.id;
          }

          let avatarImg = step.params.image || createdPersona.avatar || createdPersona.referenceImage;
          const sourceIndex = step.params.sourceImageFromStepIndex;
          if (sourceIndex !== undefined) {
            const source = Number.isInteger(sourceIndex) && sourceIndex >= 0 && sourceIndex < i ? stepsList[sourceIndex] : undefined;
            if (!source?.resultUrl || source.status !== 'success' || !['generate_image', 'edit_image'].includes(source.type))
              throw new Error('The selected talking-head portrait is not ready.');
            avatarImg = source.resultUrl;
          } else if (!step.params.image) {
            const source = stepsList.slice(0, i).find(previous =>
              previous.status === 'success' && previous.resultUrl && ['generate_image', 'edit_image'].includes(previous.type));
            if (source?.resultUrl) avatarImg = source.resultUrl;
          }

          if (!avatarImg) throw new Error('Avatar image is required for talking head video.');

          addLocalLog(`⏳ Synthesizing Talking Avatar lip-sync video...`);

          const data = await talkingAvatarJob(createdPersonaId, {
            script: step.params.text,
            portraitImage: avatarImg,
            ...(planGrokId && (!step.params.voiceId || step.params.voiceId === planGrokId)
              ? {audioUrl:await grokSpeech(planGrokId,step.params.text)}
              : {voiceName:step.params.voiceId || clonedVoiceId || 'Aoede'}),
            model: step.params.model || 'wavespeed-ai/ai-talking-photos',
          });

          const payload = {
            id: 'talk-' + Math.random().toString(36).substring(2, 9),
            url: data.videoUrl,
            prompt: step.params.text,
            timestamp: Date.now(),
            model: 'InfiniteTalk Avatar',
            mediaType: 'video' as const
          };

          await api.images.create(createdPersonaId, payload);
          addLocalLog(`✅ Talking Avatar video created & saved to library.`);
          updateStepStatus(i, 'success', data.videoUrl);
        }

        else if (step.type === 'clone_voice') {
          addLocalLog(`🎙️ Initializing Voice Cloning engine...`);
          let audioDataUrl = memoryVideo || memoryFaceImage || null;
          for (let mIdx = messages.length - 1; mIdx >= 0; mIdx--) {
            const msgHistoryItem = messages[mIdx];
            if (msgHistoryItem.attachments && msgHistoryItem.attachments.length > 0) {
              const mediaAtt = msgHistoryItem.attachments.find(a => a.mimeType.startsWith('audio/') || a.mimeType.startsWith('video/'));
              if (mediaAtt) {
                audioDataUrl = mediaAtt.dataUrl;
                break;
              }
            }
          }

          const engine = step.params.engine || 'omnivoice';
          const voiceName = step.params.voiceName || 'Cloned Voice Sample';
          addLocalLog(`⏳ Extracting audio features & cloning voice via ${engine}...`);

          let clonedId = '';
          if (engine === 'grok-tts' || engine === 'grok') {
            // Require an explicit file or saved voice. Never enroll a past chat attachment automatically.
            clonedId = await requestPlanVoice(String(voiceName).slice(0,80));
            planGrokId = clonedId;
          } else {
            if (!audioDataUrl) throw new Error('Attach a voice recording before cloning a voice.');
            try {
              const res = await authFetch('/api/clone-voice', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  audio: audioDataUrl,
                  name: voiceName,
                  engine
                })
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'Voice cloning failed');
              clonedId = requireOutput(data.voiceId, 'Voice cloning');
            } catch (cloneErr) {
              throw cloneErr;
            }
          }

          if (clonedId !== planGrokId) setClonedVoiceId(clonedId);
          emitSubAgentLog('copywriter', `Voice cloned (${engine}). Voice ID: ${clonedId}`);
          addLocalLog(`✅ Voice successfully cloned! Voice ID: ${clonedId}`);
          updateStepStatus(i, 'success', clonedId);
        }

        else if (step.type === 'storyboard_sequence') {
          if (!createdPersona) {
            createdPersona = personas.find(p => p.id === effectiveSelectedPersonaId && p.id !== 'empty') || null;
            if (!createdPersona || createdPersona.id === 'empty') throw new Error('No active persona detected.');
            createdPersonaId = createdPersona.id;
          }

          const scenes = step.params.scenes || [];
          addLocalLog(`⏳ Storyboard Auto-Stitcher compiling ${scenes.length} multi-scene clips...`);
          emitSubAgentLog('visual', `Generating & stitching ${scenes.length} storyboard clips into 1-minute video...`);

          const generatedVideoUrls: string[] = [];

          for (let sIdx = 0; sIdx < scenes.length; sIdx++) {
            const sc = scenes[sIdx];
            addLocalLog(`🎬 Scene ${sIdx + 1}/${scenes.length} [${sc.type}]: "${sc.title}"...`);

            if (sc.type === 'talking_avatar') {
              const data = await talkingAvatarJob(createdPersonaId, {
                script: sc.text || 'Hello world',
                portraitImage: createdPersona.avatar || createdPersona.referenceImage,
                ...(planGrokId ? {audioUrl:await grokSpeech(planGrokId,sc.text || 'Hello world')} : {voiceName:clonedVoiceId || 'Aoede'}),
                model: sc.modelId || 'wavespeed-ai/ai-talking-photos',
              });
              if (data.videoUrl) generatedVideoUrls.push(data.videoUrl);
            } else {
              const res = await api.images.generateVideo({
                personaClientId: createdPersonaId,
                prompt: sc.prompt || 'Cinematic motion shot of persona',
                modelId: sc.modelId || DEFAULT_VIDEO_MODEL_ID,
                sourceImage: createdPersona.avatar
              });
              const vidUrl = (res as any).videoUrl || (res as any).url;
              if (vidUrl) generatedVideoUrls.push(vidUrl);
            }
          }

          if (generatedVideoUrls.length > 0) {
            addLocalLog(`🎞️ Packaging ${generatedVideoUrls.length} video scenes into unified reel...`);
            const finalStitchedUrl = await stitchVideoSegments(generatedVideoUrls);

            const payload = {
              id: 'storyboard-' + Math.random().toString(36).substring(2, 9),
              url: finalStitchedUrl,
              prompt: `Storyboard (${step.params.topic || 'Multi-Scene'}): ${scenes.length} stitched scenes`,
              timestamp: Date.now(),
              model: 'Storyboard Multi-Model Stitcher',
              mediaType: 'video' as const
            };

            await api.images.create(createdPersonaId, payload);
            addLocalLog(`✅ Full Storyboard Video Reel completed & saved to Gallery Vault!`);
            updateStepStatus(i, 'success', finalStitchedUrl);
          }
        }

        else if (step.type === 'edit_image') {
          const activeP = await ensurePersona();

          const editType = step.params.editType || (step.params.prompt ? 'custom edit' : 'upscale');
          const explicitSource = step.params.sourceImage;
          const srcImg = explicitSource && explicitSource !== 'previous_result' ? explicitSource : previousImage([{execSteps:stepsList.slice(0,i)}]) || previousImage(messages) || memoryFaceImage;
          if (!srcImg) throw new Error('Source image is required for image editing.');

          addLocalLog(`⏳ Executing AI Tool edit: ${editType}...`);

          let editedUrl = '';
          if (editType === 'bg-remover') {
            editedUrl=(await removeBackground(srcImg)).imageUrl;
          } else if (editType === 'face-swap') {
            editedUrl=(await faceSwap(srcImg,step.params.secondImage||srcImg)).imageUrl;
          } else if (editType === 'virtual-tryon') {
            editedUrl=(await virtualTryOn(srcImg,step.params.secondImage||srcImg)).imageUrl;
          } else {
            const chosenEditModel = step.params.modelId || automatic('edit',readMode());
            const data = await editImageJob(
              activeP.id,
              srcImg,
              step.params.prompt || 'Enhance image details',
              chosenEditModel,
              undefined,
              undefined,
              step.params.aspectRatio,
            );
            editedUrl = data.imageUrl;
          }

          const payload = {
            id: 'edit-' + Math.random().toString(36).substring(2, 9),
            url: editedUrl,
            prompt: `Edit (${editType}): ${step.params.prompt || 'Enhanced'}`,
            timestamp: Date.now(),
            model: `AI Tool (${editType})`,
            mediaType: 'image' as const
          };

          requireOutput(editedUrl, 'Image editing');
          if (editedUrl === srcImg) throw new Error('The edit returned the original image unchanged.');
          const savedEdit = await api.images.create(createdPersonaId, payload);
          addLocalLog(`✅ AI Tool edit (${editType}) completed & saved to library.`);
          updateStepStatus(i, 'success', requireOutput(savedEdit.url, 'Saved edit'), srcImg);
        }

        else if (step.type === 'log_revenue') {
          if (!createdPersona) {
            createdPersona = personas.find(p => p.id === effectiveSelectedPersonaId && p.id !== 'empty') || null;
            if (!createdPersona || createdPersona.id === 'empty') throw new Error('No active persona detected.');
            createdPersonaId = createdPersona.id;
          }

          const amount = Number(step.params.amount) || 0;
          addLocalLog(`⏳ Logging revenue: $${amount} from ${step.params.source} on ${step.params.platform}...`);

          await api.revenue.create({
            id: 'rev-' + Math.random().toString(36).substring(2, 9),
            date: new Date().toISOString().split('T')[0],
            amount,
            source: step.params.source || 'Subscriptions',
            platform: step.params.platform || 'OnlyFans',
            personaId: createdPersonaId,
            notes: step.params.notes || 'Logged via Auto-Pilot Agent'
          });

          addLocalLog(`✅ Financial transaction logged successfully.`);
          updateStepStatus(i, 'success');
        }

        executionReport.push({ index: i, type: step.type, status: 'success' });
      }

      addLocalLog('All requested steps completed.');
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, status: 'done' } : m));
      toast.success('Agent completed all tasks successfully!');
      
    } catch (err: any) {
      const failureMessage = err.message || 'Workflow execution halted.';
      setMessages(prev => prev.map(m => m.id === messageId ? {...m,status:'clarifying'} : m));
      const failedStep = stepsList[activeStepIndex];
      executionReport.push({
        index: activeStepIndex,
        type: failedStep?.type || 'unknown',
        status: 'error',
        error: failureMessage,
      });
      addLocalLog(`❌ Error: ${failureMessage}`);
      setMessages(prev => prev.map(m => {
        if (m.id === messageId && m.execSteps) {
          const updated = m.execSteps.map(s => s.status === 'running' ? { ...s, status: 'error' as const } : s);
          return { ...m, execSteps: updated };
        }
        return m;
      }));
      toast.error('Workflow failed. Super Agent is reviewing the result.');

      if (!targetMsg.replanDepth) {
        try {
          let authHeader: Record<string, string> = {};
          try {
            const { supabase } = await import('../lib/supabase');
            const sessionRes = await supabase.auth.getSession();
            const token = sessionRes?.data?.session?.access_token;
            if (token) authHeader = { Authorization: `Bearer ${token}` };
          } catch (_) {}

          const originalUserMessage = [...messages].reverse().find(message => message.role === 'user');
          const recoveryPrompt = `The previous studio workflow failed. Review the execution report and create a corrected plan containing only the failed and unfinished work. Do not repeat successful steps. Execution report: ${JSON.stringify(executionReport)}`;
          const recoveryResponse = await authFetch('/api/agent/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeader },
            body: JSON.stringify({
              messages: [
                ...(originalUserMessage ? [{ role: 'user', content: originalUserMessage.content }] : []),
                { role: 'model', content: targetMsg.content },
                { role: 'user', content: recoveryPrompt },
              ],
              allowNsfw,
              textPlanningModel: displayedPlanningModel || 'adaptive',
              researchMode: {
                deepResearch: false,
                socialResearch: false,
                webpageResearch: false,
              },
              activePersona: (effectiveSelectedPersonaId && effectiveSelectedPersonaId !== 'empty')
                ? personas.find(persona => persona.id === effectiveSelectedPersonaId)
                : undefined,
            }),
          });
          if (recoveryResponse.ok) {
            const recoveryData = await recoveryResponse.json();
            const recoverySteps = normalizeAgentSteps(recoveryData.suggestedSteps);
            if (recoverySteps.length > 0) {
              const recoveryMessage: Message = {
                id: `replan-${Date.now()}`,
                role: 'model',
                content: recoveryData.text || 'I reviewed the failure and prepared a corrected plan.',
                status: 'clarifying',
                suggestedSteps: recoverySteps,
                execSteps: recoverySteps.map(step => ({ ...step, status: 'pending' })),
                critiqueLogs: ['Execution feedback reviewed. Revised plan is waiting for approval.'],
                collaborationLogs: recoveryData.collaborationLogs,
                agentMode: recoveryData.agentMode,
                replanDepth: 1,
              };
              setMessages(prev => [...prev.slice(-99), recoveryMessage]);
              toast.success('A corrected plan is ready for review.');
            }
          }
        } catch (replanError) {
          console.warn('[Super Agent] Recovery planning failed:', replanError);
        }
      }
    } finally {
      runningPlans.current.delete(messageId);
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, isExecuting: false } : m));
    }
  };

  const getAnalyticsIndices = () => {
    if (!activeDraft?.createStep) return { cpm: 0, projection: 0, conversion: 0, growthIndex: 0 };
    const niche = (activeDraft.createStep.params.niche || '').toLowerCase();
    
    let cpm = 5.20;
    let projection = 2500;
    let conversion = 1.4;
    let growthIndex = 62;

    if (niche.includes('finance') || niche.includes('crypto')) {
      cpm = 18.50;
      projection = 7400;
      conversion = 2.1;
      growthIndex = 51;
    } else if (niche.includes('swimsuit') || niche.includes('lingerie') || niche.includes('onlyfans')) {
      cpm = 8.40;
      projection = 12000;
      conversion = 4.8;
      growthIndex = 92;
    } else if (niche.includes('gamer') || niche.includes('gaming')) {
      cpm = 3.10;
      projection = 4800;
      conversion = 1.1;
      growthIndex = 78;
    }

    return { cpm, projection, conversion, growthIndex };
  };

  const metrics = getAnalyticsIndices();

  return (
    <div inert={!!appSession} className="agent-workspace relative flex-1 flex h-full min-h-0 overflow-hidden bg-[var(--bg-base)]">
      {showApps && <StudioPicker review={steps=>{
        prepareApp(steps[0],workflowDescription(steps),nextInput?[localAttachment(nextInput)]:attachments,steps);
        if(!nextInput){setInputText('');setAttachments([]);}
        setNextInput(undefined);
        setShowApps(false);
      }} close={()=>{setShowApps(false);setNextInput(undefined);}} open={openApp} prompt={nextInput?'':inputText} fileCount={nextInput?1:attachments.length}/>}
      {appSession && <StudioPanel key={appSession.id} session={appSession} renderStudio={renderAppScreen} close={()=>{activeLaunch.current='';setAppSession(undefined);}}/>}
      {ideaLibraryOpen && <section aria-label="Project idea library" className="absolute inset-0 z-50 flex flex-col bg-[#121214] p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-zinc-100">Project idea library</h2>
          <button type="button" aria-label="Close idea library" onClick={() => setIdeaLibraryOpen(false)} className="min-h-11 min-w-11 text-2xl text-zinc-300">×</button>
        </div>
        <p className="my-3 text-sm text-zinc-400">Feedback belongs to this project and helps shape future pitches. Remix uses your composer direction, if any. Build prepares a plan for review.</p>
        <label className="mb-3 text-sm text-zinc-300">Show <select value={ideaLibraryFilter} onChange={event => setIdeaLibraryFilter(event.target.value)} className="ml-2 min-h-11 rounded-lg bg-[#252527] px-3">
          <option value="saved">Saved</option><option value="all">All feedback</option><option value="passed">Passed</option><option value="remixed">Remixed</option><option value="built">Build requested</option>
        </select></label>
        <div className="min-h-0 flex-1 overflow-y-auto text-sm text-zinc-300">
          <div className="grid gap-3 md:grid-cols-2">{ideaLibrary.filter(entry => ideaLibraryFilter === 'all' || (ideaLibraryFilter === 'saved' ? entry.saved : entry.status === ideaLibraryFilter)).map(entry => renderIdeaCard(entry.idea))}</div>
          {!ideaLibrary.some(entry => ideaLibraryFilter === 'all' || (ideaLibraryFilter === 'saved' ? entry.saved : entry.status === ideaLibraryFilter)) && <p className="py-6">No ideas here yet. Save or pass on a pitch in chat to start.</p>}
        </div>
      </section>}
      {agentPhoto.editing && <AgentPhotoDialog key={agentPhoto.owner} {...agentPhoto} />}

      {/* Hidden file input for face swapping */}
      <input
        type="file"
        ref={swapFileInputRef}
        accept="image/*"
        onChange={handleSwapFileSelected}
        className="hidden"
      />

      {/* LEFT COLUMN: Agent Conversational Console (Expanded) */}
      <div className="flex-1 flex flex-col h-full border-r border-white/5 relative min-w-0">
        {/* Draft Room header */}
        <div className="agent-header flex-none flex flex-wrap items-center justify-between border-b border-[#E7C477]/10 bg-[#121214] px-4 py-3 sm:px-6 gap-3 select-none">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <AgentPhotoThumbnail photo={agentPhoto.photo} edit={agentPhoto.edit} />
            <h1 className="text-xl md:text-2xl font-serif text-[#F5F1E8] tracking-tight">
              Super Agent
            </h1>
            <button type="button" disabled={isSending||pendingDocumentUploads>0} onClick={()=>setShowApps(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-200/30 bg-amber-200/10 px-3 py-2 text-sm font-semibold text-amber-200 disabled:opacity-50" aria-label="Studio apps">
              <Grid2x2 size={16}/>Apps
            </button>
            <WorkflowHistory runs={flows} persona={flowPersona} useFile={file=>{setNextInput(file);setShowApps(true);}}/>
            <button type="button" disabled={isSending||isLiveVoiceCallActive||!!attachments.length} onClick={()=>openApp({appId:'channels',prompt:inputText})} className="rounded-xl px-2 py-2 text-xs font-medium text-zinc-300 hover:bg-white/5 disabled:opacity-50">Channel mode</button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="super-agent-project">Project</label>
              <select id="super-agent-project" aria-label="Super Agent project" disabled={isSending || isLiveVoiceCallActive || isStudioLoading || isCloningVoice || messages.some(m=>(m.isExecuting && !m.backgroundRunId) || m.execSteps?.some(s=>s.isActionLoading)) || historySaving || historySaveFailed} value={projectId} onChange={e=>onProjectChange(e.target.value)} className="max-w-44 rounded-xl border border-white/10 bg-[#1C1C20] px-3 py-2 text-xs font-semibold text-zinc-200 sm:max-w-56">
                {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            <button type="button" aria-label="New chat" onClick={()=>onCreateProject(`Chat ${projects.length}`)} disabled={isSending || isLiveVoiceCallActive || isStudioLoading || isCloningVoice || messages.some(m=>(m.isExecuting && !m.backgroundRunId) || m.execSteps?.some(s=>s.isActionLoading)) || historySaving || historySaveFailed} className="flex items-center gap-1 rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-300 hover:border-[#E7C477]/30 hover:text-[#F2D58D] disabled:opacity-40"><Plus size={13} /> New</button>
            <button type="button" aria-expanded={ideaLibraryOpen} onClick={() => setIdeaLibraryOpen(value => !value)} className="min-h-11 rounded-xl border border-white/10 px-3 text-xs font-semibold text-zinc-300">Idea library ({ideaLibrary.length})</button>
            <span role="status" className="text-xs text-zinc-400">{historySaveFailed ? 'History not saved' : historySaving ? 'Saving history…' : ''}</span>
          </div>

          {/* Advanced controls stay available without competing with the brief. */}
          <details ref={controlsRef} className="group relative z-40 ml-auto" onKeyDown={event => {
            if (event.key === 'Escape' && !event.defaultPrevented && controlsRef.current?.contains(event.target as Node)) {
              event.preventDefault();
              event.stopPropagation();
              closeControls();
            }
          }}>
            <summary ref={controlsTriggerRef} className="flex cursor-pointer list-none items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:border-[#E7C477]/30 hover:text-[#F2D58D]">
              <Sliders size={14} /> Controls
            </summary>
            <div className="absolute right-0 top-full mt-2 max-h-[min(640px,70dvh)] overflow-y-auto overscroll-contain custom-scrollbar flex w-[min(92vw,470px)] flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#1C1C20]/98 p-3 shadow-2xl backdrop-blur-xl">
            <div className="sticky top-0 z-10 flex w-full justify-end rounded-lg bg-[#1C1C20]">
              <button type="button" aria-label="Close controls" onClick={closeControls} className="grid h-11 w-11 place-items-center rounded-lg text-zinc-300 hover:bg-white/10 hover:text-white">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <details open className="w-full rounded-xl border border-white/10 bg-black/15">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm font-semibold text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E7C477]"><Sliders size={14} className="text-[#E7C477]"/>Task behavior</summary>
              <div className="space-y-3 border-t border-white/10 p-3">
                <div className="flex flex-wrap gap-2">
            {/* Approval Queue Toggle */}
            <button
              onClick={() => setAutoApprove(!autoApprove)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold tracking-wide border transition-all flex items-center gap-1.5 cursor-pointer ${
                autoApprove
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-white/5 text-zinc-300 border-white/10 hover:border-white/20 hover:bg-white/10'
              }`}
              title="Review plans before running, or run requested tasks automatically"
            >
              <span>{autoApprove ? 'Run automatically' : 'Review required'}</span>
            </button>

            {/* Uncensored NSFW Toggle */}
            <button
              onClick={() => {
                const next = !allowNsfw;
                updateMode({adult:next});
                toast(next ? 'Adult mode selected. Provider rules still apply.' : '🛡️ Standard Safe Mode Active');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold tracking-wide border transition-all flex items-center gap-1.5 cursor-pointer ${
                allowNsfw
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-md shadow-amber-500/10'
                  : 'bg-white/5 text-zinc-300 border-white/10 hover:border-white/20 hover:bg-white/10'
              }`}
              title="When ON, Adaptive Agent prefers available refusal-reduced text models and the studio's uncensored media routes"
            >
              <Flame size={13} className={allowNsfw ? 'text-amber-400' : 'text-zinc-400'} />
              <span>{allowNsfw ? 'Adult mode' : 'Standard mode'}</span>
            </button>

                </div>
            <label className="flex min-h-11 items-center gap-2 text-sm text-zinc-200">
              <input type="checkbox" checked={productionPresetsEnabled} onChange={event => {
                setProductionPresetsEnabled(event.target.checked);
                accountLocalStorage.setItem(presetPreferenceKey, String(event.target.checked));
              }} />
              Suggest saved shot presets
            </label>
            <AgentCreatorProfile profile={creatorProject.profile} presets={creatorProject.presets} onSave={saveCreatorProject} />
            <label className="block text-xs text-zinc-300">Text planning model
              <CompanyModelSelect aria-label="Text planning model" items={planningChoices} value={displayedPlanningModel} onChange={e => {
                setPlanningModel(e.target.value);
                accountLocalStorage.setItem('agent_planning_model', e.target.value);
              }} className="mt-2 w-full rounded-lg border border-white/15 bg-zinc-900 p-2 text-zinc-100" />
              <p className="mt-1 text-zinc-400" role="status">{planningCatalogError ? 'The model catalog could not load. Adaptive is still available.' :
                planningCatalog === null ? 'Loading models…' : planningCatalog.length === 0 ? 'No text models were returned by the configured providers.' :
                'Adaptive chooses a model for each request. This setting applies to text only.'}</p>
            </label>
              </div>
            </details>
            <details open className="w-full rounded-xl border border-white/10 bg-black/15">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm font-semibold text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E7C477]"><Mic size={14} className="text-[#E7C477]"/>Voice</summary>
              <div className="flex flex-col gap-3 border-t border-white/10 p-3">
            {/* LLM Engine Selector */}
            <div className="order-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <label className="mb-2 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-zinc-400" htmlFor="agent-voice-conversation-model">Voice conversation model</label>
              <CompanyModelSelect
                id="agent-voice-conversation-model"
                value={voiceLlmModel}
                onChange={(e) => {
                  const selected = e.target.value;
                  setVoiceLlmModel(selected);
                  if (!saveVoiceSetting('agent_voice_llm', selected)) { toast(temporaryVoiceNotice); return; }
                  const labels: Record<string, string> = {
                    adaptive: 'Cost-first agent ladder enabled — Luna starts, then Terra, Sol, and Astra only when quality requires it.',
                    'adaptive-fast': 'Adaptive Fast enabled — optimized for the lowest latency and cost.',
                    'adaptive-smart': 'Adaptive Smart enabled — balanced quality and cost.',
                    'adaptive-deep': 'Adaptive Deep enabled — stronger models and deeper reasoning.',
                    runware: 'Runware LLM route enabled.',
                    wiro: 'Wiro LLM route enabled with live capability discovery.',
                    atlas: 'Atlas Cloud LLM route enabled.',
                    wavespeed: 'WaveSpeed LLM route enabled.',
                    grok: '🚀 Switched to xAI Grok 2 (Cloud API)!',
                    venice: 'Switched to Venice Uncensored 1.2 (Cloud)',
                    deepseek: '🧠 Switched to DeepSeek R1 Reasoner (Cloud API)!',
                    qwen: '🔮 Switched to Qwen 2.5 72B (Cloud API)!',
                    gemini: '🤖 Switched to Gemini 2.5 Flash (Cloud API)!',
                    'ollama:deepseek-r1': '🦙 Switched to DeepSeek R1 (Local Mac GPU - Free)!',
                    'ollama:qwen2.5:14b': '🦙 Switched to Qwen 2.5 14B (Local Mac GPU - Free)!',
                    'ollama:qwen2.5:32b': '🔮 Switched to Qwen 2.5 32B (Local Mac GPU - Free)!',
                    'ollama:dolphin-llama3': '🐬 Switched to Dolphin Llama 3 (Local Uncensored - Free)!',
                    'ollama:dolphin-mistral': '🐬 Switched to Dolphin Mistral (Local Uncensored - Free)!',
                    'ollama:gemma2:27b': '💎 Switched to Gemma 2 27B (Local Mac GPU - Free)!',
                    'ollama:llama3.2': '🦙 Switched to Llama 3.2 (Local Mac GPU - Free)!',
                    'ollama:llama3.3': '🦙 Switched to Llama 3.3 (Local Mac GPU - Free)!',
                    ollama: '🦙 Switched to Ollama Local Auto (Free / 100% Private)!'
                  };
                  toast.success(labels[selected] || `Switched to ${selected}`);
                }}
                className="w-full rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-xs font-bold text-[#F2D58D] outline-none cursor-pointer"
                title="Select Conversational Intelligence LLM Engine for Super Agent & Voice Call"
              >
                <optgroup label="ADAPTIVE AGENT">
                  <option value="adaptive" className="bg-zinc-900 text-white">Cost-first ladder — Luna → Terra → Sol → Astra</option>
                  <option value="adaptive-fast" className="bg-zinc-900 text-white">Adaptive Fast — Lowest latency / cost</option>
                  <option value="adaptive-smart" className="bg-zinc-900 text-white">Adaptive Smart — Balanced</option>
                  <option value="adaptive-deep" className="bg-zinc-900 text-white">Adaptive Deep — Maximum reasoning</option>
                </optgroup>
                <optgroup label="PROVIDER ROUTES">
                  <option value="runware" className="bg-zinc-900 text-white">Runware — Open-model value</option>
                  <option value="wiro" className="bg-zinc-900 text-white">Wiro — Dynamic model catalog</option>
                  <option value="atlas" className="bg-zinc-900 text-white">Atlas Cloud</option>
                  <option value="wavespeed" className="bg-zinc-900 text-white">WaveSpeed LLM</option>
                </optgroup>
                <optgroup label="🦙 META LLAMA MODELS">
                  <option value="llama3.3" className="bg-zinc-900 text-white">🦙 Meta Llama 3.3 70B (Cloud API)</option>
                </optgroup>
                <optgroup label="☁️ CLOUD API ENGINES (HIGH-SPEED CLOUD GPU)">
                  <option value="qwen" className="bg-zinc-900 text-white">Qwen — Available reasoning route</option>
                  <option value="deepseek" className="bg-zinc-900 text-white">DeepSeek — Available reasoning route</option>
                  <option value="venice" className="bg-zinc-900 text-white">Venice Uncensored 1.2 (Cloud)</option>
                  <option value="grok" className="bg-zinc-900 text-white">xAI Grok — Current configured model</option>
                  <option value="gemini" className="bg-zinc-900 text-white">🤖 Gemini 2.5 Flash (Cloud API)</option>
                </optgroup>
              </CompanyModelSelect>
            </div>

            <button type="button" onClick={() => { closeControls(); agentPhoto.edit(); }}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm font-semibold text-zinc-200 hover:border-[#E7C477]/50">
              Super Agent avatar
              <span className="text-xs text-[#F2D58D]">{agentPhoto.custom ? 'Change photo' : 'Upload photo'}</span>
            </button>
            {/* Agent's Voice Button */}
            {clonedVoiceRef || sessionVoice ? (
              <div className="order-1 flex items-center gap-2 rounded-xl border border-[#E7C477]/35 bg-[#E7C477]/10 px-3 py-2.5 text-xs font-bold text-[#F2D58D] shadow-sm">
                <button
                  type="button"
                  onClick={handlePlayVoiceSample}
                  className={`w-6 h-6 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-md ${
                    isPlayingVoiceSample 
                      ? 'bg-amber-400 text-black animate-pulse ring-2 ring-amber-300'
                      : 'bg-amber-500/30 hover:bg-amber-400/50 text-amber-200 hover:text-white border border-amber-400/40'
                  }`}
                  title={isPlayingVoiceSample ? "Pause Voice Sample" : "Play Active Agent Voice Sample"}
                >
                  {isPlayingVoiceSample ? (
                    <Pause size={12} className="fill-current text-black" />
                  ) : (
                    <Play size={12} className="fill-current text-amber-200 ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsVoiceCloneModalOpen(true)}
                  className="hover:text-white flex items-center gap-1.5 cursor-pointer"
                  title="Configure Agent's Voice & Vocal Parameters"
                >
                  <Mic size={13} className="text-amber-400" />
                  <span>Choose or clone voice · {sessionVoice ? sessionVoice.name + ' (session)' : 'Active'}</span>
                </button>
                <button
                  type="button"
                  onClick={clearClonedVoice}
                  className="hover:text-white text-amber-400 p-0.5 rounded transition-all ml-1 cursor-pointer"
                  title="Remove cloned voice and return to default voice"
                >
                  <X size={12} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsVoiceCloneModalOpen(true)}
                className="order-1 flex w-full items-center justify-center gap-2 rounded-xl border border-[#E7C477]/35 bg-[#E7C477]/10 px-3 py-2.5 text-xs font-bold text-[#F2D58D] shadow-sm transition-all hover:bg-[#E7C477]/15"
                title="Open Voice Studio: Upload audio sample, select AI model & fine-tune vocal sliders"
              >
                <Mic size={13} className="text-amber-400" />
                <span>Choose or clone agent voice</span>
              </button>
            )}

            <details className="order-2 w-full rounded-xl border border-white/10 bg-white/[0.02] p-2 text-xs text-zinc-300">
              <summary className="cursor-pointer list-none font-semibold text-zinc-300">Call and microphone options</summary>
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-2">
                <button
                  type="button"
                  onClick={toggleListening}
                  disabled={isSending}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 font-semibold ${isListening ? 'border-rose-500/50 bg-rose-500/15 text-rose-300' : 'border-white/10 bg-white/5 text-zinc-300'}`}
                >
                  <Mic size={14} /> {isListening ? 'Stop dictation' : 'Dictate'}
                </button>
                {!walletCalls&&<><NativeVoiceCall superAgent agentFace={agentFace} callClone={callClone} showSpokenImageNotice openRequest={directCallRequest} personaId={effectiveSelectedPersonaId} disabled={isLiveVoiceCallActive} history={messages}
                  onMessage={receiveCallMessage}
                  onPlan={data=>setMessages(previous=>[...previous,{id:crypto.randomUUID(),role:'model',content:data.text||'Studio plan ready for review.',nativeVoicePlan:true,status:'clarifying',suggestedSteps:normalizeAgentSteps(data.suggestedSteps),execSteps:normalizeAgentSteps(data.suggestedSteps).map(step=>({...step,status:'pending' as const}))}])}/>
                <SpeechEnginePilot callClone={callClone} personaId={effectiveSelectedPersonaId} disabled={isLiveVoiceCallActive} history={messages} model={voiceLlmModel}
                  onMessage={receiveCallMessage}/>
              </>}</div>
            </details>

              </div>
            </details>
            <details className="w-full rounded-xl border border-white/10 bg-black/15">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm font-semibold text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E7C477]"><FileText size={14} className="text-[#E7C477]"/>Project memory</summary>
              <div className="space-y-3 border-t border-white/10 p-3">
            <label className="block text-xs text-zinc-300">Project brief
              <textarea aria-label="Project brief" value={workspaceBrief} onChange={e => {setWorkspaceBrief(e.target.value); accountLocalStorage.setItem(keys.brief,serializeProjectBrief(e.target.value));}} placeholder="Saved project facts, preferences and decisions. Edit to correct; clear to forget. Fictional scene details should be labeled." className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 p-2 text-sm" rows={3} />
              <span className="text-[11px] text-zinc-400">Saved for future conversations. You can edit it anytime.</span>
            </label>
            {/* Clear history */}
            <button
              type="button"
              onClick={() => void clearAllConversationHistory()}
              disabled={historySaving}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-zinc-400 transition-all hover:bg-white/10 hover:text-white disabled:cursor-wait disabled:opacity-50"
              title="Erase every saved Super Agent conversation"
            >
              {historySaving ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
              <span>Erase conversation history</span>
            </button>
              </div>
            </details>

            </div>
          </details>
        </div>

        {/* Sub-Agent Collaboration Terminal & Pending Approval Banner */}
        {(subAgentLogs.length > 0 || pendingApprovals.length > 0) && <div className="bg-black/25 border-b border-white/5 px-4 sm:px-6 py-2.5 space-y-2">
          {/* Sub-Agent Live Feed */}
          {subAgentLogs.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto text-[10px] no-scrollbar py-1">
              <span className="font-black text-[9px] uppercase tracking-wider text-amber-400 flex items-center gap-1 shrink-0">
                <Bot className="w-3.5 h-3.5" /> Sub-Agents:
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                  subAgentLogs[0].agent === 'visual' ? 'bg-amber-500/20 text-amber-300' :
                  subAgentLogs[0].agent === 'copywriter' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                }`}>
                  {subAgentLogs[0].agent === 'visual' ? '🎨 Visual Artist' : subAgentLogs[0].agent === 'copywriter' ? '✍️ Copywriter' : '💼 Business'}
                </span>
                <span className="text-zinc-300 truncate max-w-[400px]">"{subAgentLogs[0].message}"</span>
                <span className="text-zinc-500 text-[8px]">{subAgentLogs[0].timestamp}</span>
              </div>
            </div>
          )}

          {/* Pending Approval Drawer */}
          {pendingApprovals.length > 0 && (
            <div className="p-3 bg-gradient-to-r from-amber-500/10 via-amber-500/10 to-amber-500/10 border border-amber-500/30 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-400 animate-pulse" /> Pending Approval Queue ({pendingApprovals.length})
                </span>
                <span className="text-[9px] text-zinc-400">Human-in-the-Loop Review</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[140px] overflow-y-auto custom-scrollbar">
                {pendingApprovals.map((item) => (
                  <div key={item.id} className="p-2 bg-black/50 border border-white/10 rounded-lg flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {item.url && (
                        <img src={item.url} alt={item.title} className="w-8 h-8 rounded object-cover border border-white/10 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold text-white truncate">{item.title}</p>
                        <p className="text-[8px] uppercase tracking-wider text-amber-400 font-semibold">{item.type}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleApproveItem(item.id)}
                        className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-300 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1"
                        title="Approve & Publish to Vault/Planner"
                      >
                        <ThumbsUp className="w-3 h-3" /> Approve
                      </button>
                      <button
                        onClick={() => handleRejectItem(item.id)}
                        className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1"
                        title="Discard from queue"
                      >
                        <ThumbsDown className="w-3 h-3" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>}

        {/* Phone Call Overlay — shown during live voice calls */}
        {isLiveVoiceCallActive ? (
          <div style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'safe center',
            background: 'radial-gradient(ellipse at center, #1C1C20 0%, #0D0D0F 70%)',
            position: 'relative',
            overflowY: 'auto',
            gap: '16px', padding: '12px 16px 24px',
          }}>
            {/* CSS Keyframes for pulsing */}
            <style>{`
              @keyframes phoneCallPulse {
                0%, 100% { transform: scale(1); opacity: 0.7; }
                50% { transform: scale(1.15); opacity: 1; }
              }
              @keyframes phoneCallRipple {
                0% { transform: scale(0.8); opacity: 0.6; }
                100% { transform: scale(2.5); opacity: 0; }
              }
              @keyframes phoneCallGlow {
                0%, 100% { box-shadow: 0 0 30px rgba(231,196,119, 0.2); }
                50% { box-shadow: 0 0 60px rgba(231,196,119, 0.5); }
              }
            `}</style>

            {/* Agent Name */}
            <div style={{ textAlign: 'center', marginTop: 24 }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#fff', letterSpacing: 1 }}>Super Agent</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', marginTop: 4, fontWeight: 600 }}>
                {Math.floor(callDuration / 60).toString().padStart(2, '0')}:{(callDuration % 60).toString().padStart(2, '0')}
              </div>
            </div>

            {!cloningInCall && <>
            <div className="flex items-center gap-2">
              <CallAvatar callVideo={callVideo} speaking={isAgentSpeakingState} agent persona={agentFace} muted={callMicOff} onMute={toggleCallMic} callStatus={avatarCallStatus}
                output={()=>({playerOwner:liveVoiceAudioRef, player:liveVoiceAudioRef.current})} onInterrupt={stopAllAgentAudio} onEnd={stopLiveVoiceCall}/>
              {callMicOff && <button type="button" className="text-sm text-amber-200" onClick={toggleCallMic}>Unmute microphone</button>}
            </div>
            {/* Pulsing Circle Indicator */}
            <div style={{ position: 'relative', width: 160, height: 160, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {/* Ripple rings */}
              {(isUserSpeaking || isAgentSpeakingState) && (
                <>
                  <div style={{
                    position: 'absolute', width: 160, height: 160, borderRadius: '50%',
                    border: `2px solid ${isUserSpeaking ? 'rgba(34,197,94,0.4)' : 'rgba(231,196,119,0.4)'}`,
                    animation: 'phoneCallRipple 1.5s ease-out infinite',
                  }} />
                  <div style={{
                    position: 'absolute', width: 160, height: 160, borderRadius: '50%',
                    border: `2px solid ${isUserSpeaking ? 'rgba(34,197,94,0.3)' : 'rgba(231,196,119,0.3)'}`,
                    animation: 'phoneCallRipple 1.5s ease-out infinite 0.5s',
                  }} />
                </>
              )}
              {/* Main circle */}
              <div style={{
                width: 120, height: 120, borderRadius: '50%',
                background: isUserSpeaking
                  ? 'radial-gradient(circle, rgba(34,197,94,0.5) 0%, rgba(34,197,94,0.15) 70%)'
                  : isAgentSpeakingState
                    ? 'radial-gradient(circle, rgba(231,196,119,0.5) 0%, rgba(231,196,119,0.15) 70%)'
                    : 'radial-gradient(circle, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.02) 70%)',
                border: isUserSpeaking
                  ? '2px solid rgba(34,197,94,0.6)'
                  : isAgentSpeakingState
                    ? '2px solid rgba(231,196,119,0.6)'
                    : '2px solid rgba(255,255,255,0.1)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                animation: (isUserSpeaking || isAgentSpeakingState) ? 'phoneCallPulse 1.2s ease-in-out infinite' : 'none',
                transition: 'all 0.4s ease',
                boxShadow: isUserSpeaking
                  ? '0 0 40px rgba(34,197,94,0.3)'
                  : isAgentSpeakingState
                    ? '0 0 40px rgba(231,196,119,0.3)'
                    : '0 0 20px rgba(255,255,255,0.05)',
              }}>
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={isUserSpeaking ? '#22c55e' : isAgentSpeakingState ? '#E7C477' : 'rgba(255,255,255,0.3)'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {isAgentSpeakingState ? (
                    <>{/* Speaker icon */}
                      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                    </>
                  ) : (
                    <>{/* Mic icon */}
                      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                      <line x1="12" y1="19" x2="12" y2="23" />
                      <line x1="8" y1="23" x2="16" y2="23" />
                    </>
                  )}
                </svg>
              </div>
            </div>

            {/* Status Text */}
            <div role="status" style={{
              fontSize: 14, fontWeight: 700, letterSpacing: 1.5,
              color: isUserSpeaking ? '#22c55e' : isAgentSpeakingState ? '#E7C477' : 'rgba(255,255,255,0.35)',
              textTransform: 'uppercase',
            }}>
              {callInputStatus}
            </div>

            </>}
            <CallClonePanel clone={callClone} source="studio"/>
            {!cloningInCall && <>
            {!callMicOff && (captureReady || needsCallInput) && <div className="w-full max-w-sm text-center text-xs text-zinc-300">
              {studioVoiceState === 'idle' && captureReady && <p>Hands-free transcription sends each spoken turn to ElevenLabs. Credits may apply.</p>}
              <div className="mt-2 flex items-center justify-center gap-3">
                {captureReady && <button type="button" className="rounded-lg bg-white/10 px-3 py-2 text-sm" disabled={studioVoiceState === 'starting' || (studioVoiceState === 'idle' && isAgentSpeakingState)}
                  onClick={() => studioVoiceState === 'idle' ? void startStudioRecording() : toggleCallMic()}>
                  {studioVoiceState === 'starting' ? 'Starting…' : studioVoiceState === 'idle' ? 'Use hands-free transcription' : 'Turn off microphone'}
                </button>}
                {needsCallInput && studioVoiceState === 'idle' && <button type="button" className="text-sm text-amber-200 underline"
                  onClick={retryCallInput}>Retry microphone</button>}
              </div>
            </div>}
            {studioVoiceNotice && <p role="status" className="text-xs text-amber-200">{studioVoiceNotice}</p>}
            <form className="flex w-full max-w-sm gap-2" onSubmit={event => {
              event.preventDefault();
              const text = callInput.trim();
              if (!text) return;
              setCallInput('');
              voiceSenderRef.current(text);
            }}>
              <input aria-label="Message during Super Agent call" placeholder="Type a message…" value={callInput}
                onChange={event => setCallInput(event.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white" />
              <button type="submit" disabled={!callInput.trim()}
                className="rounded-xl bg-white/10 px-3 py-2 text-sm text-white disabled:opacity-40">Send</button>
            </form>
            {latestAppTurn && <div className="w-full max-w-md">{appCards(latestAppTurn)}</div>}
            <SpokenImageCallHelp draft={voiceImageDraft} quote={quoteSpokenImage} requireReferences={effectiveSelectedPersonaId !== 'empty'} dismiss={() => setVoiceImageDraft(null)} />
            {latestVoiceImage && <div role="status" className="w-full max-w-sm rounded-xl border border-white/10 p-3 text-sm text-zinc-200">
              <p>{latestVoiceImage.content}</p>
              {latestVoiceImage.spokenImage?.url && <img src={latestVoiceImage.spokenImage.url} alt="Image generated during this call" className="mt-2 mx-auto max-h-28 rounded object-contain" />}
            </div>}

            </>}
            {/* End Call Button */}
            <button
              type="button"
              aria-label="End Call"
              onClick={stopLiveVoiceCall}
              style={{
                width: 64, height: 64, flexShrink: 0, borderRadius: '50%',
                background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                border: 'none', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 4px 20px rgba(239,68,68,0.4)',
                transition: 'transform 0.2s, box-shadow 0.2s',
                marginTop: 16,
              }}
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.1)'; e.currentTarget.style.boxShadow = '0 6px 30px rgba(239,68,68,0.6)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = '0 4px 20px rgba(239,68,68,0.4)'; }}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91" />
                <line x1="23" y1="1" x2="1" y2="23" />
              </svg>
            </button>
          </div>
        ) : (
        /* Draft Room: the brief comes first; only the current exchange appears below it. */
        <div className="agent-console flex-1 min-h-0 flex flex-col p-3 sm:p-5 overflow-y-auto overscroll-contain">
          <div className="agent-draft-shell w-full max-w-5xl mx-auto flex-1 min-h-0 flex flex-col gap-3">

            {/* Keep the current exchange and plans the user can still act on. */}
            {currentExchangeMessages.length > 0 && (
            <div className="agent-messages order-1 flex-1 min-h-32 overflow-y-auto rounded-2xl border border-white/[0.07] bg-[#161618]/85 p-4 sm:p-5 space-y-5 custom-scrollbar">
                {currentExchangeMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} max-w-full`}
                  >
                    <span className="text-[9px] font-black text-zinc-400 uppercase tracking-wider mb-1 px-1">
                      {msg.role === 'model' ? '🤖 Agent' : '👤 You'}
                      {msg.role === 'model' && msg.agentMode && (
                        <details className="ml-2 inline-block text-xs font-normal normal-case text-zinc-400"><summary className="cursor-pointer">Run details</summary><span className="block py-2 text-amber-200">
                          {msg.agentMode.provider} · {msg.agentMode.model} · {msg.agentMode.effort}
                          {agentEscalationLabel(msg.agentMode.attemptCount)}
                          {msg.agentMode.research ? ' · research' : ''}
                          {agentCostLabel(msg.agentMode.costUsd)}
                        </span></details>
                      )}
                    </span>

                    <div className={`p-4 rounded-2xl relative overflow-hidden shadow-lg border text-xs sm:text-sm leading-relaxed ${
                      msg.role === 'user' 
                        ? 'bg-[#252527] border-white/10 text-zinc-100 rounded-tr-none'
                        : 'bg-white/5 border-white/10 text-zinc-100 rounded-tl-none'
                    }`}>
                      <div className="whitespace-pre-wrap">{msg.reelIdeas ? `My pick: ${msg.reelIdeas.ideas[msg.reelIdeas.pick]?.title}. ${msg.content}` : msg.content}</div>
                      {msg.callVoice && <button type="button" className="mt-2 rounded-lg bg-amber-200/10 px-3 py-2 text-xs text-amber-200" onClick={()=>void callClone.refresh(msg.id,msg.callVoice!)}>Check voice clone status</button>}
                      {msg.studioApps && appCards(msg)}
                      {msg.appResult && <p className="mt-3 whitespace-pre-wrap border-t border-white/10 pt-3">{msg.appResult}</p>}
                      {msg[originalFile] && <button type="button" className="mt-2 rounded-lg bg-amber-200/10 px-3 py-2 text-sm font-semibold text-amber-200" onClick={()=>{setNextInput(msg[originalFile]);setShowApps(true);}}>Use in another app</button>}
                      {msg.reelIdeas && <div className="mt-3 grid gap-3 sm:grid-cols-2" aria-label="Reel ideas">
                        {msg.reelIdeas.ideas.map((idea, index) => renderIdeaCard(idea, index === msg.reelIdeas?.pick))}
                      </div>}
                      {msg.generalTask && <AgentTaskResult task={msg.generalTask} busy={isSending} onContinue={() => void sendMessage('Continue the unfinished general task using the previous plan, results and attached documents. Complete the remaining work or explain exactly what is missing.', 'general-task')} />}
                      {msg.creativeReview && <details className="mt-3 text-xs text-zinc-400">
                        <summary className="min-h-8 cursor-pointer">{msg.creativeReview.status === 'reviewed' ? 'Critique & rewrite completed' : 'Critique unavailable · showing the original draft'}</summary>
                        <p className="mt-1">{msg.creativeReview.status === 'reviewed'
                          ? (msg.creativeReview.kind === 'ideas' ? 'Reviewed for audience fit, hook, payoff, repetition and production practicality. This is model judgment, not a prediction of performance.' : 'Reviewed for hook, payoff, dialogue, continuity and production practicality. Media capabilities and final quality still need verification.')
                          : 'The extra review did not return a usable result. Review this draft carefully before building.'}</p>
                        <p className="mt-1">Review: {msg.creativeReview.provider} · {msg.creativeReview.model}. One additional text request; its cost is not included in the planning cost above.
                          {typeof msg.creativeReview.promptTokens === 'number' ? ` Input tokens: ${msg.creativeReview.promptTokens}.` : ''}
                          {typeof msg.creativeReview.completionTokens === 'number' ? ` Output tokens: ${msg.creativeReview.completionTokens}.` : ''}</p>
                      </details>}
                      {msg.sources?.length ? <div className="mt-3 flex flex-wrap gap-2" aria-label="Research sources">{msg.sources.map(source => <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="rounded-lg border border-[#E7C477]/25 px-2 py-1 text-xs text-[#E7C477] underline">{source.title}</a>)}</div> : null}

                      {/* Attachments rendering */}
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-2.5 pt-2.5 border-t border-white/10">
                          {msg.attachments.map((att, idx) => (
                            <div key={idx} className="flex items-center gap-2 p-1.5 bg-black/40 border border-white/10 rounded-lg text-xs">
                              {att.dataUrl && att.mimeType.startsWith('image/') ? (
                                <img src={att.dataUrl} alt={att.name} className="w-6 h-6 rounded object-cover" />
                              ) : (
                                getAttachmentIcon(att.mimeType)
                              )}
                              <span className="max-w-[120px] truncate text-xs text-zinc-300">{att.name}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Simulated Multi-Agent Collaboration dialog inside Chat Bubble */}
                      {msg.role === 'model' && msg.collaborationLogs && msg.collaborationLogs.length > 0 && (
                        <div className="mt-4 p-4 bg-black/30 border border-white/5 rounded-xl space-y-3 shadow-inner">
                          <div className="flex items-center gap-1 text-[9px] font-black text-amber-400 uppercase tracking-widest pb-1 border-b border-white/5">
                            <Layers className="w-3.5 h-3.5 text-amber-400" /> Helper Agent Group Brainstorm
                          </div>
                          <div className="space-y-2.5">
                            {msg.collaborationLogs.map((cLog, cIdx) => (
                              <div key={cIdx} className="space-y-0.5 text-[11px]">
                                <span className={`font-black text-[9px] px-1.5 py-0.5 rounded uppercase tracking-wider ${
                                  cLog.agent.includes('Creative') ? 'bg-amber-500/20 text-amber-300' :
                                  cLog.agent.includes('Copywriter') ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-500/20 text-amber-300'
                                }`}>
                                  {cLog.agent}
                                </span>
                                <p className="text-zinc-300 italic pl-1 pt-0.5 font-medium leading-relaxed">"{cLog.message}"</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Human-in-the-Loop plan card */}
                      {msg.role === 'model' && msg.planCard && (
                        <div className="mt-4 p-4 bg-gradient-to-b from-amber-950/40 to-zinc-950/80 border border-amber-500/30 rounded-2xl space-y-3 shadow-xl">
                          <div className="flex items-center justify-between border-b border-amber-500/20 pb-2">
                            <div className="flex items-center gap-2">
                              <Sparkles className="w-4 h-4 text-amber-400 animate-pulse" />
                              <span className="font-extrabold text-xs text-amber-300 uppercase tracking-wider">{msg.planCard.title}</span>
                            </div>
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                              Approval Required
                            </span>
                          </div>

                          <div className="space-y-2">
                            {msg.planCard.steps.map((st, idx) => (
                              <div key={idx} className="flex items-center justify-between p-2 rounded-xl bg-white/5 border border-white/5 text-xs">
                                <span className="text-zinc-200 font-medium">{idx + 1}. {st.title}</span>
                                <span className="text-[10px] font-bold text-amber-400">{st.estimatedCost}</span>
                              </div>
                            ))}
                          </div>

                          <div className="flex items-center justify-between pt-2">
                            <span className="text-xs font-bold text-zinc-400">Total Est. Budget: <strong className="text-white">{msg.planCard.totalCost}</strong></span>
                            <button
                              onClick={() => {
                                toast.success('Plan approved! Agent initiating execution sequence...');
                                sendMessage('Approved! Please execute the plan now.');
                              }}
                              className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-white font-extrabold text-xs shadow-md shadow-amber-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve & Execute Plan</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Interactive Execution Pipeline Cards inside Chat Bubble */}
                      {msg.campaign && <AgentCampaignCard campaign={msg.campaign} steps={msg.execSteps || []} />}
                      {msg.role === 'model' && msg.execSteps && msg.execSteps.length > 0 && (
                        <div className="mt-4 p-4 bg-[#161618]/90 border border-amber-500/30 rounded-2xl space-y-4 shadow-2xl">
                          <div className="flex items-center justify-between border-b border-white/10 pb-2">
                            <div className="flex items-center gap-2">
                              <Cpu className="w-4 h-4 text-amber-400 animate-pulse" />
                              <span className="font-extrabold text-xs text-white uppercase tracking-wider">Task plan</span>
                            </div>
                            <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                              msg.status === 'done' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' :
                              msg.status === 'executing' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse' :
                              'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            }`}>
                              {msg.status === 'done' ? 'Completed' : msg.status === 'executing' ? 'Working' : msg.execSteps?.some(s => s.status === 'error') ? 'Needs attention' : 'Review plan'}
                            </span>
                          </div>

                          {msg.execSteps.some(s => s.status === 'error') && <p role="alert" className="text-xs text-amber-200">{msg.execLogs?.at(-1) || 'A step failed. Completed results are kept; unfinished work needs review.'}</p>}
                          <div className="space-y-3">
                            {msg.execSteps.map((step, sIdx) => {
                              const preset = step.params.productionPreset;
                              const patchShot = (update: (shot: typeof step) => typeof step) => setMessages(previous =>
                                previous.map(message => message.id !== msg.id ? message : {
                                  ...message, execSteps: message.execSteps?.map((shot, index) => index === sIdx ? update(shot) : shot),
                                }));
                              return (
                              <div key={sIdx} className="p-3 rounded-xl bg-white/5 border border-white/5 space-y-2">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                                      step.status === 'done' || step.status === 'success' ? 'bg-emerald-500 text-white' :
                                      step.status === 'executing' || step.status === 'running' ? 'bg-amber-500 text-white animate-spin' :
                                      'bg-white/10 text-zinc-400'
                                    }`}>
                                      {step.status === 'done' || step.status === 'success' ? <Check size={12} /> : sIdx + 1}
                                    </div>
                                    <span className="text-xs font-bold text-white capitalize">{String(step.type || 'task').replace(/_/g, ' ')}</span>
                                    {step.params.modelId === 'openai:gpt-image-2.6-sunburst' && <span className="text-xs text-zinc-400">GPT Image 2.6 Sunburst</span>}
                                    {typeof step.params.modelId === 'string' && /^wavespeed(?:-edit)?:bytedance\/seedream-v5\.0-pro(?:\/edit)?$/.test(step.params.modelId) && <span className="text-xs text-zinc-400">Seedream 5 Pro</span>}
                                  </div>
                                </div>

                                {!msg.backgroundRunId && !msg.isExecuting && step.status === 'pending' && isProductionShot(step) && <div className="space-y-2 text-xs text-zinc-300">
                                  <label className="block">Production preset
                                    <select aria-label={`Production preset for step ${sIdx + 1}`} value={preset?.id || ''} onChange={event => {
                                      const id = event.target.value;
                                      patchShot(shot => setProductionPreset(shot, id, creatorProject.presets));
                                    }} className="ml-2 rounded-lg border border-white/15 bg-zinc-900 px-2 py-1">
                                      <option value="">None</option>
                                      {creatorProject.presets.map(choice => <option key={choice.id} value={choice.id}>{choice.name}</option>)}
                                      {preset && !creatorProject.presets.some(choice => choice.id === preset.id) && <option value={preset.id}>{preset.name || preset.id} (saved with shot)</option>}
                                    </select>
                                  </label>
                                  {preset && (step.type === 'generate_talking_head' ? <div className="space-y-1">
                                    <p>Appearance and framing come from the source portrait.</p>
                                    <label className="block">Voice override
                                      <input value={step.params.voiceId || ''} placeholder={clonedVoiceId || 'Aoede'} maxLength={150} onChange={event => {
                                        const voiceId = event.target.value;
                                        patchShot(shot => ({ ...shot, params: { ...shot.params, voiceId } }));
                                      }} className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 p-2" />
                                    </label>
                                  </div> : <>
                                    <label className="block">Shot rules
                                      <textarea value={preset.rules} maxLength={2000} rows={3} onChange={event => {
                                        const rules = event.target.value;
                                        patchShot(shot => ({ ...shot, params: { ...shot.params, productionPreset: { ...preset, rules } } }));
                                      }} className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 p-2" />
                                    </label>
                                    <label className="block">Aspect ratio
                                      <select value={preset.aspectRatio} onChange={event => {
                                        const aspectRatio = event.target.value;
                                        patchShot(shot => ({ ...shot, params: { ...shot.params, productionPreset: { ...preset, aspectRatio } } }));
                                      }} className="ml-2 rounded-lg border border-white/15 bg-zinc-900 px-2 py-1">
                                        {[...new Set(['', '9:16', '1:1', '16:9', '4:5', '3:4', '2:3', preset.aspectRatio])].map(ratio => <option key={ratio} value={ratio}>{ratio || 'Use shot framing'}</option>)}
                                      </select>
                                    </label>
                                  </>)}
                                </div>}
                                {!msg.isExecuting && (step.status === 'pending' || step.status === 'error') && <textarea readOnly={Boolean(msg.backgroundRunId)} aria-label={`Instructions for step ${sIdx + 1}`} value={step.params.prompt || step.params.text || ''} onChange={e => setMessages(prev => prev.map(m => m.id === msg.id ? {...m,execSteps:m.execSteps?.map((s,index) => index === sIdx ? {...s,params:{...s.params,[s.type === 'generate_voice' ? 'text' : 'prompt']:e.target.value}} : s)} : m))} className="w-full rounded-lg border border-white/10 bg-black/20 p-2 text-xs text-zinc-200" rows={3} />}
                                {(step.resultVersions?.length || 0) > 1 && ['generate_image','edit_image'].includes(step.type) && <details className="text-xs text-zinc-300">
                                  <summary className="cursor-pointer py-2">Compare versions ({step.resultVersions!.length})</summary>
                                  <div className="grid grid-cols-2 gap-2">{step.resultVersions!.map((version,index)=><figure key={index} className="min-w-0 rounded-lg border border-white/10 p-2">
                                    <img src={version.url} alt={`Version ${index+1}`} className="h-40 w-full object-contain" />
                                    <figcaption className="mt-2 flex flex-wrap justify-between gap-2"><span>Version {index+1}</span><button type="button" onClick={()=>handleEditImageAction(version.url)} className="text-[#E7C477] underline">Edit this version</button></figcaption>
                                  </figure>)}</div>
                                </details>}
                                {step.quality && <p role="status" className="text-xs text-zinc-300">{step.quality.status==='checking'?'Checking this result against your request…':step.quality.status==='passed'?'Visual check passed.':step.quality.summary}</p>}
                                {step.resultUrl && !(sIdx === 0 && msg.backgroundStatus === 'paused' && firstShotNeedsApproval(msg.execSteps || [])) && (
                                  <div className="mt-2 rounded-xl overflow-hidden border border-white/10 bg-black/50">
                                    {step.type === 'generate_voice' ? <audio src={step.resultUrl} controls className="w-full" /> : step.type === 'generate_3d' ? <a href={step.resultUrl} target="_blank" rel="noreferrer">Open 3D asset</a> : step.type.includes('video') || step.type === 'generate_talking_head' || step.type === 'storyboard_sequence' ? (
                                      <video src={step.resultUrl} controls className="w-full max-h-64 object-contain" />
                                    ) : (
                                      <img src={step.resultUrl} alt="Result" className="w-full max-h-64 object-contain" />
                                    )}
                                  </div>
                                )}
                              </div>
                            ); })}
                          </div>
                          {msg.isExecuting && <button type="button" onClick={() => {if(msg.backgroundRunId){void backgroundAction(msg.backgroundRunId,'stop');}else{stoppedPlans.current.add(msg.id); toast('Stopping after the current step.');}}} className="text-xs text-zinc-300 underline">Stop after current step</button>}
                          {msg.backgroundRunId && <p role="status" className="text-sm text-zinc-300">{msg.backgroundStatus==='running'?'Running in background — you can close this page':msg.backgroundStatus==='paused'?(firstShotNeedsApproval(msg.execSteps || [])?'First shot ready for review':'Paused before the next step'):msg.backgroundStatus==='succeeded'?'Completed and saved in Library':'Needs attention'} · {msg.execSteps?.filter(s=>s.status==='success').length || 0} of {msg.execSteps?.length || 0} steps complete</p>}
                          {msg.backgroundRunId && <AgentAllowance id={msg.backgroundRunId} used={msg.backgroundUsedCredits||0} limit={msg.backgroundBudgetCredits} onSaved={syncBackgroundRun} />}
                          {msg.backgroundStatus==='failed' && <AgentRecovery key={msg.backgroundRunId} id={msg.backgroundRunId!} planningModel={planningModel} onRecovered={syncBackgroundRun} />}
                          {msg.backgroundStatus === 'paused' && (firstShotNeedsApproval(msg.execSteps || []) && msg.execSteps[0].jobId && msg.execSteps[0].resultUrl
                            ? <FirstShotReview key={msg.execSteps[0].jobId} runId={msg.backgroundRunId!}
                                takes={msg.execSteps[0].firstShotTakes ?? [{ jobId: msg.execSteps[0].jobId, url: msg.execSteps[0].resultUrl }]}
                                video={msg.execSteps[0].type === 'generate_video'} previousError={msg.backgroundRunError} onUpdated={syncBackgroundRun} />
                            : <button type="button" onClick={() => void backgroundAction(msg.backgroundRunId!, 'resume')}
                                className="min-h-11 rounded-lg border border-[#E7C477]/50 px-3 text-sm font-semibold text-[#E7C477]">Resume saved plan</button>)}
                          {backgroundError && msg.backgroundRunId && <p role="status" className="text-sm text-amber-200">{backgroundError}. Your saved plan may still be running.</p>}
                          {!msg.backgroundRunId && msg.execSteps && <p className="text-xs text-zinc-400">{supportsBackground(msg.execSteps)?'Runs in the background after approval.':'Keep this page open while this plan runs.'}</p>}
                          {msg.status === 'clarifying' && !msg.isExecuting && (supportsBackground(msg.execSteps || []) ? (
                            hasSavedPersonaForBackground
                              ? <AgentPlanApproval steps={productionStepsForExecution(msg.execSteps || [], clonedVoiceId)} onApprove={(approval,steps)=>void runPipeline(msg.id,msg,approval,steps)} />
                              : <p role="status" className="text-sm text-amber-200">Select a saved persona to run this plan. Your draft is saved.</p>
                          ) :
                            <button
                              type="button"
                              onClick={() => runPipeline(msg.id, msg)}
                              className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-xs font-extrabold text-amber-200 transition-colors hover:bg-amber-500/25"
                            >
                              <RefreshCw size={14} /> Approve & run plan
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              <div ref={messagesEndRef} />
            </div>
            )}

            <div className={`agent-draft-composer order-2 flex min-h-0 shrink-0 flex-col rounded-[24px] border border-[#E7C477]/30 bg-[#18181B] p-3 shadow-[0_18px_60px_rgba(0,0,0,0.35)] transition-colors focus-within:border-[#E7C477]/65 ${currentExchangeMessages.length && !composerExpanded ? "agent-composer-compact" : "sm:p-5"}`}>
            <div className="mb-2 flex flex-row items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-serif text-lg text-[#F5F1E8] sm:text-xl">
                  {interactionMode === 'plan' ? 'What should we explore?' : 'What should we make?'}
                </p>
                <p className={currentExchangeMessages.length ? "hidden" : "mt-1 text-xs leading-relaxed text-zinc-500"}>
                  {interactionMode === 'plan'
                    ? 'Brainstorm, compare approaches, or develop a detailed plan. Nothing will be created or run.'
                    : 'Describe the outcome. Super Agent will prepare the work and ask before costly steps.'}
                </p>
              </div>
              <div
                role="group"
                aria-label="Super Agent mode"
                className="flex shrink-0 rounded-xl border border-white/10 bg-black/25 p-1"
              >
                <button
                  type="button"
                  aria-pressed={interactionMode === 'plan'}
                  onClick={() => {
                    setInteractionMode('plan');
                    accountLocalStorage.setItem('super_agent_interaction_mode', 'plan');
                  }}
                  className={`flex min-w-24 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${interactionMode === 'plan' ? 'bg-[#E7C477] text-[#17130A]' : 'text-zinc-400 hover:text-[#F2D58D]'}`}
                  title="Ideas, strategy, critique and planning only"
                >
                  <FileText size={14} /> Plan
                </button>
                <button
                  type="button"
                  aria-pressed={interactionMode === 'build'}
                  onClick={() => {
                    setInteractionMode('build');
                    accountLocalStorage.setItem('super_agent_interaction_mode', 'build');
                  }}
                  className={`flex min-w-24 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${interactionMode === 'build' ? 'bg-[#E7C477] text-[#17130A]' : 'text-zinc-400 hover:text-[#F2D58D]'}`}
                  title="Prepare executable studio work for your review"
                >
                  <Zap size={14} /> Build
                </button>
              </div>
            </div>

            {/* Active Research Badges & Attachment Previews Row */}
            {(attachments.length > 0 || deepResearchActive || socialResearchActive || webpageResearchActive) && (
              <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-white/[0.07] pb-3">
                {/* Active Research Mode Badges */}
                {deepResearchActive && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm">
                    <Globe size={13} className="text-amber-400 animate-pulse" />
                    <span>Deep Web Active</span>
                    <button type="button" onClick={() => setDeepResearchActive(false)} className="hover:text-white ml-0.5"><X size={12} /></button>
                  </span>
                )}

                {socialResearchActive && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm">
                    <TrendingUp size={13} className="text-amber-400 animate-pulse" />
                    <span>Social Trends Active</span>
                    <button type="button" onClick={() => setSocialResearchActive(false)} className="hover:text-white ml-0.5"><X size={12} /></button>
                  </span>
                )}

                {webpageResearchActive && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm max-w-[240px]">
                    <Link size={13} className="text-amber-400 shrink-0" />
                    <span className="truncate">{webpageUrlInput || 'Webpage Research'}</span>
                    <button type="button" onClick={() => { setWebpageResearchActive(false); setWebpageUrlInput(''); }} className="hover:text-white ml-0.5 shrink-0"><X size={12} /></button>
                  </span>
                )}

                {/* Uploaded File Attachments */}
                {attachments.map((att, idx) => (
                  <div key={idx} className="relative group bg-white/5 border border-white/10 rounded-xl p-1.5 flex items-center gap-2">
                    {att.dataUrl && att.mimeType.startsWith('image/') ? (
                      <img src={att.dataUrl} alt={att.name} className="w-8 h-8 rounded-lg object-cover" />
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center font-bold text-[10px]">
                        {att.name.split('.').pop()?.toUpperCase() || 'FILE'}
                      </div>
                    )}
                    <span className="text-xs text-zinc-300 max-w-[120px] truncate font-medium">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => removeAttachment(idx)}
                      className="w-4 h-4 rounded-full bg-rose-500/80 hover:bg-rose-500 text-white flex items-center justify-center text-xs transition-all"
                      title="Remove file"
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {/* Textarea for User Input */}
            <textarea
              aria-label="Message Super Agent"
              style={{ minHeight: currentExchangeMessages.length && !composerExpanded ? 44 : 60, height: currentExchangeMessages.length && !composerExpanded ? 'clamp(44px,7dvh,80px)' : 'clamp(60px,18dvh,190px)' }}
              ref={agentTextareaRef}
              rows={6}
              value={inputText}
              onChange={(e) => handleInputTextChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              disabled={isSending}
              placeholder={generalTaskMode ? 'Ask me to compare documents, analyze a CSV, calculate, research, or prepare a file…' : interactionMode === 'plan'
                ? 'Ask for ideas, strategy, feedback, comparisons, or a step-by-step plan…'
                : 'Ask for a task, attach a file, or name a Studio app…'}
              className="w-full flex-1 min-h-[60px] h-[clamp(60px,18dvh,190px)] max-h-[300px] resize-none overflow-y-auto bg-transparent text-base font-medium leading-relaxed text-[#F5F1E8] outline-none placeholder:text-zinc-600 sm:text-lg"
            />

            {/* Bottom Row Action Toolbar (Plus Menu on Left, Send on Right) */}
            <div className="agent-composer-toolbar">
              
              {/* Left Row Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <input id="draft-room-file-input" type="file" ref={fileInputRef}
                  accept="image/*,video/*,audio/*,.pdf,.txt,.md,.csv,.json" multiple
                  onChange={handleFileUpload} disabled={pendingDocumentUploads > 0} className="sr-only" />
                <div className="relative" ref={composerToolsRef}
                  onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setIsPlusMenuOpen(false); }}>
                  <button
                    type="button"
                    onClick={event => {
                      const consoleTop = event.currentTarget.closest('.agent-console')?.getBoundingClientRect().top || 0;
                      setComposerMenuSpace(Math.max(44, event.currentTarget.getBoundingClientRect().top - Math.max(0, consoleTop) - 16));
                      setIsPlusMenuOpen(value => !value);
                    }}
                    ref={composerToolsButtonRef}
                    className="agent-composer-tools-toggle"
                    aria-label="Composer options"
                    aria-expanded={isPlusMenuOpen}
                    aria-controls="agent-composer-options"
                    data-active={generalTaskMode || deepResearchActive || socialResearchActive || webpageResearchActive || undefined}
                    title="Composer options"
                  >
                    <Plus size={21} aria-hidden="true" />
                  </button>

                  {/* Plus Action Popup Menu */}
                  <AnimatePresence>
                    {isPlusMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        transition={{ duration: 0.15 }}
                        id="agent-composer-options"
                        role="group" aria-label="Composer options"
                        className="agent-composer-options"
                        style={{ maxHeight: `min(420px, 55dvh, ${composerMenuSpace}px)` }}
                      >
                        <button type="button" disabled={isSending || pendingDocumentUploads > 0} aria-pressed={generalTaskMode} onClick={() => { setGeneralTaskMode(value => !value); setIsPlusMenuOpen(false); }}
                          title="Read documents, calculate, research and prepare downloadable files"
                          className={`flex min-h-10 items-center rounded-xl border px-3 text-xs font-semibold disabled:opacity-50 ${generalTaskMode ? 'border-[#E7C477]/60 bg-[#E7C477]/10 text-[#E7C477]' : 'border-white/15 text-zinc-300'}`}>
                          General task{pendingDocumentUploads ? ' · reading file…' : generalTaskMode ? ' · on' : ''}
                        </button>
                        <button type="button" disabled={isSending} onClick={() => { setIsPlusMenuOpen(false); void sendMessage(
                          inputText.trim() || 'Pitch fresh, relatable short-form reel ideas for my selected persona or project.',
                          'reel-ideas',
                        ); }} className="flex min-h-10 items-center rounded-xl border border-[#E7C477]/35 px-3 text-xs font-semibold text-[#E7C477] disabled:opacity-50">
                          Reel ideas
                        </button>
                        {currentExchangeMessages.length>0&&<button type="button" onClick={()=>{setComposerExpanded(value=>!value);setIsPlusMenuOpen(false);}} aria-label={composerExpanded?'Compact prompt':'Expand prompt'} title="Expand prompt to change Plan / Build mode or write a longer brief" className="flex min-h-10 items-center rounded-xl border border-white/10 px-3 text-xs text-[#E7C477]">{composerExpanded?'Compact':'Expand'}</button>}
                        <button type="button" disabled={pendingDocumentUploads > 0} onClick={() => { fileInputRef.current?.click(); setIsPlusMenuOpen(false); }}>
                          <Paperclip size={16} aria-hidden="true" /> Attach files
                        </button>

                        <div className="agent-composer-options-divider" />
                        {/* 2. Deep Web Research */}
                        <button
                          type="button"
                          onClick={() => {
                            const next = !deepResearchActive;
                            setDeepResearchActive(next);
                            setIsPlusMenuOpen(false);
                            toast(next ? '🌐 Deep Web Research Activated' : 'Web Search Standard Mode');
                          }}
                          aria-pressed={deepResearchActive}
                          className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            deepResearchActive
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'hover:bg-white/5 text-zinc-200'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-amber-500/15 flex items-center justify-center text-amber-400">
                              <Globe size={16} />
                            </div>
                            <div className="text-left">
                              <div>Deep Research</div>
                              <div className="text-[10px] font-normal text-zinc-400">Live multi-source web search</div>
                            </div>
                          </div>
                          {deepResearchActive && <Check size={14} className="text-amber-400" />}
                        </button>

                        {/* 3. Social Media Research */}
                        <button
                          type="button"
                          onClick={() => {
                            const next = !socialResearchActive;
                            setSocialResearchActive(next);
                            setIsPlusMenuOpen(false);
                            toast(next ? '📱 Social Media Research Activated' : 'Social Trend Standard Mode');
                          }}
                          aria-pressed={socialResearchActive}
                          className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            socialResearchActive
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'hover:bg-white/5 text-zinc-200'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-amber-500/15 flex items-center justify-center text-amber-400">
                              <TrendingUp size={16} />
                            </div>
                            <div className="text-left">
                              <div>Social Research</div>
                              <div className="text-[10px] font-normal text-zinc-400">Instagram, TikTok & X trend scraper</div>
                            </div>
                          </div>
                          {socialResearchActive && <Check size={14} className="text-amber-400" />}
                        </button>

                        {/* 4. Webpage Research */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowWebpageUrlModal(true);
                            setIsPlusMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            webpageResearchActive
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'hover:bg-white/5 text-zinc-200'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-amber-500/15 flex items-center justify-center text-amber-400">
                              <Link size={16} />
                            </div>
                            <div className="text-left">
                              <div>Webpage Research</div>
                              <div className="text-[10px] font-normal text-zinc-400">Extract content from URL</div>
                            </div>
                          </div>
                          {webpageResearchActive && <Check size={14} className="text-amber-400" />}
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

              </div>

              {/* Primary actions */}
              <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
                <CallButtons disabled={isSending || !!walletCalls && !walletCalls.replyCredits} dial={startLiveVoiceCall} />
                {walletCalls?<CallPrice/>:<button type="button" onClick={() => setDirectCallRequest(value => value + 1)} disabled={isSending}
                  aria-label="Call models" title="Call models"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-white/15 px-2 py-2 text-xs text-zinc-200 disabled:opacity-40">
                  <Sliders size={16} aria-hidden className="sm:hidden"/><span className="hidden sm:inline">Call models</span>
                </button>}
                <button
                  type="button"
                  onClick={() => sendMessage()}
                  disabled={isSending || pendingDocumentUploads > 0 || (!inputText.trim() && attachments.length === 0)}
                  className="min-w-24 justify-center rounded-xl bg-[#E7C477] px-4 py-2.5 text-sm font-bold text-[#17130A] shadow-[0_8px_24px_rgba(231,196,119,0.16)] transition-colors hover:bg-[#F2D58D] disabled:pointer-events-none disabled:opacity-40 flex items-center gap-2 shrink-0 cursor-pointer sm:min-w-28 sm:px-5"
                >
                  <span>{interactionMode === 'plan' ? 'Ask' : 'Send'}</span>
                  {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                </button>
              </div>
            </div>
            </div>
          </div>
        </div>
        )}

        {/* Webpage Research URL Input Modal */}
        <AnimatePresence>
          {showWebpageUrlModal && (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="w-full max-w-md bg-[#1C1C20] border border-amber-500/40 rounded-3xl p-6 shadow-2xl space-y-4"
              >
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2 text-amber-400 font-extrabold text-base">
                    <Link size={18} />
                    <span>Webpage Research</span>
                  </div>
                  <button type="button" onClick={() => setShowWebpageUrlModal(false)} className="text-zinc-400 hover:text-white">
                    <X size={16} />
                  </button>
                </div>

                <p className="text-xs text-zinc-300 leading-relaxed">
                  Enter any website or article URL for Super Agent to scrape, extract, and research before responding:
                </p>

                <input
                  type="url"
                  value={webpageUrlInput}
                  onChange={(e) => setWebpageUrlInput(e.target.value)}
                  placeholder="https://example.com/article"
                  className="w-full bg-black/50 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-amber-400 font-medium"
                />

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowWebpageUrlModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-white hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!webpageUrlInput.trim()) {
                        toast.error('Please enter a valid webpage URL');
                        return;
                      }
                      setWebpageResearchActive(true);
                      setShowWebpageUrlModal(false);
                      toast.success(`📄 Webpage Research Enabled for ${webpageUrlInput}`);
                    }}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-white text-xs font-extrabold shadow-md shadow-amber-500/20"
                  >
                    Enable Research
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* RIGHT COLUMN: Interactive Agent Canvas Workspace (Compact & Collapsible) */}
      <div className={cn("agent-canvas transition-all duration-300 flex flex-col h-full bg-[var(--bg-elevated)]/5 shrink-0 relative", isPanelCollapsed ? "agent-canvas-collapsed" : "agent-canvas-expanded", isPanelCollapsed ? "w-12" : "w-full lg:w-[280px] xl:w-[300px]")}>
        {/* Navigation Tabs bar */}
        <div className="flex-none flex items-center justify-between border-b border-white/5 px-3 py-3 bg-black/30">
          <button
            onClick={() => setIsPanelCollapsed(!isPanelCollapsed)}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-all shrink-0"
            aria-expanded={!isPanelCollapsed}
            aria-label={isPanelCollapsed ? "Open agent canvas" : "Close agent canvas"}
            title={isPanelCollapsed ? "Expand Canvas Sidebar" : "Collapse Canvas Sidebar"}
          >
            {isPanelCollapsed ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
          </button>

          {!isPanelCollapsed && (
            <div className="flex items-center gap-1 bg-black/60 border border-white/10 p-1 rounded-xl w-full ml-2 justify-around">
              <button
                onClick={() => setCanvasTab('studio')}
                className={cn('px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-1',
                  canvasTab === 'studio' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'text-white/40 hover:text-white'
                )}
                title="View Draft Persona, Photos & Content Plan"
              >
                🎨 Drafts
              </button>

              <button
                onClick={() => setCanvasTab('chat')}
                className={cn('px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-1',
                  canvasTab === 'chat' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'text-white/40 hover:text-white'
                )}
                title="Test Chat Live in Character with AI Influencer"
              >
                💬 Test Chat
              </button>

              <button
                onClick={() => setCanvasTab('marketing')}
                className={cn('px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-1',
                  canvasTab === 'marketing' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'text-white/40 hover:text-white'
                )}
                title="Download Social Reels & View Analytics"
              >
                📈 Growth
              </button>
            </div>
          )}
        </div>

        {/* Tab Canvas panels */}
        {!isPanelCollapsed && (
          <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
          {canvasTab === 'studio' && (
            <div className="space-y-6 max-w-md mx-auto">
              {activeDraft?.createStep ? (
                <div className="space-y-6">
                  {/* PROFILE CARD */}
                  <div className="bg-[var(--bg-elevated)] border border-white/5 rounded-3xl p-6 shadow-xl relative overflow-hidden space-y-4">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

                    {/* Profile Mockup Card header */}
                    <div className="flex items-center gap-4 border-b border-white/5 pb-4">
                      <div className="w-16 h-16 rounded-full bg-gradient-to-br from-amber-500 to-amber-500 flex items-center justify-center font-black text-xl text-white border border-white/10 shrink-0 shadow-lg shadow-amber-500/10">
                        {activeDraft.createStep.params.name ? activeDraft.createStep.params.name.charAt(0) : '?'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold text-lg text-white truncate">{activeDraft.createStep.params.name || 'Unnamed Persona'}</div>
                        <div className="text-[10px] text-amber-400 font-black uppercase tracking-wider">{activeDraft.createStep.params.niche || 'Lifestyle Niche'}</div>
                        <div className="text-[9px] text-zinc-500 font-bold uppercase mt-0.5">Platform: {activeDraft.createStep.params.platform || 'Instagram'}</div>
                      </div>
                    </div>

                    {/* Biography */}
                    <div className="space-y-1">
                      <span className="text-[9px] font-black uppercase text-zinc-500 tracking-wider">Bio Description</span>
                      <p className="text-xs text-zinc-300 italic leading-relaxed">
                        "{activeDraft.createStep.params.bio || 'No biography written yet.'}"
                      </p>
                    </div>

                    {/* Style Guidelines */}
                    <div className="space-y-1">
                      <span className="text-[9px] font-black uppercase text-zinc-500 tracking-wider">Aesthetic & Visual Guidelines</span>
                      <p className="text-xs text-zinc-300 leading-relaxed font-bold bg-white/5 p-3 border border-white/5 rounded-xl">
                        {activeDraft.createStep.params.visualStyle || 'High-fidelity cinematic portrait, soft lighting, detailed face features.'}
                      </p>
                    </div>

                    {/* Personality traits taglist */}
                    {activeDraft.createStep.params.personalityTraits && activeDraft.createStep.params.personalityTraits.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[9px] font-black uppercase text-zinc-500 tracking-wider">Personality Alignment</span>
                        <div className="flex flex-wrap gap-1.5">
                          {activeDraft.createStep.params.personalityTraits.map((t: string, tIdx: number) => (
                            <span key={tIdx} className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/10 text-[9px] font-bold text-amber-300">
                              🎭 {t}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* VOICE & AVATAR STUDIO */}
                  <div className="bg-[var(--bg-elevated)] p-6 rounded-2xl border border-white/5 shadow-xl relative space-y-5">
                    <span className="text-xs font-black text-amber-400 uppercase tracking-widest flex items-center gap-1">
                      <Volume2 className="w-4 h-4 text-amber-400" /> Voice & Talking Avatar Studio
                    </span>
                    <p className="text-[10px] text-zinc-400 font-bold leading-relaxed pb-3 border-b border-white/5">
                      Upload reference voice/video file, select avatar portrait, and create cloned talking photos.
                    </p>

                    <div className="space-y-4">
                      {/* Engine Selector */}
                      <div className="space-y-1.5">
                        <span className="text-[9px] font-black uppercase text-zinc-500 tracking-wider font-bold">
                          Voice Engine
                        </span>
                        <SpokenModelPicker engine={voiceEngine} disabled={isStudioLoading || isCloningVoice}
                          onChange={id=>{setVoiceEngine(id);setStudioClone(undefined);setStudioResultAudioUrl(null);setStudioResultVideoUrl(null);}}/>
                      </div>

                      {grokStudio ? <GrokClonePanel disabled={isStudioLoading} selected={studioGrokVoice}
                        onReady={voice=>setStudioGrokVoice(voice.id)} /> :
                        <SampleCloneForm engine={voiceEngine} key={voiceEngine} disabled={isStudioLoading}
                          onBusy={setIsCloningVoice} defaultName="Studio voice" onReady={setStudioClone}/>}

                      {/* Avatar Portrait image upload */}
                      <div className="space-y-1.5">
                        <span className="text-[9px] font-black uppercase text-zinc-500 tracking-wider font-bold">2. Avatar Photo (For lip-sync talking photo)</span>
                        <input
                          type="file"
                          ref={studioAvatarRef}
                          accept="image/*"
                          onChange={handleStudioAvatarSelected}
                          className="hidden"
                        />
                        <div 
                          onClick={() => studioAvatarRef.current?.click()}
                          className="h-20 border border-dashed border-white/10 hover:border-amber-500/20 rounded-xl flex flex-col items-center justify-center bg-white/[0.01] hover:bg-white/[0.02] cursor-pointer transition-all p-3 text-center"
                        >
                          {studioAvatarImage ? (
                            <div className="flex items-center gap-2">
                              <img src={studioAvatarImage.dataUrl} alt="Avatar Draft" className="w-10 h-10 rounded-lg object-cover border border-white/10" />
                              <div className="text-left">
                                <div className="text-xs font-bold text-emerald-300 truncate max-w-[200px]">{studioAvatarImage.name}</div>
                                <span className="text-[8px] font-black text-zinc-500 uppercase">{studioAvatarImage.mimeType}</span>
                              </div>
                            </div>
                          ) : (
                            <>
                              <ImageIcon className="w-5 h-5 text-zinc-500 mb-1" />
                              <span className="text-[10px] text-zinc-400 font-bold">Select character reference photo</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Script text */}
                      <div className="space-y-1.5">
                        <span className="text-[9px] font-black uppercase text-zinc-500 tracking-wider font-bold">3. Script text</span>
                        <textarea
                          value={studioScript}
                          onChange={(e) => setStudioScript(e.target.value)}
                          placeholder="Type script text here..."
                          className="w-full h-24 bg-white/5 border border-white/5 rounded-xl p-3 text-xs text-white focus:border-amber-500/30 outline-none resize-none shadow-inner"
                        />
                      </div>

                      {/* Action buttons */}
                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <button
                          onClick={()=>void renderStudio(false)}
                          disabled={!canRenderVoice}
                          className="py-2.5 rounded-xl border border-white/5 bg-gradient-to-r from-amber-500/20 to-amber-500/20 hover:from-amber-500/30 hover:to-amber-500/30 font-black text-[10px] uppercase tracking-wider text-amber-300 flex items-center justify-center gap-1 transition-all disabled:opacity-40"
                        >
                          {isStudioLoading && !studioResultVideoUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
                          Render speech
                        </button>
                        <button
                          onClick={()=>void renderStudio(true)}
                          disabled={!canRenderVoice || !studioAvatarImage}
                          className="py-2.5 rounded-xl border border-amber-500/10 bg-gradient-to-r from-amber-500/20 to-amber-500/20 hover:from-amber-500/30 hover:to-amber-500/30 font-black text-[10px] uppercase tracking-wider text-amber-300 flex items-center justify-center gap-1 transition-all disabled:opacity-40"
                        >
                          {isStudioLoading && studioResultVideoUrl === null ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <VideoIcon className="w-3.5 h-3.5" />}
                          Talking Avatar
                        </button>
                      </div>
                    </div>

                    {/* Outputs panel */}
                    {isStudioLoading && (
                      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center space-y-2 text-center p-6 z-10">
                        <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
                        <div className="text-xs font-black uppercase text-white tracking-widest">Generating Studio Asset...</div>
                        <p className="text-[10px] text-zinc-400 max-w-[200px]">Rendering with the selected voice. This may take a moment.</p>
                      </div>
                    )}

                    {(studioResultAudioUrl || studioResultVideoUrl) && (
                      <div className="mt-4 pt-4 border-t border-white/5 space-y-3">
                        <span className="text-[9px] font-black text-emerald-400 uppercase tracking-widest block">Studio Generation Results</span>
                        
                        {studioResultAudioUrl && (
                          <div className="bg-white/5 p-3 rounded-xl border border-white/5 space-y-1">
                            <span className="text-[8px] font-black text-zinc-500 block uppercase">Cloned speech audio</span>
                            <audio controls src={studioResultAudioUrl} className="w-full h-8" />
                          </div>
                        )}

                        {studioResultVideoUrl && (
                          <div className="bg-white/5 p-3 rounded-xl border border-white/5 space-y-1">
                            <span className="text-[8px] font-black text-zinc-500 block uppercase">Lip-sync video</span>
                            <video controls src={studioResultVideoUrl} className="w-full rounded border border-white/10" />
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* CALENDAR PLANNER */}
                  {activeDraft?.planStep && (
                    <div className="bg-[var(--bg-elevated)] border border-white/5 p-5 rounded-2xl shadow-xl space-y-4">
                      <div className="flex items-center justify-between border-b border-white/5 pb-2">
                        <span className="text-[9px] font-black uppercase text-zinc-400 tracking-wider">
                          📅 7-Day theme: {activeDraft.planStep.params.theme || 'Default Niche'}
                        </span>
                        <span className="text-[9px] font-black uppercase text-amber-400 bg-amber-500/15 px-2 py-0.5 rounded border border-amber-500/10 tracking-widest">
                          {activeDraft.planStep.params.platform || 'Instagram'}
                        </span>
                      </div>

                      {/* 7 Days planner loop */}
                      <div className="grid grid-cols-1 gap-2.5 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                        {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                          <div key={day} className="bg-black/15 border border-white/5 p-3 rounded-xl flex gap-3 relative overflow-hidden shadow text-xs">
                            <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center shrink-0 border border-white/5">
                              <span className="text-xs font-black text-zinc-300">D{day}</span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <span className="text-[8px] font-black text-amber-400 uppercase tracking-widest block">Suggested Topic</span>
                              <div className="font-extrabold text-white mt-0.5 truncate">
                                {activeDraft.planStep?.params?.days?.[day - 1]?.topic || `Day ${day} Viral Concept`}
                              </div>
                              <p className="text-[10px] text-zinc-400 font-medium leading-relaxed mt-0.5">
                                {activeDraft.planStep?.params?.days?.[day - 1]?.concept || 'Aesthetic viral layout and messaging hooks.'}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Clean Canvas Welcome Card */}
                  <div className="p-6 bg-gradient-to-br from-amber-900/20 via-amber-900/10 to-black border border-white/10 rounded-2xl text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-amber-600 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/20">
                      <Cpu className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <h3 className="text-base font-black text-white">Live Creative Canvas</h3>
                      <p className="text-xs text-white/50 max-w-xs mx-auto mt-1">
                        Prompt the agent on the left to build a persona or run multi-step AI workflows.
                      </p>
                    </div>
                  </div>

                  {/* Starter Workflows Grid */}
                  <div className="bg-[#0b0c10] border border-white/5 p-4 rounded-2xl space-y-3 shadow-xl">
                    <span className="text-[10px] font-black text-white/40 uppercase tracking-widest block border-b border-white/5 pb-2">
                      🚀 Agent Workflows
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        onClick={() => setInputText(BASE_PRESETS[0].prompt)}
                        className="p-3 text-left bg-white/[0.02] hover:bg-amber-500/10 border border-white/5 hover:border-amber-500/30 rounded-xl transition-all group"
                      >
                        <UserPlus className="w-5 h-5 text-amber-400 mb-2 group-hover:scale-110 transition-transform" />
                        <span className="text-xs font-bold text-white block">Persona Architect</span>
                        <span className="text-[9px] text-white/40">Full profile & content plan</span>
                      </button>

                      <button
                        onClick={() => setInputText("Generate a 1 minute video chain of a model walking in Tokyo at night, stitching 5-second clips smoothly")}
                        className="p-3 text-left bg-white/[0.02] hover:bg-amber-500/10 border border-white/5 hover:border-amber-500/30 rounded-xl transition-all group"
                      >
                        <VideoIcon className="w-5 h-5 text-amber-400 mb-2 group-hover:scale-110 transition-transform" />
                        <span className="text-xs font-bold text-white block">1-Min Video Chain</span>
                        <span className="text-[9px] text-white/40">Sequential clip stitching</span>
                      </button>

                      <button
                        onClick={() => setCanvasTab('studio')}
                        className="p-3 text-left bg-white/[0.02] hover:bg-amber-500/10 border border-white/5 hover:border-amber-500/30 rounded-xl transition-all group"
                      >
                        <Volume2 className="w-5 h-5 text-amber-400 mb-2 group-hover:scale-110 transition-transform" />
                        <span className="text-xs font-bold text-white block">Voice & Avatar</span>
                        <span className="text-[9px] text-white/40">Voice cloning & lip-sync</span>
                      </button>

                      <button
                        onClick={() => setCanvasTab('chat')}
                        className="p-3 text-left bg-white/[0.02] hover:bg-amber-500/10 border border-white/5 hover:border-amber-500/30 rounded-xl transition-all group"
                      >
                        <MessageSquare className="w-5 h-5 text-amber-400 mb-2 group-hover:scale-110 transition-transform" />
                        <span className="text-xs font-bold text-white block">Marketing Copy</span>
                        <span className="text-[9px] text-white/40">Brainstorm captions & ideas</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}


          {/* BRAND VOICE CHAT SANDBOX BOARD */}
          {canvasTab === 'chat' && (
            <div className="space-y-4 max-w-md mx-auto flex flex-col h-[500px] bg-[var(--bg-elevated)] border border-white/5 rounded-2xl p-4 shadow-xl overflow-hidden">
              <div className="flex-none flex items-center justify-between border-b border-white/5 pb-2">
                <span className="text-xs font-black text-amber-400 uppercase tracking-widest flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-amber-400" /> Brand Chat Sandbox
                </span>
                <span className="text-[9px] font-bold text-zinc-400">
                  Talking to: {activeDraft?.createStep?.params.name || 'Sofia (Draft)'}
                </span>
              </div>
 
              {/* Copywriting Generator Helper */}
              <div className="bg-black/30 border border-white/5 p-3 rounded-xl space-y-2 mb-1 flex-none">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-black uppercase text-amber-400 tracking-wider flex items-center gap-1">
                    💡 Viral Hook & Caption Generator
                  </span>
                  {copyOptions && (
                    <button
                      onClick={() => { setCopyOptions(null); setCopyLogs([]); }}
                      className="text-[9px] font-bold text-zinc-500 hover:text-zinc-300"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {!copyOptions && !isGeneratingCopy ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2 text-[10px]">
                      <div>
                        <span className="text-[8px] uppercase text-zinc-500 font-bold block mb-0.5">Topic/Theme</span>
                        <input
                          type="text"
                          value={copywriterTopic}
                          onChange={(e) => setCopywriterTopic(e.target.value)}
                          placeholder="e.g. bikini walking, workout setup"
                          className="w-full bg-white/5 border border-white/5 rounded px-2.5 py-1 text-white outline-none focus:border-amber-500/25"
                        />
                      </div>
                      <div>
                        <span className="text-[8px] uppercase text-zinc-500 font-bold block mb-0.5">Target Platform</span>
                        <select
                          value={copywriterPlatform}
                          onChange={(e) => setCopywriterPlatform(e.target.value as any)}
                          className="w-full bg-white/5 border border-white/5 rounded px-2 py-1 text-white outline-none focus:border-amber-500/25 cursor-pointer"
                        >
                          <option value="onlyfans">🌶️ OnlyFans Premium</option>
                          <option value="instagram">📸 Instagram Post</option>
                          <option value="tiktok">🎵 TikTok Short</option>
                        </select>
                      </div>
                    </div>
                    <button
                      onClick={async () => {
                        if (!copywriterTopic.trim()) return;
                        setIsGeneratingCopy(true);
                        setCopyLogs([]);
                        
                        // Staggered Agent Brainstorming Simulation
                        const logs = [
                          { agent: 'Creative Director', msg: `Aligning theme: "${copywriterTopic}" for ${copywriterPlatform}. Setting tone guidelines...` },
                          { agent: 'Copywriter', msg: 'Drafting flirty visual descriptions, emotional hooks, and CTAs...' },
                          { agent: 'Monetization Analyst', msg: 'Optimizing hash-tags and high-retention call-to-actions for CPM gains.' }
                        ];

                        for (let i = 0; i < logs.length; i++) {
                          setCopyLogs(prev => [...prev, logs[i]]);
                          await new Promise(r => setTimeout(r, 600));
                        }

                        // Generate Options based on platform
                        const options = copywriterPlatform === 'onlyfans' ? [
                          { type: '🌶️ Direct & Flirty', text: `Unlock my premium catalog to see the rest of this sunset walk. It gets better... 😉`, tags: '#linkinbio #onlyfans #exclusive' },
                          { type: '🤫 Hook Variation', text: `Can you keep a secret? This outfit looks even better on the floor. Message me for the full clip! 💋`, tags: '#viponly #exclusivecontent' },
                          { type: '💸 Call to Action', text: `Tipping $15 on this post unlocks the uncensored 4K director's cut in your inbox right now! 🎥💦`, tags: '#onlyfanscreator #exclusivevideos' }
                        ] : copywriterPlatform === 'instagram' ? [
                          { type: '📸 Aesthetic & Lifestyle', text: `Sunset walking is my love language. Where should I travel to next? ✈️🌅`, tags: '#sunsetlovers #travelstyle #ootd' },
                          { type: '✨ Engagement Question', text: `Left or Right? Help me pick my next photoshoot outfit in the comments! 👗👇`, tags: '#lifestyle #fashioninspo #modelsofinstagram' },
                          { type: '💰 Sponsor Tagline', text: `Keeping it fresh with this setup. Link in bio to shop the look! 🛍️✨`, tags: '#sponsored #aestheticlook #brandpartner' }
                        ] : [
                          { type: '🎵 Viral High Retention', text: `Wait till the end to see who interrupted my sunset walk... 😳🚨`, tags: '#fyp #trending #viralvideo' },
                          { type: '🔥 Trend Hook', text: `I tried the new viral walking routine and this happened... 😱👇`, tags: '#gymtok #dailyroutine #challenge' },
                          { type: '💬 Comment Bait', text: `If this video reaches your FYP, you owe me a coffee. Comment where you're watching from! ☕👀`, tags: '#coffeetok #foryoupage #viral' }
                        ];

                        setCopyOptions(options);
                        setIsGeneratingCopy(false);
                      }}
                      disabled={!copywriterTopic.trim()}
                      className="w-full py-1.5 rounded bg-gradient-to-r from-amber-500/20 to-amber-500/20 hover:from-amber-500/30 hover:to-amber-500/30 border border-amber-500/30 text-amber-300 text-[10px] font-black uppercase tracking-wider transition-all disabled:opacity-40"
                    >
                      🚀 Brainstorm Copywriting Teams
                    </button>
                  </div>
                ) : isGeneratingCopy ? (
                  <div className="space-y-1.5 p-2 bg-black/40 rounded border border-white/5 font-mono text-[9px] text-zinc-400">
                    <div className="flex items-center gap-1.5 text-amber-400 font-bold mb-1 animate-pulse">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>AGENTS BRAINSTORMING ACTIVE</span>
                    </div>
                    {copyLogs.map((log, lIdx) => (
                      <div key={lIdx} className="leading-relaxed">
                        <span className="text-amber-400 font-bold">[{log.agent}]:</span> {log.msg}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-36 overflow-y-auto custom-scrollbar flex-none">
                    {copyOptions?.map((opt, oIdx) => (
                      <div key={oIdx} className="bg-white/5 border border-white/5 p-2 rounded-lg space-y-1 text-[9px] relative group">
                        <span className="text-[8px] font-black text-amber-400 uppercase tracking-widest block">{opt.type}</span>
                        <p className="text-zinc-200 font-semibold leading-normal">{opt.text}</p>
                        <p className="text-zinc-500 font-mono text-[8px]">{opt.tags}</p>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(`${opt.text}\n\n${opt.tags}`);
                            toast.success('Copied to clipboard!');
                          }}
                          className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity bg-black/60 border border-white/10 px-1.5 py-0.5 rounded text-[8px] font-black text-zinc-300 hover:text-white uppercase"
                        >
                          📋 Copy
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Chat log list */}
              <div className="flex-1 overflow-y-auto space-y-3 pr-1 custom-scrollbar text-xs">
                {personaChatMessages.map((pMsg, pIdx) => (
                  <div key={pIdx} className={`flex flex-col ${pMsg.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div className={`p-3 rounded-xl max-w-[85%] leading-relaxed ${
                      pMsg.role === 'user'
                        ? 'bg-amber-500/10 border border-amber-500/20 text-white rounded-tr-none'
                        : 'bg-white/5 border border-white/5 text-zinc-200 rounded-tl-none'
                    }`}>
                      <div>{pMsg.content}</div>

                      {/* Voice player if speaker cloned */}
                      {pMsg.role === 'model' && (
                        <div className="mt-2 flex items-center gap-2">
                          {pMsg.voiceUrl ? (
                            <audio controls src={pMsg.voiceUrl} className="h-6 w-full" />
                          ) : (
                            <button
                              onClick={() => readSpeechSpeech(pIdx, pMsg.content)}
                              disabled={pMsg.isReading}
                              className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-[9px] font-black uppercase text-zinc-300 flex items-center gap-1 transition-all disabled:opacity-40"
                            >
                              {pMsg.isReading ? <Loader2 className="w-3 h-3 animate-spin text-amber-400" /> : <Volume2 className="w-3 h-3" />}
                              Speak cloned voice
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {isPersonaTyping && (
                  <div className="flex items-center gap-1.5 text-zinc-500 italic text-[10px] animate-pulse">
                    <Loader2 className="w-3 h-3 animate-spin text-amber-500" />
                    <span>{activeDraft?.createStep?.params.name || 'Influencer'} is typing...</span>
                  </div>
                )}
              </div>

              {/* Console input box */}
              <div className="flex-none flex items-center gap-2 pt-2 border-t border-white/5">
                <input
                  type="text"
                  value={personaChatInput}
                  onChange={(e) => setPersonaChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendPersonaChatMessage()}
                  disabled={isPersonaTyping || !activeDraft}
                  placeholder={activeDraft ? "Type chat message..." : "Draft a persona first to unlock chat"}
                  className="flex-1 h-9 bg-black/40 border border-white/5 rounded-lg px-3 text-xs text-white focus:border-amber-500/30 outline-none"
                />
                <button
                  onClick={sendPersonaChatMessage}
                  disabled={isPersonaTyping || !personaChatInput.trim()}
                  className="w-9 h-9 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-white flex items-center justify-center shadow transition-all"
                >
                  <Send size={14} />
                </button>
              </div>
            </div>
          )}

          {canvasTab === 'marketing' && (
            <div className="space-y-6 max-w-md mx-auto animate-fade-in">
              {/* SOCIAL MEDIA DOWNLOADER BOARD */}
              <div className="bg-[var(--bg-elevated)] p-6 rounded-2xl border border-white/5 shadow-xl relative">
                <span className="text-xs font-black text-amber-400 uppercase tracking-widest flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-amber-400 animate-spin" style={{ animationDuration: '6s' }} /> Instagram & TikTok Downloader
                </span>
                <p className="text-[10px] text-zinc-400 font-bold leading-relaxed pb-3 border-b border-white/5">
                  Paste Instagram Reels link or TikTok URL to extract and download watermark-free MP4 media instantly.
                </p>

                <div className="space-y-4 mt-3">
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-black uppercase text-zinc-500 tracking-wider">Social Video Link</span>
                    <input
                      type="text"
                      value={downloaderUrl}
                      onChange={(e) => setDownloaderUrl(e.target.value)}
                      placeholder="https://instagram.com/reel/... or https://tiktok.com/..."
                      className="w-full bg-white/5 border border-white/5 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:border-amber-500/30 outline-none transition-all"
                    />
                  </div>

                  <button
                    onClick={async () => {
                      if (!downloaderUrl.trim()) return;
                      setDownloaderLoading(true);
                      setDownloaderResult(null);
                      const toastId = toast.loading('Extracting video from link...');
                      try {
                        const res = await authFetch('/api/download-social-video', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ url: downloaderUrl })
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error || 'Failed to download');
                        setDownloaderResult(data);
                        toast.success('Video extracted successfully!', { id: toastId });
                      } catch (err: any) {
                        toast.error(err.message || 'Extraction failed', { id: toastId });
                      } finally {
                        setDownloaderLoading(false);
                      }
                    }}
                    disabled={downloaderLoading || !downloaderUrl.trim()}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-500 hover:from-amber-600 hover:to-amber-600 font-black text-[10px] uppercase tracking-wider text-white shadow-lg flex items-center justify-center gap-1 transition-all disabled:opacity-40"
                  >
                    {downloaderLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                    Extract Watermark-Free MP4
                  </button>
                </div>

                {downloaderResult && (
                  <div className="mt-4 pt-4 border-t border-white/5 space-y-4">
                    <div className="bg-black/30 border border-white/5 rounded-xl p-4 space-y-3 relative overflow-hidden">
                      <span className="absolute top-2 right-2 text-[8px] font-black uppercase text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                        {downloaderResult.platform}
                      </span>

                      <span className="text-[9px] font-black text-zinc-500 block uppercase">Extracted Video Card</span>
                      <video src={downloaderResult.videoUrl} controls className="w-full rounded-xl border border-white/10 shadow" />
                      
                      <p className="text-xs text-zinc-300 font-bold leading-normal truncate">
                        {downloaderResult.title}
                      </p>

                      <div className="flex gap-2 pt-1">
                        <a
                          href={downloaderResult.videoUrl}
                          download={`social_video_${downloaderResult.platform}.mp4`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 font-black text-[9px] uppercase tracking-wider text-emerald-300 flex items-center justify-center gap-1 transition-all"
                        >
                          📥 Download File
                        </a>
                        <button
                          onClick={() => saveVideoToPlanner(downloaderResult)}
                          className="flex-1 py-2 rounded-lg bg-[#E7C477]/15 hover:bg-[#E7C477]/25 border border-[#E7C477]/30 font-black text-[9px] uppercase tracking-wider text-[#EECB78] flex items-center justify-center gap-1 transition-all"
                        >
                          <CalendarRange className="w-3.5 h-3.5" /> Save to Planner
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* PREDICTIVE ANALYTICS GRAPH */}
              {activeDraft ? (
                <div className="space-y-4 bg-[var(--bg-elevated)] p-6 rounded-2xl border border-white/5 shadow-xl relative">
                  <span className="text-xs font-black text-[#EECB78] uppercase tracking-widest flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-[#EECB78]" /> Planning Estimates & Audience
                  </span>
                  <p className="text-[10px] text-zinc-500 leading-relaxed">
                    Planning estimate only — these figures are not live platform analytics.
                  </p>
                  
                  {/* Scorecards */}
                  <div className="grid grid-cols-2 gap-3.5 mt-3">
                    <div className="bg-black/20 border border-white/5 p-3 rounded-xl text-center">
                      <span className="text-[8px] font-black text-zinc-500 uppercase tracking-wider block">Estimated CPM</span>
                      <span className="text-sm font-black text-white">${metrics.cpm.toFixed(2)}</span>
                    </div>
                    <div className="bg-black/20 border border-white/5 p-3 rounded-xl text-center">
                      <span className="text-[8px] font-black text-zinc-500 uppercase tracking-wider block">Earnings Projection</span>
                      <span className="text-sm font-black text-emerald-400">${metrics.projection.toLocaleString()}/mo</span>
                    </div>
                  </div>

                  {/* Stats line chart */}
                  <div className="bg-black/20 p-2.5 rounded-xl border border-white/5 relative mt-3">
                    <svg className="w-full h-28" viewBox="0 0 300 100" preserveAspectRatio="none">
                      <defs>
                        <linearGradient id="chart-grad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#ec4899" stopOpacity="0.25" />
                          <stop offset="100%" stopColor="#ec4899" stopOpacity="0.0" />
                        </linearGradient>
                        <linearGradient id="line-grad" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#D9B667" />
                          <stop offset="50%" stopColor="#ec4899" />
                          <stop offset="100%" stopColor="#3b82f6" />
                        </linearGradient>
                      </defs>
                      <line x1="0" y1="20" x2="300" y2="20" stroke="white" strokeOpacity="0.03" strokeDasharray="3,3" />
                      <line x1="0" y1="50" x2="300" y2="50" stroke="white" strokeOpacity="0.03" strokeDasharray="3,3" />
                      <line x1="0" y1="80" x2="300" y2="80" stroke="white" strokeOpacity="0.03" strokeDasharray="3,3" />
                      <path d="M 0 90 Q 75 70 150 40 T 300 10 L 300 95 L 0 95 Z" fill="url(#chart-grad)" />
                      <path d="M 0 90 Q 75 70 150 40 T 300 10" fill="none" stroke="url(#line-grad)" strokeWidth="2.5" />
                    </svg>
                    <div className="flex justify-between text-[8px] text-zinc-500 font-mono mt-1.5">
                      <span>Day 1 (10K)</span>
                      <span>Day 15 (72K)</span>
                      <span>Day 30 (150K)</span>
                    </div>
                  </div>

                  {/* SVG Heatmap */}
                  <div className="bg-black/35 rounded-xl p-2 border border-white/5 relative overflow-hidden mt-3">
                    <svg className="w-full h-20 text-zinc-800" viewBox="0 0 340 120">
                      <circle cx="70" cy="45" r="10" fill="#ec4899" fillOpacity="0.15" className="animate-pulse" />
                      <circle cx="70" cy="45" r="4" fill="#ec4899" />
                      <text x="70" y="32" fill="#a1a1aa" fontSize="7" fontWeight="bold" textAnchor="middle">USA (70%)</text>
                      <circle cx="180" cy="42" r="8" fill="#EECB78" fillOpacity="0.15" className="animate-pulse" />
                      <circle cx="180" cy="42" r="3" fill="#EECB78" />
                      <text x="180" y="30" fill="#a1a1aa" fontSize="7" fontWeight="bold" textAnchor="middle">EU (20%)</text>
                    </svg>
                  </div>
                </div>
              ) : (
                <div className="h-64 border border-dashed border-white/10 rounded-2xl flex flex-col items-center justify-center text-center p-6 bg-white/[0.01]">
                  <TrendingUp className="w-8 h-8 text-zinc-600 mb-2.5 animate-pulse" />
                  <div className="text-xs font-black text-zinc-400 uppercase tracking-widest">No Analytics Projections</div>
                  <p className="text-[10px] text-zinc-500 mt-1 max-w-[200px]">Propose a layout pipeline to calculate expected CPM, growth index, and earnings curves.</p>
                </div>
              )}
            </div>
          )}

          {/* MEDIA PREVIEW BOARD */}
          {canvasTab === 'media' && (
            <div className="space-y-6 max-w-md mx-auto">
              {activeDraft?.imgStep ? (
                <div className="bg-[var(--bg-elevated)] border border-white/5 rounded-2xl p-5 shadow space-y-3.5">
                  <span className="text-[9px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-1">
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-400" /> Visual Generator Settings
                  </span>
                  <div className="space-y-1.5">
                    <span className="text-[8px] uppercase tracking-wider text-zinc-500 font-black">Draft Image Prompt</span>
                    <p className="text-xs text-zinc-300 font-bold bg-white/5 p-3 border border-white/5 rounded-xl leading-relaxed">
                      "{activeDraft.imgStep.params.prompt}"
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                      <span className="text-[8px] uppercase tracking-wider text-zinc-500 block font-black">Generator Model</span>
                      <span className="font-mono text-[10px] text-white font-bold">{activeDraft.imgStep.params.modelId || 'Google Veo'}</span>
                    </div>
                    <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                      <span className="text-[8px] uppercase tracking-wider text-zinc-500 block font-black">Outfit style</span>
                      <span className="text-white font-bold">{activeDraft.imgStep.params.outfit || 'Default Outfit'}</span>
                    </div>
                  </div>
                </div>
              ) : null}

              {activeDraft?.videoStep ? (
                <div className="bg-[var(--bg-elevated)] border border-white/5 rounded-2xl p-5 shadow space-y-3.5">
                  <span className="text-[9px] font-black text-amber-400 uppercase tracking-widest flex items-center gap-1">
                    <VideoIcon className="w-3.5 h-3.5 text-amber-400" /> Video Generator Settings
                  </span>
                  <div className="space-y-1.5">
                    <span className="text-[8px] uppercase tracking-wider text-zinc-500 font-black">Motion Prompt</span>
                    <p className="text-xs text-zinc-300 font-bold bg-white/5 p-3 border border-white/5 rounded-xl leading-relaxed">
                      "{activeDraft.videoStep.params.prompt}"
                    </p>
                  </div>
                </div>
              ) : null}

              {activeDraft?.voiceStep ? (
                <div className="bg-[var(--bg-elevated)] border border-white/5 rounded-2xl p-5 shadow space-y-3.5">
                  <span className="text-[9px] font-black text-amber-400 uppercase tracking-widest flex items-center gap-1">
                    <Volume2 className="w-3.5 h-3.5 text-amber-400" /> Voice Synthesis Narration
                  </span>
                  <div className="space-y-1.5">
                    <span className="text-[8px] uppercase tracking-wider text-zinc-500 font-black">Script Transcription</span>
                    <p className="text-xs text-zinc-300 font-bold bg-white/5 p-3 border border-white/5 rounded-xl leading-relaxed">
                      "{activeDraft.voiceStep.params.text}"
                    </p>
                  </div>
                </div>
              ) : null}

              {activeDraft?.revStep ? (
                <div className="bg-[var(--bg-elevated)] border border-white/5 rounded-2xl p-5 shadow space-y-3.5">
                  <span className="text-[9px] font-black text-rose-400 uppercase tracking-widest flex items-center gap-1">
                    <DollarSign className="w-3.5 h-3.5 text-rose-400" /> Projected Revenue Log
                  </span>
                  <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                    <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                      <span className="text-[8px] uppercase tracking-wider text-zinc-500 block font-black">Logged Income</span>
                      <span className="text-lg font-extrabold text-emerald-400">${activeDraft.revStep.params.amount}</span>
                    </div>
                    <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                      <span className="text-[8px] uppercase tracking-wider text-zinc-500 block font-black">Platform source</span>
                      <span className="text-white font-bold">{activeDraft.revStep.params.platform} ({activeDraft.revStep.params.source})</span>
                    </div>
                  </div>
                </div>
              ) : null}

              {!activeDraft?.imgStep && !activeDraft?.videoStep && !activeDraft?.voiceStep && !activeDraft?.revStep ? (
                <div className="h-64 border border-dashed border-white/10 rounded-2xl flex flex-col items-center justify-center text-center p-6 bg-white/[0.01]">
                  <ImageIcon className="w-8 h-8 text-zinc-600 mb-2.5 animate-pulse" />
                  <div className="text-xs font-black text-zinc-400 uppercase tracking-widest">No Media Generator Drafts</div>
                  <p className="text-[10px] text-zinc-500 mt-1 max-w-[200px]">Prompt the agent to synthesize media (pictures, videos, speech tracks) to view setups.</p>
                </div>
              ) : null}
            </div>
          )}

          {/* SOCIAL MEDIA DOWNLOADER BOARD */}
          {canvasTab === 'downloader' && (
            <div className="space-y-5 max-w-md mx-auto bg-[var(--bg-elevated)] p-6 rounded-2xl border border-white/5 shadow-xl relative animate-fade-in">
              <span className="text-xs font-black text-amber-400 uppercase tracking-widest flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-amber-400 animate-spin" style={{ animationDuration: '6s' }} /> Instagram & TikTok Downloader
              </span>
              <p className="text-[10px] text-zinc-400 font-bold leading-relaxed pb-3 border-b border-white/5">
                Paste Instagram Reels link or TikTok URL to extract and download watermark-free MP4 media instantly.
              </p>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <span className="text-[9px] font-black uppercase text-zinc-500 tracking-wider">Social Video Link</span>
                  <input
                    type="text"
                    value={downloaderUrl}
                    onChange={(e) => setDownloaderUrl(e.target.value)}
                    placeholder="https://instagram.com/reel/... or https://tiktok.com/..."
                    className="w-full bg-white/5 border border-white/5 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:border-amber-500/30 outline-none transition-all"
                  />
                </div>

                <button
                  onClick={async () => {
                    if (!downloaderUrl.trim()) return;
                    setDownloaderLoading(true);
                    setDownloaderResult(null);
                    const toastId = toast.loading('Extracting video from link...');
                    try {
                      const res = await authFetch('/api/download-social-video', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ url: downloaderUrl })
                      });
                      const data = await res.json();
                      if (!res.ok) throw new Error(data.error || 'Failed to download');
                      setDownloaderResult(data);
                      toast.success('Video extracted successfully!', { id: toastId });
                    } catch (err: any) {
                      toast.error(err.message || 'Extraction failed', { id: toastId });
                    } finally {
                      setDownloaderLoading(false);
                    }
                  }}
                  disabled={downloaderLoading || !downloaderUrl.trim()}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-500 hover:from-amber-600 hover:to-amber-600 font-black text-[10px] uppercase tracking-wider text-white shadow-lg flex items-center justify-center gap-1 transition-all disabled:opacity-40"
                >
                  {downloaderLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                  Extract Watermark-Free MP4
                </button>
              </div>

              {downloaderResult && (
                <div className="mt-4 pt-4 border-t border-white/5 space-y-4">
                  <div className="bg-black/30 border border-white/5 rounded-xl p-4 space-y-3 relative overflow-hidden">
                    <span className="absolute top-2 right-2 text-[8px] font-black uppercase text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                      {downloaderResult.platform}
                    </span>

                    <span className="text-[9px] font-black text-zinc-500 block uppercase">Extracted Video Card</span>
                    <video src={downloaderResult.videoUrl} controls className="w-full rounded-xl border border-white/10 shadow" />
                    
                    <p className="text-xs text-zinc-300 font-bold leading-normal truncate">
                      {downloaderResult.title}
                    </p>

                    <div className="flex gap-2 pt-1">
                      <a
                        href={downloaderResult.videoUrl}
                        download={`social_video_${downloaderResult.platform}.mp4`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 font-black text-[9px] uppercase tracking-wider text-emerald-300 flex items-center justify-center gap-1 transition-all"
                      >
                        📥 Download File
                      </a>
                      <button
                        onClick={() => saveVideoToPlanner(downloaderResult)}
                        className="flex-1 py-2 rounded-lg bg-[#E7C477]/15 hover:bg-[#E7C477]/25 border border-[#E7C477]/30 font-black text-[9px] uppercase tracking-wider text-[#EECB78] flex items-center justify-center gap-1 transition-all"
                      >
                        <CalendarRange className="w-3.5 h-3.5" /> Save to Planner
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        )}
      </div>

      {/* Onboarding Tour Overlay Card */}
      {tourStep !== null && (
        <div className="fixed bottom-6 right-6 z-50 w-80 bg-[var(--bg-elevated)] border border-amber-500/30 p-5 rounded-2xl shadow-2xl space-y-4 backdrop-blur-md animate-fade-in">
          <div className="flex justify-between items-center pb-2 border-b border-white/5">
            <span className="text-[10px] font-black uppercase text-amber-400 tracking-wider">
              {onboardingSteps[tourStep].title}
            </span>
            <button 
              onClick={() => setTourStep(null)}
              className="text-xs text-zinc-500 hover:text-zinc-300 font-bold"
            >
              ✕
            </button>
          </div>
          <p className="text-[10px] text-zinc-300 font-medium leading-relaxed">
            {onboardingSteps[tourStep].desc}
          </p>
          <div className="flex items-center justify-between text-[9px] pt-1">
            <span className="font-bold text-zinc-500">
              Step {tourStep + 1} of {onboardingSteps.length}
            </span>
            <div className="flex gap-1.5">
              {tourStep > 0 && (
                <button
                  onClick={() => setTourStep(tourStep - 1)}
                  className="px-2 py-1 bg-white/5 hover:bg-white/10 rounded font-black uppercase text-zinc-300 transition-all"
                >
                  Back
                </button>
              )}
              {tourStep < onboardingSteps.length - 1 ? (
                <button
                  onClick={() => setTourStep(tourStep + 1)}
                  className="px-2 py-1 bg-gradient-to-r from-amber-500/25 to-amber-500/25 border border-amber-500/20 hover:from-amber-500/35 rounded font-black uppercase text-white transition-all"
                >
                  Next
                </button>
              ) : (
                <button
                  onClick={() => setTourStep(null)}
                  className="px-2 py-1 bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 rounded font-black uppercase transition-all"
                >
                  Finish
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Enlarged Image Lightbox Modal (Edge-to-Edge True Screen Fill) */}
      {expandedImageUrl && (
        <div 
          className="fixed inset-0 z-[999999] bg-black/98 w-screen h-screen flex items-center justify-center p-0 m-0 overflow-hidden animate-fadeIn"
          onClick={() => setExpandedImageUrl(null)}
        >
          {/* Top Floating Action Bar */}
          <div 
            className="absolute top-4 right-4 sm:right-6 flex items-center gap-2.5 z-[1000000] bg-zinc-950/90 backdrop-blur-xl border border-white/20 p-2 rounded-2xl shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex bg-white/10 p-1 rounded-xl border border-white/10 gap-1">
              <button
                onClick={() => setAgentZoomMode('fill')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all cursor-pointer ${agentZoomMode === 'fill' ? 'bg-amber-600 text-white shadow' : 'text-zinc-300 hover:text-white'}`}
                title="Fill Entire Screen"
              >
                🖼️ Fill Screen
              </button>
              <button
                onClick={() => setAgentZoomMode('fit')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all cursor-pointer ${agentZoomMode === 'fit' ? 'bg-amber-600 text-white shadow' : 'text-zinc-300 hover:text-white'}`}
                title="Fit Aspect Ratio"
              >
                📐 Fit Aspect
              </button>
              <button
                onClick={() => setAgentZoomMode('zoom')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all cursor-pointer ${agentZoomMode === 'zoom' ? 'bg-amber-600 text-white shadow' : 'text-zinc-300 hover:text-white'}`}
                title="150% Super Zoom"
              >
                🔍 150% Zoom
              </button>
            </div>

            <button
              onClick={() => {
                handleEditImageAction(expandedImageUrl);
                setExpandedImageUrl(null);
              }}
              className="px-3.5 py-2 rounded-xl bg-amber-500/30 hover:bg-amber-500/50 border border-amber-400/40 text-amber-200 font-extrabold text-xs uppercase flex items-center gap-1.5 transition-all shadow-lg cursor-pointer"
            >
              <Edit3 className="w-4 h-4" /> Edit Image
            </button>
            <button
              onClick={() => {
                handleUseAsPromptReference(expandedImageUrl);
                setExpandedImageUrl(null);
              }}
              className="px-3.5 py-2 rounded-xl bg-amber-500/30 hover:bg-amber-500/50 border border-amber-400/40 text-amber-200 font-extrabold text-xs uppercase flex items-center gap-1.5 transition-all shadow-lg cursor-pointer"
            >
              <Copy className="w-4 h-4" /> Use as Prompt
            </button>
            <a
              href={expandedImageUrl}
              download="seedream_5_pro_output.png"
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-extrabold text-xs uppercase flex items-center gap-2 transition-all shadow-lg cursor-pointer"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Download className="w-4 h-4" /> Download HD
            </a>
            <button
              onClick={() => setExpandedImageUrl(null)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/25 text-white transition-all border border-white/15 cursor-pointer"
              title="Close (ESC)"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* Top Left Title Badge */}
          <div 
            className="absolute top-4 left-4 sm:left-6 flex items-center gap-2 z-[1000000] bg-zinc-950/90 backdrop-blur-xl border border-white/20 px-4 py-2 rounded-2xl shadow-2xl pointer-events-none"
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-black text-white uppercase tracking-wider">Super Agent SeeDream 5.0 Pro HD</span>
          </div>

          {/* 100% Edge-to-Edge Max Display Image */}
          <div className="w-screen h-screen flex items-center justify-center p-0 m-0 overflow-hidden">
            <img
              src={expandedImageUrl}
              alt="Enlarged Visual"
              className={`select-none transition-all duration-300 ${
                agentZoomMode === 'fill' 
                  ? 'w-screen h-screen object-cover shadow-2xl scale-[1.02]' 
                  : agentZoomMode === 'zoom'
                  ? 'w-screen h-screen object-cover scale-150 cursor-grab active:cursor-grabbing shadow-2xl'
                  : 'max-w-[98vw] max-h-[98vh] w-auto h-auto object-contain drop-shadow-[0_0_60px_rgba(0,0,0,0.9)] rounded-xl'
              }`}
            />
          </div>

          {/* Bottom Center Floating Hint Pill */}
          <div className="absolute bottom-4 left-1/2 -tranzinc-x-1/2 px-5 py-2 rounded-full bg-zinc-950/90 backdrop-blur-xl border border-white/20 text-xs text-zinc-300 font-semibold shadow-2xl z-[1000000] pointer-events-none">
            Mode: <strong className="text-white uppercase">{agentZoomMode}</strong> • Click anywhere or press <kbd className="px-2 py-0.5 rounded bg-white/20 text-white font-mono text-xs ml-1">ESC</kbd> to exit full screen
          </div>
        </div>
      )}

      {planCloneName && <dialog ref={node=>{if (node && !node.open) node.showModal();}}
        aria-label="Grok voice for this plan" className="m-auto max-h-[85dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-xl bg-zinc-900 p-5 text-white"
        onCancel={()=>pendingPlanClone.current?.()}>
        <h2 className="font-semibold">Choose a Grok voice for this plan</h2>
        <GrokClonePanel defaultName={planCloneName} onReady={voice=>pendingPlanClone.current?.(voice.id)}/>
        <button type="button" className="min-h-11 underline" onClick={()=>pendingPlanClone.current?.()}>Cancel</button>
      </dialog>}

      {/* Voice Clone Studio & Model Selector Modal */}
      <VoiceCloneStudioModal
        isOpen={isVoiceCloneModalOpen}
        onClose={() => setIsVoiceCloneModalOpen(false)}
        onUseSessionVoice={voice=>{
          sampleAudioRef.current?.pause();
          setIsPlayingVoiceSample(false);
          setSessionVoice(voice);
        }}
        onVoiceCloned={({ voiceId, name, model }) => {
          setSessionVoice(undefined);
          setClonedVoiceRef('active');
          if (voiceId) {
            setClonedVoiceId(voiceId);
            try {
              sampleAudioRef.current?.pause();
              accountLocalStorage.setItem('superagent_cloned_voice_engine',model === 'grok-tts' ? 'grok-tts' : 'elevenlabs');
              if (model === 'grok-tts') {
                accountLocalStorage.removeItem('superagent_cloned_voice_audio');
                accountLocalStorage.setItem(grokVoiceStorageKey(),voiceId);
                setStudioGrokVoice(voiceId);
                toast.success(name + ' selected for this device.');
              }
              accountLocalStorage.setItem('superagent_cloned_voice_id', voiceId);
              accountLocalStorage.setItem('superagent_cloned_voice', 'active');
            } catch {}
          }
        }}
      />
    </div>
  );
}
