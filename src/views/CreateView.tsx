import { cloneFields, cloneSpeech, savedSpokenClone, type SpokenClone } from '../services/spokenClones';
import { LIP_SYNC_ACCEPT, lipSyncVideo } from '../utils/lipSyncUpload';
import { uploadWorkspaceVideo, resolvePortraitUrl } from '../services/workspaceMediaService';
import { mediaJobLibraryEntry } from '../utils/mediaJobLibrary';
import { currentPortrait, portraitOptions } from '../utils/avatarPortrait';
import AvatarAudioInfo, { canRecordAudio } from '../components/AvatarAudioInfo';
import CloneRecorder from '../components/CloneRecorder';
import { readAvatarAudio } from '../utils/audioUtils';
import {avatarAudioError, avatarAudioPolicy, SYNC_LIPSYNC, INFINITE_HD, LIPSYNC_MODELS, avatarModelOptions} from '../../shared/avatarModels';
import { ANONYMOUS_PERSONA } from '../utils/anonymousPersona';
import {Continuity} from '../components/Continuity';
import {useMode,updateMode} from '../components/StudioRouting';
import {videoEditor,automatic,routeLabel,candidates} from '../../shared/studioRouting';
import AvatarVoiceClone from '../components/AvatarVoiceClone';
import {VIDEO_UPLOAD_ACCEPT} from '../../shared/videoUploadPolicy';
import {readVideoUpload,captureLastVideoFrame} from '../utils/videoUpload';
import LatestVideoModels from '../components/LatestVideoModels';
import VideoIconSelect from '../components/VideoIconSelect';
import './VideoStudio.css';
import CompanyModelSelect from '../components/CompanyModelSelect';
import {imageModelMenu,resolveImageModelChoice} from '../../shared/imageModelMenu';
import {IMAGE_CAMERA_ANGLES,withCameraAngle,type ImageCameraAngle} from '../../shared/imageCameraAngle';
import PersonaPrimaryReferenceDialog from '../components/PersonaPrimaryReferenceDialog';
import { REFERENCE_UPLOAD_MODEL, UNASSIGNED_LIBRARY_ID } from '../../shared/studioLibrary';
import { buildStudioLibrary, libraryMediaKey, referenceUploadId, usableLibraryImage } from '../utils/studioLibrary';
import { STUDIO_LIBRARY_CHANGE, useStudioLibraryRecords } from '../services/studioLibraryService';
import './ImageStudio.css';
import ExpressionControls from '../components/ExpressionControls';
import {EXPRESSIONS,withExpression,type ExpressionId,type ExpressionIntensity} from '../../shared/personaExpression';
import CarouselImageDialog from '../components/CarouselImageDialog';
import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Clock,
  VolumeX,
  Copy,
  Sparkles,
  FileText,
  Video,
  Image as ImageIcon,
  Film,
  Wand2,
  Loader2,
  ChevronDown,
  Cpu,
  Download,
  Upload,
  Check,
  AlertCircle,
  Layout,
  Shirt,
  MapPin,
  Smile,
  CheckCircle,
  Pencil,
  ArrowUpCircle,
  History,
  Camera,
  ChevronsRight,
  UserRound,
  ChevronRight,
  MessageSquare,
  RefreshCw,
  X,
  Type,
  Mic,
  Calendar,
  Share2,
  Plus,
  Bell,
  Search,
  Play,
  Maximize2,
  Pause,
  Volume2,
  Sliders,
  FolderOpen,
  VideoOff,
  FolderHeart,
  ArrowLeft,
} from 'lucide-react';
import { AssetPickerModal } from '../components/AssetPickerModal';
import { Persona, GeneratedImage, NavActions, Tab, NavEntry } from '../types';
import PlannerView from './PlannerView';
import VoiceView from './VoiceView';
import Dubbing from '../components/Dubbing';
import SongStudio from '../components/SongStudio';
import VoiceEnhancer from '../components/VoiceEnhancer';
import { VOICE_TOOL_NAME } from '../../shared/voiceIsolation';
import type { VoiceDestination } from '../components/soundTools';
import AIToolsView from './AIToolsView';
import WebcamAvatarCreator from '../components/WebcamAvatarCreator';
import VideoSamplePreview from '../components/VideoSamplePreview';
import VideoStitcher from '../components/VideoStitcher';
import QuickStartHub, { type CreationCapabilityId } from '../components/QuickStartHub';
import {
  authFetch,
  generateImage,
  generateVideo,
  generateContent,
  enhancePrompt,
  createPrompts,
  fetchAllModelTypes,
  editImage,
  upscaleImage,
  generateAngleImage,
  ANGLE_MODELS,
  canUseReference,
  type ModelInfo,
  type GenerateImageResult,
  TTS_VOICES,
  type TTSVoice,
  fetchElevenLabsVoices,
  textToSpeech,
  generateTalkingHead,
} from '../services/imageService';
import { api } from '../services/apiService';
import { processImageFile } from '../utils/imageProcessing';
import { accountLocalStorage } from '../utils/accountStorage';
import toast from 'react-hot-toast';
import { useRef } from 'react';
import { useProMode } from '../utils/useProMode';
import type { CreationBrief, CreationOutcome } from '../types/creation';
import {
  getVideoModelType,
  pickDefaultImageModel,
  pickDefaultVideoModelForType,
} from '../../shared/mediaDefaults';

type CreateMode = 'image' | 'video' | 'talking-avatar' | 'voice' | 'stitcher' | 'ai-tools' | 'planner' | 'prompt' | 'transcript' | 'multi-scene';

const IMAGE_OUTCOMES: Array<{ id: CreationOutcome; label: string; detail: string; icon: string }> = [
  { id: 'realistic', label: 'Hyper-realistic', detail: 'Natural, photo-like results', icon: '◉' },
  { id: 'artistic', label: 'Anime / illustrated', detail: 'Stylized creative artwork', icon: '✦' },
  { id: 'fast', label: 'Fast', detail: 'Quick drafts and ideas', icon: '⚡' },
  { id: 'quality', label: 'Maximum quality', detail: 'Best available detail', icon: '◆' },
  { id: 'social', label: 'Social-ready', detail: 'Optimized for posting', icon: '▣' },
  { id: 'identity', label: 'Identity consistency', detail: 'Prioritize face accuracy', icon: '◎' },
  { id: 'adult', label: 'Adult / explicit', detail: 'Where provider policies permit', icon: '18+' },
];

const VIDEO_OUTCOMES: Array<{ id: CreationOutcome; label: string; detail: string; icon: string }> = [
  { id: 'cinematic', label: 'Cinematic', detail: 'Polished motion and framing', icon: '▶' },
  { id: 'quality', label: 'Maximum quality', detail: 'Best available fidelity', icon: '◆' },
  { id: 'fast', label: 'Fast', detail: 'Quick previews and drafts', icon: '⚡' },
  { id: 'social', label: 'Social-ready', detail: 'Short-form platform output', icon: '▣' },
  { id: 'identity', label: 'Identity consistency', detail: 'Preserve the subject', icon: '◎' },
  { id: 'adult', label: 'Adult / explicit', detail: 'Where provider policies permit', icon: '18+' },
];

function chooseModelForOutcome(models: ModelInfo[], outcome: CreationOutcome, fallback: string, video = false) {
  if (models.length === 0) return fallback;
  if (outcome === 'quality') {
    const preferred = video
      ? pickDefaultVideoModelForType(models, 'text-to-video')
      : pickDefaultImageModel(models);
    if (preferred) return preferred.id;
  }
  const terms: Record<CreationOutcome, string[]> = {
    quality: video ? ['seedance', 'veo', 'kling', 'pro', 'quality'] : ['seedream', 'gpt-image', 'nano-banana', 'pro', 'ultra'],
    realistic: ['seedream', 'realistic', 'photo', 'flux', 'gpt-image'],
    artistic: ['anime', 'illustr', 'art', 'qwen', 'flux'],
    fast: ['mini', 'flash', 'turbo', 'schnell', 'fast'],
    social: video ? ['seedance', 'mini', 'short', 'social'] : ['seedream', 'flux', 'social'],
    identity: ['identity', 'consistent', 'face', 'reference', 'pulid', 'i2v'],
    adult: ['nsfw', 'uncensored'],
    cinematic: ['seedance', 'cinematic', 'veo', 'kling', 'wan'],
  };
  const candidates = outcome === 'adult' ? models.filter(model => model.nsfw) : models;
  const scored = candidates
    .map(model => {
      const searchable = `${model.id} ${model.name} ${model.provider || ''} ${model.type || ''}`.toLowerCase();
      let score = terms[outcome].reduce((total, term, index) => total + (searchable.includes(term) ? 20 - index : 0), 0);
      if (outcome === 'identity' && model.isIdentityModel) score += 40;
      if (video && model.id.toLowerCase().includes('seedance')) score += 12;
      return { model, score };
    })
    .sort((a, b) => b.score - a.score);
  return (scored[0]?.score ? scored[0].model.id : candidates[0]?.id) || fallback || models[0].id;
}

function findRequestedModel(models: ModelInfo[], request: string) {
  const normalizedRequest = request.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!normalizedRequest) return undefined;
  const tokens = normalizedRequest.split(' ').filter(token => token.length > 1 || /^\d+$/.test(token));
  return models
    .map(model => {
      const searchable = `${model.id} ${model.name} ${model.provider || ''}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
      const exactScore = searchable.includes(normalizedRequest) ? 100 : 0;
      const tokenScore = tokens.reduce((score, token) => score + (searchable.includes(token) ? 12 : 0), 0);
      return { model, score: exactScore + tokenScore };
    })
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score)[0]?.model;
}

interface CreateViewProps {
  persona: Persona;
  personas: Persona[];
  setPersonas: React.Dispatch<React.SetStateAction<Persona[]>>;
  onSelectPersona: (id: string) => void;
  subView?: string;
  initialBrief?: CreationBrief;
  voiceTool?: VoiceDestination;
  nav: NavActions;
  billingInfo?: any;
}

const CUSTOM = 'None';
const ENVIRONMENTS = [CUSTOM, 'Luxury Hotel', 'Modern Apartment', 'Rooftop Lounge', 'Beach Resort', 'Yacht Deck', 'Upscale Restaurant', 'Private Gym', 'Beauty Studio', 'City Street', 'Penthouse'];
const OUTFITS = [CUSTOM, 'Casual Chic', 'Luxury Evening', 'Business Professional', 'Fitness Wear', 'Edgy Streetwear', 'Glamorous Gown', 'Home Lounge'];
const FRAMING = [CUSTOM, 'Portrait', 'Selfie Style', 'Full Body', 'Half Body', 'Candid', 'Cinematic'];
const MOODS = [CUSTOM, 'Confident', 'Friendly', 'Thoughtful', 'Playful', 'Professional', 'Seductive'];

const PRESET_EXPANSIONS: Record<string, string> = {
  'Golden Hour': 'warm backlit sunset lighting, soft golden highlights, long shadows',
  'Cyberpunk Neon': 'cyberpunk style, vibrant pink and cyan neon contrast glow, reflections in wet streets, nighttime vibe',
  'Studio Softbox': 'crisp professional keylight, softbox diffuse lighting, clean minimalist studio background',
  'Dramatic Chiaroscuro': 'high-contrast dramatic chiaroscuro lighting, deep shadows, strong side light highlights',
  'Sunset Silhouette': 'low-key sunset silhouette, strong orange rim lighting, dark warm ambient backlight',
  'Moody Overcast': 'moody overcast lighting, diffuse flat ambient light, cool tones, realistic shadows',
  'Vogue Cover': 'high fashion editorial vogue magazine cover style, high-end commercial fashion crop, razor-sharp focus',
  'Retro Polaroid': 'vintage Polaroid style, retro color balance, slightly faded matte shadows, raw flash photography look',
  'Cinematic Anamorphic': 'cinematic anamorphic lens flare, shallow depth of field, high-end widescreen bokeh details, 8k resolution',
  'Film Grain 35mm': 'authentic 35mm film grain texture, analog style color grading, kodak portra 400 aesthetic, realistic film look',
  'GoPro Action': 'GoPro action camera style, ultra wide-angle field of view, dynamic fish-eye perspective, immersive perspective',
  'Aerial Drone': 'high-altitude aerial drone shot, dramatic bird-eye perspective, sweeping composition',
  'Luxury Glamour': 'luxury glamour style, premium high-status details, upscale fashion elements, wealth aesthetic',
  'Athletic Dynamic': 'dynamic action sports photography, high-speed shutter, sweat skin highlights, athletic energy, motion freeze',
  'Cozy Casual': 'relaxed cozy casual style, soft morning bedroom light, warm coffee cup details, comfortable lounge aesthetic',
  'Cybernetic/Sci-Fi': 'futuristic cybernetic details, subtle holographic overlays, advanced tech implants, high-tech glow'
};

const PRESET_CATEGORIES = [
  {
    name: 'Lighting & Vibe',
    presets: ['Golden Hour', 'Cyberpunk Neon', 'Studio Softbox', 'Dramatic Chiaroscuro', 'Sunset Silhouette', 'Moody Overcast']
  },
  {
    name: 'Photography & Camera',
    presets: ['Vogue Cover', 'Retro Polaroid', 'Cinematic Anamorphic', 'Film Grain 35mm', 'GoPro Action', 'Aerial Drone']
  },
  {
    name: 'Aesthetic Niche',
    presets: ['Luxury Glamour', 'Athletic Dynamic', 'Cozy Casual', 'Cybernetic/Sci-Fi']
  }
];

type CreateModeConfig = { id: CreateMode; label: string; icon: any; gradient: string; ringClass: string; desc: string; bgImage: string }[];

const MODE_CONFIG: CreateModeConfig = [
  { id: 'image', label: 'Generate Images', icon: ImageIcon, gradient: 'from-amber-500 to-yellow-600', ringClass: 'focus:ring-amber-400', desc: 'Create persona-consistent images', bgImage: 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=300&q=80' },
  { id: 'video', label: 'Generate Videos', icon: Video, gradient: 'from-pink-600 to-orange-500', ringClass: 'focus:ring-pink-500', desc: 'Turn images into video scenes', bgImage: 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=300&q=80' },
  { id: 'talking-avatar', label: 'Talking Avatar', icon: UserRound, gradient: 'from-emerald-600 to-teal-500', ringClass: 'focus:ring-emerald-500', desc: 'Speaking avatar with voice', bgImage: 'https://images.unsplash.com/photo-1478737270239-2f02b77fc618?auto=format&fit=crop&w=300&q=80' },
  { id: 'voice', label: 'Voice', icon: Mic, gradient: 'from-amber-500 to-orange-500', ringClass: 'focus:ring-amber-500', desc: 'Generate audio and clone voice', bgImage: 'https://images.unsplash.com/photo-1478737270239-2f02b77fc618?auto=format&fit=crop&w=300&q=80' },
];

const QUICK_STYLES = [
  { id: 'beach-day',    label: 'Beach Day',     emoji: '🏖️', env: 'Beach Resort',      outfit: 'Fitness Wear',         framing: 'Full Body',   mood: 'Playful',      gradient: 'from-amber-500/20 to-orange-500/10', border: 'border-amber-500/20', glow: 'hover:shadow-amber-500/10' },
  { id: 'night-out',   label: 'Night Out',      emoji: '🌙', env: 'Upscale Restaurant', outfit: 'Luxury Evening',       framing: 'Portrait',    mood: 'Seductive',    gradient: 'from-amber-500/20 to-yellow-500/10', border: 'border-amber-500/20', glow: 'hover:shadow-amber-500/10' },
  { id: 'power-look',  label: 'Power Look',     emoji: '💼', env: 'Modern Apartment',   outfit: 'Business Professional',framing: 'Half Body',   mood: 'Confident',    gradient: 'from-slate-500/20 to-zinc-500/10', border: 'border-slate-400/20', glow: 'hover:shadow-slate-400/10' },
  { id: 'gym-session', label: 'Gym Session',    emoji: '💪', env: 'Private Gym',        outfit: 'Fitness Wear',         framing: 'Full Body',   mood: 'Confident',    gradient: 'from-red-500/20 to-rose-500/10', border: 'border-red-500/20', glow: 'hover:shadow-red-500/10' },
  { id: 'luxury-vibes',label: 'Luxury Vibes',   emoji: '✨', env: 'Penthouse',           outfit: 'Glamorous Gown',       framing: 'Full Body',   mood: 'Professional', gradient: 'from-yellow-500/20 to-amber-500/10', border: 'border-yellow-500/20', glow: 'hover:shadow-yellow-500/10' },
  { id: 'street-style',label: 'Street Style',   emoji: '🛹', env: 'City Street',         outfit: 'Edgy Streetwear',      framing: 'Candid',      mood: 'Playful',      gradient: 'from-amber-500/20 to-teal-500/10', border: 'border-amber-500/20', glow: 'hover:shadow-amber-500/10' },
];

type PostGenAction = null | 'edit' | 'upscale';

interface ImageVersion {
  imageUrl: string;
  model: string;
  promptUsed: string;
  label: string;
}

interface GeneratedEntry {
  id: string;
  imageUrl: string;
  model: string;
  promptUsed: string;
  label: string;
  timestamp: number;
}

const ASPECT_RATIO_OPTIONS = [
  { value: '1:1',  label: 'Square (1:1)' },
  { value: '16:9', label: 'Landscape (16:9)' },
  { value: '9:16', label: 'Portrait (9:16)' },
  { value: '4:5',  label: 'Instagram (4:5)' },
  { value: '5:4',  label: 'Landscape (5:4)' },
  { value: '3:2',  label: 'Photo (3:2)' },
  { value: '2:3',  label: 'Photo Portrait (2:3)' },
  { value: '21:9', label: 'Cinematic (21:9)' },
];

const VIDEO_ASPECT_RATIO_OPTIONS = [
  { value: '16:9', label: 'Landscape (16:9)' },
  { value: '9:16', label: 'Vertical / short-form (9:16)' },
  { value: '1:1', label: 'Square (1:1)' },
  { value: '4:3', label: 'Standard (4:3)' },
  { value: '2:3', label: 'Tall (2:3)' },
];

const AVATAR_FORMAT_OPTIONS = [
  { value: 'Medium Shot', label: 'Medium shot' },
  { value: 'Close Up', label: 'Close-up' },
  { value: 'Full Body', label: 'Full body' },
];

const RESOLUTION_OPTIONS: Record<string, { value: 'standard' | 'hd'; label: string }[]> = {
  venice:    [{ value: 'standard', label: 'Standard (~1024px)' }, { value: 'hd', label: 'HD (~1536px)' }],
  wavespeed: [{ value: 'standard', label: 'Standard' }],
  google:    [{ value: 'standard', label: 'Standard' }],
  openai:    [{ value: 'standard', label: 'Standard' }],
  default:   [{ value: 'standard', label: 'Standard' }, { value: 'hd', label: 'HD' }],
};

export default function CreateView({ persona, personas, setPersonas, onSelectPersona, subView, initialBrief, voiceTool, nav, billingInfo }: CreateViewProps) {
  const [isPro] = useProMode();
  const initialPersona = persona && persona.id !== 'empty' ? persona : null;
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const appliedBriefRef = useRef<string | null>(null);
  const appliedModelBriefRef = useRef<string | null>(null);


  const [localPersonaId, setLocalPersonaId] = useState<string>(initialPersona?.id || 'none');
  const [naturalLook, setNaturalLook] = useState(initialPersona?.naturalLook ?? true);
  const [identityLock, setIdentityLock] = useState(true);
  const [imageAngle,setImageAngle]=useState<ImageCameraAngle>('default');
  const [expression,setExpression]=useState<ExpressionId>('auto');
  const [expressionIntensity,setExpressionIntensity]=useState<ExpressionIntensity>('natural');

  const activePersona = useMemo(() => {
    if (localPersonaId === 'none') return ANONYMOUS_PERSONA;
    return personas.find(p => p.id === localPersonaId) || initialPersona || ANONYMOUS_PERSONA;
  }, [localPersonaId, personas, initialPersona]);

  useEffect(() => {
    if (initialPersona) {
      setLocalPersonaId(initialPersona.id);
    } else {
      setLocalPersonaId('none');
    }
  }, [initialPersona?.id]);

  useEffect(() => {
    setNaturalLook(activePersona?.naturalLook ?? true);
    setIdentityLock(true);
  }, [activePersona?.id]);

  const handleNaturalLookToggle = () => {
    const next = !naturalLook;
    setNaturalLook(next);
    if (localPersonaId !== 'none') {
      api.personas.update({ ...activePersona, naturalLook: next, identityLock }).catch(() => {
        setGlobalError('Failed to save Natural Look preference.');
      });
    }
  };

  const handleIdentityLockToggle = () => {
    const next = !identityLock;
    setIdentityLock(next);
    if (localPersonaId !== 'none') {
      api.personas.update({ ...activePersona, naturalLook, identityLock: next }).catch(() => {
        setGlobalError('Failed to save Identity Lock preference.');
      });
    }
  };

  const [mode, setMode] = useState<CreateMode>((subView as CreateMode) || 'image');

  useEffect(() => {
    if (subView && subView !== mode) {
      setMode(subView as CreateMode);
    }
  }, [subView]);

  useEffect(() => {
  }, [mode]);

  useEffect(() => {
    if (mode !== 'image') return;
    const interval = setInterval(() => {
      setActiveSlideIndex(prev => (prev + 1) % 3);
    }, 4500);
    return () => clearInterval(interval);
  }, [mode]);

  // Asset Picker Modal State for CreateView
  const [isCreateAssetPickerOpen, setIsCreateAssetPickerOpen] = useState(false);
  const [createAssetPickerCallback, setCreateAssetPickerCallback] = useState<((url: string) => void) | null>(null);
  const [createAssetPickerMediaType,setCreateAssetPickerMediaType]=useState<'image'|'video'|'all'>('all');
  const [createAssetPickerTitle, setCreateAssetPickerTitle] = useState('Select from Saved Asset Library');

  const openCreateAssetPicker = (onSelect: (url: string) => void, title = 'Select from Saved Asset Library',mediaType:'image'|'video'|'all'='all') => {
    setCreateAssetPickerCallback(() => onSelect);
    setCreateAssetPickerTitle(title);
    setCreateAssetPickerMediaType(mediaType);
    setIsCreateAssetPickerOpen(true);
  };

  const updateMode = (newMode: CreateMode) => {
    if (newMode === mode) return;
    setMode(newMode);
    nav.push({ view: 'create', subView: newMode });
  };

  const [imagePrompt, setImagePrompt] = useState(() => {
    try { return accountLocalStorage.getItem('ai_influencer_draft_prompt') || ''; } catch { return ''; }
  });
  const [activePresetChips, setActivePresetChips] = useState<string[]>([]);
  const [selectedEnv, setSelectedEnv] = useState(ENVIRONMENTS[0]);
  const [selectedOutfit, setSelectedOutfit] = useState(OUTFITS[0]);
  const [selectedFraming, setSelectedFraming] = useState(FRAMING[0]);
  const [selectedMood, setSelectedMood] = useState(MOODS[0]);
  const [multiResults, setMultiResults] = useState<GenerateImageResult[]>([]);
  const [selectedVariation, setSelectedVariation] = useState(0);
  const [imageCount, setImageCount] = useState(1);
  const [imageHistory, setImageHistory] = useState<ImageVersion[]>([]);
  const [activeHistoryIndex, setActiveHistoryIndex] = useState(0);
  const [postAction, setPostAction] = useState<PostGenAction>(null);
  const [editPrompt, setEditPrompt] = useState('');
  const [editAdditionalImage, setEditAdditionalImage] = useState<string | null>(null);
  const [editAdditionalImageName, setEditAdditionalImageName] = useState<string | null>(null);
  const [selectedEditModel, setSelectedEditModel] = useState('');
  const [selectedUpscaleModel, setSelectedUpscaleModel] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Enlarged Fullscreen Lightbox State
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [lightboxVideoUrl, setLightboxVideoUrl] = useState<string | null>(null);
  const [lightboxZoomMode, setLightboxZoomMode] = useState<'fit' | 'fill' | 'zoom'>('fit');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImageUrl(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const [refPersonaId, setRefPersonaId] = useState<string>(initialPersona?.id || 'none');
  const [refImages, setRefImages] = useState<{ id: string; url: string; name: string }[]>([]);

  const [videoPrompt, setVideoPrompt] = useState(() => {
    try { return accountLocalStorage.getItem('ai_influencer_draft_video_prompt') || ''; } catch { return ''; }
  });

  useEffect(() => {
    setRefPersonaId(initialPersona?.id || 'none');
  }, [initialPersona?.id]);
  const [videoResult, setVideoResult] = useState<{ videoUrl: string; model: string; sceneImageUrl?: string; sceneVerified?: boolean } | null>(null);
  const [isExtending, setIsExtending] = useState(false);
  const [extendResult, setExtendResult] = useState<{ videoUrl: string; model: string; sceneImageUrl?: string; sceneVerified?: boolean } | null>(null);
  const [extendError, setExtendError] = useState<string | null>(null);
  const [videoSourcePersonaId, setVideoSourcePersonaId] = useState<string>('none');
  const [videoSourceImage, setVideoSourceImage] = useState<string | null>(null);
  const [videoSourceImageName, setVideoSourceImageName] = useState<string | null>(null);
  const [videoEditProgress,setVideoEditProgress]=useState('');
  const [enhanced,setEnhanced]=useState(false);
  const [editSeconds,setEditSeconds]=useState(0);
  const [videoSourceVideo, setVideoSourceVideo] = useState<string | null>(null);
  const [videoSourceVideoName, setVideoSourceVideoName] = useState<string | null>(null);
  const [generateAudioToggle, setGenerateAudioToggle] = useState(false);
  const [videoUploadMenuOpen, setVideoUploadMenuOpen] = useState(false);

  const [textTopic, setTextTopic] = useState('');
  const [textResult, setTextResult] = useState('');
  const [sceneCount, setSceneCount] = useState(3);

  const [promptTab, setPromptTab] = useState<'create' | 'enhance'>('create');
  const [createRequest, setCreateRequest] = useState('');
  const [promptCount, setPromptCount] = useState(3);
  const [createdPrompts, setCreatedPrompts] = useState<string[]>([]);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [copiedPromptIndex, setCopiedPromptIndex] = useState<number | null>(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [uploadMenuOpen, setUploadMenuOpen] = useState(false);

  const [models, setModels] = useState<ModelInfo[]>([]);
  const [editModels, setEditModels] = useState<ModelInfo[]>([]);
  const [upscaleModels, setUpscaleModels] = useState<ModelInfo[]>([]);
  const [videoModels, setVideoModels] = useState<ModelInfo[]>([]);
  const [selectedModel, setSelectedModel] = useState('');
  const routing=useMode();
  const [imageModelChoice,setImageModelChoice]=useState('default');
  const imageModelOptions=useMemo(()=>imageModelMenu(models),[models]);
  const [selectedVideoModel, setSelectedVideoModel] = useState('');
  const [selectedOutcome, setSelectedOutcome] = useState<CreationOutcome>('quality');
  const [videoUploadBusy,setVideoUploadBusy]=useState(false);
  const [videoSubMode, setVideoSubMode] = useState<'generate' | 'edit' | 'extend'>('generate');

  useEffect(() => {
    if (!videoSubMode || videoModels.length === 0) return;
    if (videoSubMode!=='edit' && !isPro && selectedOutcome !== 'quality') {
      setSelectedVideoModel(current => chooseModelForOutcome(videoModels, selectedOutcome, current, true));
      return;
    }
    const sourceType = videoSubMode === 'edit'
      ? 'video-to-video'
      : videoSubMode === 'extend' || Boolean(videoSourceImage) || videoSourcePersonaId !== 'none'
        ? 'image-to-video'
        : 'text-to-video';
    const preferred = (videoSubMode==='edit'?videoEditor(videoModels,routing):undefined)??pickDefaultVideoModelForType(videoModels, sourceType);
    setSelectedVideoModel(preferred?.id || '');
  }, [isPro, selectedOutcome, videoSubMode, videoModels, videoSourceImage, videoSourcePersonaId,routing.adult,routing.quality]);

  const [selectedVideoAspectRatio, setSelectedVideoAspectRatio] = useState('16:9');
  const [selectedVideoDuration, setSelectedVideoDuration] = useState(5);
  const [selectedVideoResolution, setSelectedVideoResolution] = useState('720p');
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelCatalogError, setModelCatalogError] = useState(false);
  const [modelCatalogRequest, setModelCatalogRequest] = useState(0);


  const [isGenerating, setIsGenerating] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const [angleSourceImage, setAngleSourceImage] = useState<string | null>(null);
  const [angleSourceImageName, setAngleSourceImageName] = useState<string | null>(null);
  const [angleHorizontal, setAngleHorizontal] = useState(1);
  const [angleVertical, setAngleVertical] = useState(2);
  const [angleDistance, setAngleDistance] = useState(1);
  const [angleModel, setAngleModel] = useState(ANGLE_MODELS[0].id);
  const [angleResult, setAngleResult] = useState<{ imageUrl: string; model: string } | null>(null);

  const [activeQuickStyle, setActiveQuickStyle] = useState<string | null>(null);
  const [styleOptionsOpen, setStyleOptionsOpen] = useState(false);
  const [referencePickerOpen,setReferencePickerOpen]=useState(false);
  const {records: referenceRows, legacy: referenceHistory, loading: referenceLoading, error: referenceError} = useStudioLibraryRecords(referencePickerOpen);
  const referenceGroups = useMemo(() => {
    if (!referencePickerOpen) return [];
    const groups = new Map<string, {id:string; name:string; photos:string[]}>();
    for (const item of buildStudioLibrary(personas, referenceRows, referenceHistory)) {
      if ((item.mediaType && item.mediaType !== 'image') || !usableLibraryImage(item.url)) continue;
      const group = groups.get(item.personaId) || {id:item.personaId, name:item.personaName, photos:[]};
      group.photos.push(item.url);
      groups.set(group.id, group);
    }
    return Array.from(groups.values()).sort((a,b)=>a.name.localeCompare(b.name));
  }, [personas, referenceRows, referenceHistory, referencePickerOpen]);
  const [primaryReferenceOpen,setPrimaryReferenceOpen]=useState(false);
  const [personaPickerOpen, setPersonaPickerOpen] = useState(false);
  const [selectedAspectRatio, setSelectedAspectRatio] = useState('1:1');
  const [isModelModalOpen, setIsModelModalOpen] = useState(false);
  const [modelSearchQuery, setModelSearchQuery] = useState('');
  const [modelCategoryFilter, setModelCategoryFilter] = useState<'all' | 'new' | 'wiro' | 'runware' | 'featured' | 'flux' | 'google' | 'wavespeed' | 'uncensored'>('all');

  const [selectedLoras, setSelectedLoras] = useState<Array<{ model: string; weight: number; name?: string }>>([]);
  const [loraPanelOpen, setLoraPanelOpen] = useState(false);
  const [customLoraInput, setCustomLoraInput] = useState('');
  const [customLoraWeight, setCustomLoraWeight] = useState(0.85);

  const POPULAR_LORAS = useMemo(() => [
    { id: 'curn:civitai:640243@716183', name: 'Photorealism & Skin Detailer', defaultWeight: 0.85, tag: 'Realistic' },
    { id: 'curn:civitai:381781@426077', name: 'Cinematic 8K Movie Lighting', defaultWeight: 0.75, tag: 'Cinema' },
    { id: 'curn:civitai:612739@684947', name: 'High Fashion & Runway Editorial', defaultWeight: 0.8, tag: 'Fashion' },
    { id: 'curn:civitai:628330@702737', name: '35mm Vintage Film & Grain', defaultWeight: 0.7, tag: 'Vintage' },
    { id: 'curn:civitai:636270@711680', name: 'Anime & Manga Style Master', defaultWeight: 0.9, tag: 'Anime' },
  ], []);

  const filteredModels = useMemo(() => {
    return models.filter(m => {
      const q = modelSearchQuery.toLowerCase();
      const matchesSearch = !q || m.name.toLowerCase().includes(q) || (m.provider && m.provider.toLowerCase().includes(q)) || (m.description && m.description.toLowerCase().includes(q));

      if (!matchesSearch) return false;
      if (modelCategoryFilter === 'all') return true;
      if (modelCategoryFilter === 'new') return Boolean(m.isNew || m.isUpgrade);
      if (modelCategoryFilter === 'wiro') return m.id.toLowerCase().includes('wiro') || m.provider?.toLowerCase().includes('wiro');
      if (modelCategoryFilter === 'runware') return m.id.toLowerCase().includes('runware') || m.provider?.toLowerCase().includes('runware');
      if (modelCategoryFilter === 'featured') return m.id.includes('featured') || m.id.includes('imagen-4') || m.id.includes('flux') || m.id.includes('wavespeed') || m.id.includes('runware:100@1') || m.id.includes('wiro:bytedance');
      if (modelCategoryFilter === 'flux') return m.id.toLowerCase().includes('flux') || m.id.toLowerCase().includes('recraft');
      if (modelCategoryFilter === 'google') return m.id.toLowerCase().includes('google') || m.id.toLowerCase().includes('openai') || m.id.toLowerCase().includes('dall-e');
      if (modelCategoryFilter === 'wavespeed') return m.id.toLowerCase().includes('wavespeed') || m.provider?.toLowerCase().includes('wavespeed');
      if (modelCategoryFilter === 'uncensored') return Boolean(m.nsfw);
      return true;
    });
  }, [models, modelSearchQuery, modelCategoryFilter]);
  const [selectedResolution, setSelectedResolution] = useState<string>('1k');
  const audioUploadRef = useRef<HTMLInputElement | null>(null);
  const videoImageLibraryInputRef = useRef<HTMLInputElement | null>(null);
  const videoImageFilesInputRef = useRef<HTMLInputElement | null>(null);
  const videoVideoLibraryInputRef = useRef<HTMLInputElement | null>(null);
  const videoVideoFilesInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedAudio, setUploadedAudio] = useState<Awaited<ReturnType<typeof readAvatarAudio>> | null>(null);
  const [readingAudio, setReadingAudio] = useState(false);
  const [recordingAudio, setRecordingAudio] = useState(false);
  const previewToken = useRef(0);
  const [generatedFeed, setGeneratedFeed] = useState<GeneratedEntry[]>(() => {
    try {
      const saved = accountLocalStorage.getItem('ai_influencer_feed_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [focusedEntryId, setFocusedEntryId] = useState<string | null>(null);
  const [excludePersonaRef, setExcludePersonaRef] = useState(false);
  const [enhancingField, setEnhancingField] = useState<string | null>(null);

  useEffect(() => {
    try {
      accountLocalStorage.setItem('ai_influencer_draft_prompt', imagePrompt);
    } catch (e) {}
  }, [imagePrompt]);

  useEffect(() => {
    try {
      accountLocalStorage.setItem('ai_influencer_draft_video_prompt', videoPrompt);
    } catch (e) {}
  }, [videoPrompt]);

  useEffect(() => {
    try {
      if (generatedFeed.length > 0) {
        accountLocalStorage.setItem('ai_influencer_feed_history', JSON.stringify(generatedFeed.slice(0, 60)));
      }
    } catch (e) {}
  }, [generatedFeed]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        try {
          const savedFeed = accountLocalStorage.getItem('ai_influencer_feed_history');
          if (savedFeed) {
            const parsed: GeneratedEntry[] = JSON.parse(savedFeed);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setGeneratedFeed(parsed);
            }
          }
        } catch (e) {}
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleVisibilityChange);
    };
  }, []);

  // Talking Avatar specific state
  const [avatarScript, setAvatarScript] = useState('');
  const [selectedAvatarVoice, setSelectedAvatarVoice] = useState(TTS_VOICES[3].id); // Kore default
  const [providerVoices, setAllVoices] = useState<TTSVoice[]>(TTS_VOICES);
  const [localClone, setLocalClone] = useState<{personaId: string; voice: SpokenClone}>();
  const storedClone = savedSpokenClone(activePersona);
  const customVoice = localClone?.personaId === activePersona.id ? localClone.voice : storedClone;
  type AvatarVoice = TTSVoice | {id: string; engine: 'clone'; name: string; previewUrl?: string; clone: SpokenClone};
  const allVoices: AvatarVoice[] = [...providerVoices];
  if (customVoice && !['grok-tts','elevenlabs'].includes(customVoice.engine)) {
    allVoices.push({id: 'clone:' + activePersona.id, engine: 'clone', name: customVoice.name,
      previewUrl: customVoice.previewUrl, clone: customVoice});
  }

  function selectAvatarClone(voice: SpokenClone) {
    const {engine} = voice;
    if (engine === 'elevenlabs' || engine === 'grok-tts') {
      const id = engine === 'grok-tts' ? 'grok:' + voice.id : voice.id;
      setAllVoices(current => current.some(item => item.id === id) ? current : [
        ...current, {name: voice.name, id, engine, gender: '', desc: 'Cloned voice'},
      ]);
      setSelectedAvatarVoice(id);
    } else {
      setLocalClone({personaId:activePersona.id, voice});
      setSelectedAvatarVoice('clone:' + activePersona.id);
    }
  }

  function renderAvatarSpeech(voice: AvatarVoice, text: string, isPreview = false) {
    if (voice.engine === 'clone') return api.voice.generateSpeech({...cloneSpeech(voice.clone), text, isPreview});
    return textToSpeech({text, voiceName:voice.id, engine:voice.engine,
      voiceId:voice.engine === 'grok-tts' ? voice.id.slice(5) : voice.id});
  }
  const [playingPreviewId, setPlayingPreviewId] = useState<string | null>(null);

  // Talking Avatar Engine/Quality states
  const [talkingHeygenEngine, setTalkingHeygenEngine] = useState<'avatar_iv' | 'avatar_v'>('avatar_v');

  // Avatar reference image upload state
  const [uploadedAvatarImage, setUploadedAvatarImage] = useState<string | null>(null);
  const avatarImageUploadRef = useRef<HTMLInputElement | null>(null);

  // Separate result state for talking avatar to keep it independent of standard video tab
  const [talkingAvatarResult, setTalkingAvatarResult] = useState<{ videoUrl: string; model: string; sceneImageUrl?: string; sceneVerified?: boolean; legacyClip?: GeneratedImage } | null>(null);
  const [isWebcamCreatorOpen, setIsWebcamCreatorOpen] = useState(false);
  const handleWebcamCreatorComplete = async (avatarId: string, voice?: SpokenClone, portraitBase64?: string) => {
    if (voice) selectAvatarClone(voice);
    if (portraitBase64) {
      setUploadedAvatarImage(portraitBase64);
      setSelectedAvatarSource(portraitBase64);
    }
    const updated = {
      ...activePersona,
      heygenAvatarId: avatarId,
      avatar: portraitBase64 || activePersona.avatar,
      referenceImage: portraitBase64 || activePersona.referenceImage,
      ...(voice ? cloneFields(voice) : {}),
    };
    try {
      await api.updatePersonaInVault(updated as any);
      onSelectPersona(activePersona.id);
      toast.success('Webcam avatar linked to persona!');
    } catch (err) {
      console.error('Failed to link avatar:', err);
      toast.error('Failed to save avatar to database.');
    }
  };

  const useAudioFile = async (file: File) => {
    setReadingAudio(true);
    try {
      const audio = await readAvatarAudio(file);
      const issue = avatarAudioError(selectedLipSyncModel, audio.duration);
      if (issue) throw new Error(issue);
      setUploadedAudio(audio);
      setSelectedAvatarVoice('custom-upload');
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not open this audio file.');
      return false;
    } finally { setReadingAudio(false); }
  };

  useEffect(() => {
    setPlayingPreviewId(null);
    return () => { previewToken.current++; audioPreviewRef.current?.pause(); };
  }, [selectedAvatarVoice]);

  useEffect(() => {
    let live = true;
    if (mode !== 'talking-avatar') return;
    api.voice.savedGrokClones().then(({voices}) => {
      if (!live) return;
      const options = voices.map(voice => ({...voice, id:'grok:'+voice.id, engine:'grok-tts' as const, gender:'', desc:'Grok custom voice'}));
      setAllVoices(current => [...current, ...options.filter(v => !current.some(item => item.id === v.id))]);
    }).catch(() => { /* The clone panel displays team access and refresh errors. */ });
    return () => { live = false; };
  }, [mode]);

  useEffect(() => {
    fetchElevenLabsVoices().then(elVoices => {
      if (elVoices.length > 0) {
        setAllVoices(current => [...current, ...elVoices.filter(voice => !current.some(item => item.id === voice.id))]);
      }
    });
  }, []);

  const handleVoicePreview = async (e: React.MouseEvent, voice: AvatarVoice) => {
    e.stopPropagation();

    const token = ++previewToken.current;
    // Stop existing
    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current.onended = null;
    }

    if (playingPreviewId === voice.id) {
      setPlayingPreviewId(null);
      return;
    }

    const playAudio = (url: string) => {
      if (previewToken.current !== token) return;
      try {
        const audio = new Audio(url);
        audio.onended = () => {
          setPlayingPreviewId(null);
          audioPreviewRef.current = null;
        };
        audioPreviewRef.current = audio;
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch(error => {
            console.error('Playback error:', error);
            if (error.name !== 'AbortError') {
              toast.error('Preview failed to play');
            }
            setPlayingPreviewId(null);
          });
        }
        setPlayingPreviewId(voice.id);
      } catch (err) {
        console.error('Audio creation error:', err);
        toast.error('Could not initialize audio');
        setPlayingPreviewId(null);
      }
    };

    if (voice.previewUrl) {
      playAudio(voice.previewUrl);
    } else {
      // Generate short preview for Gemini/OpenAI
      const t = toast.loading(`Generating preview for ${voice.name}...`);
      try {
        setPlayingPreviewId(voice.id);
        const { audioUrl } = await renderAvatarSpeech(voice, `Hi, I'm ${voice.name}. This is my voice.`, true);
        toast.dismiss(t);
        playAudio(audioUrl);
      } catch (err) {
        toast.dismiss(t);
        toast.error('Failed to generate preview');
        setPlayingPreviewId(null);
      }
    }
  };

  const [savingClip, setSavingClip] = useState(false);
  const restoreLegacyClip = (job?: import('../services/mediaJobService').MediaJob) => {
    if (!job?.avatarReview || job.personaClientId !== activePersona.id) return false;
    const entry = mediaJobLibraryEntry(job);
    if (!entry) return false;
    if (job.avatarReview.portrait) setPortraitChoice(job.avatarReview.portrait);
    setTalkingAvatarResult({videoUrl:entry.media.url, model:job.modelId || '', legacyClip:entry.media});
    return true;
  };

  const handleGenerateTalkingAvatar = async () => {
    if (isGenerating) return;

    if (readingAudio || recordingAudio) return;
    if (selectedAvatarVoice === 'custom-upload') {
      const issue = avatarAudioError(selectedLipSyncModel, uploadedAudio?.duration || 0);
      if (issue) return toast.error(issue);
    }
    const activeModelConfig = LIPSYNC_MODELS.find(m => m.id === selectedLipSyncModel);
    const isVideoInput = activeModelConfig?.inputType === 'video';

    let portraitImage = '';
    let videoReference = '';

    if (isVideoInput) {
      videoReference = selectedAvatarVideoSource || '';
      if (!videoReference) {
        toast.error('Please upload a reference video first.');
        return;
      }
    } else {
      portraitImage = selectedAvatarSource;
      if (!portraitImage && !(activePersona as any).heygenAvatarId && selectedLipSyncModel === 'heygen') {
        toast.error('Please select a portrait or record a webcam avatar first.');
        return;
      }
      if (!portraitImage && selectedLipSyncModel !== 'heygen') {
        toast.error('Please select or upload a portrait image first.');
        return;
      }
    }

    setIsGenerating(true);
    setGlobalError(null);

    const revision = ++avatarRevision.current;
    setTalkingAvatarResult(null);
    const t = toast.loading('Initializing Talking Avatar pipeline...');
    try {
      let audioUrl = '';
      if (selectedAvatarVoice === 'custom-upload' && uploadedAudio) {
        audioUrl = uploadedAudio.url;
        toast.loading('Processing uploaded audio...', { id: t });
      } else {
        toast.loading('Generating voice from script...', { id: t });
        const voiceObj = allVoices.find(v => v.id === selectedAvatarVoice);
        if (!voiceObj) throw new Error('Choose an available voice.');
        const ttsRes = await renderAvatarSpeech(voiceObj, avatarScript);
        audioUrl = ttsRes.audioUrl;
      }

      // Load client-stored HeyGen API key if applicable
      let heygenApiKey: string | undefined = undefined;
      try {
        const prefs = JSON.parse(localStorage.getItem('ai_studio_prefs') || '{}');
        heygenApiKey = prefs.heygenApiKey || undefined;
      } catch (err) {
        console.error('Failed to load HeyGen key from local storage:', err);
      }

      toast.loading('Animating avatar face (this may take a minute)...', { id: t });
      const result = await generateTalkingHead({
        personaId: activePersona.id === 'empty' ? undefined : activePersona.id,
        portraitImage: isVideoInput ? undefined : portraitImage || undefined,
        video: isVideoInput ? videoReference : undefined,
        model: selectedLipSyncModel,
        audioUrl,
        script: selectedAvatarVoice === 'custom-upload' ? '' : avatarScript,
        voiceName: selectedAvatarVoice,
        engine: selectedLipSyncModel === SYNC_LIPSYNC ? 'fal' : selectedLipSyncModel === 'heygen' ? 'heygen' : 'wavespeed',
        heygenEngine: talkingHeygenEngine,
        heygenApiKey,
        heygenAvatarId: !portraitImage && selectedLipSyncModel === 'heygen' ? ((activePersona as any).heygenAvatarId || undefined) : undefined,
      });

      toast.success('Talking Avatar ready!', { id: t });
      if (result.videoUrl && revision === avatarRevision.current) {
        setTalkingAvatarResult(result);
      }
    } catch (err) {
      if (revision === avatarRevision.current && restoreLegacyClip((err as any)?.job)) {
        toast.dismiss(t);
        return;
      }
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'Generation failed', { id: t });
      setGlobalError(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setIsGenerating(false);
    }
  };
  const [portraitChoice, setPortraitChoice] = useState('');
  const [uploadingLipSync, setUploadingLipSync] = useState(false);
  const [recoveringAvatar, setRecoveringAvatar] = useState(false);
  const avatarRevision = useRef(0);
  const setSelectedAvatarSource = (image:string) => {
    avatarRevision.current++;
    setPortraitChoice(image);
    setTalkingAvatarResult(null);
  };
  const [selectedLipSyncModel, setSelectedLipSyncModel] = useState<string>(INFINITE_HD);
  const [uploadedAvatarVideoName, setUploadedAvatarVideoName] = useState<string | null>(null);
  const [selectedAvatarVideoSource, setSelectedAvatarVideoSource] = useState<string>('');
  const avatarVideoUploadRef = useRef<HTMLInputElement | null>(null);
  const [isGeneratingAvatar, setIsGeneratingAvatar] = useState(false);
  const [avatarResult, setAvatarResult] = useState<{ url: string; thumbnail: string } | null>(null);

  const availableImages = useMemo(() => portraitOptions([
    uploadedAvatarImage, activePersona.avatar, activePersona.referenceImage,
    // Earlier libraries stored bare image URLs.
    ...(activePersona.visualLibrary || []).map(item => typeof item === 'string' ? item : null),
  ]), [uploadedAvatarImage, activePersona.avatar, activePersona.referenceImage, activePersona.visualLibrary]);

  const selectedAvatarSource = currentPortrait(availableImages, portraitChoice);
  useEffect(() => {
    avatarRevision.current++;
    setPortraitChoice('');
    setTalkingAvatarResult(null);
    setUploadedAvatarImage(null);
    setSelectedAvatarVideoSource('');
    setUploadedAvatarVideoName(null);
  }, [activePersona.id]);

  useEffect(() => {
    if (mode !== 'talking-avatar' || !activePersona.id || activePersona.id === 'empty') return;
    let disposed = false;
    const revision = avatarRevision.current;
    const current = () => !disposed && avatarRevision.current === revision;
    const restore = async () => {
      const {listMediaJobs, getMediaJob, waitForMediaJob} = await import('../services/mediaJobService');
      const jobs = await listMediaJobs(activePersona.id);
      let latest = jobs.find(job => job.kind === 'avatar' && job.personaClientId === activePersona.id);
      if (!current() || !latest || Date.now() - Date.parse(latest.createdAt) > 86400000) return;
      if (latest.resultDeferred) latest = await getMediaJob(latest.id);
      if (!current()) return;
      if (restoreLegacyClip(latest) || latest.status === 'failed' || latest.status === 'canceled') return;
      if (latest.status !== 'succeeded') setRecoveringAvatar(true);
      const job = await waitForMediaJob(latest.id, latest);
      if (!current() || !job.result?.url) return;
      const {url,model,sceneImageUrl,sceneVerified} = job.result;
      if (sceneImageUrl) setPortraitChoice(sceneImageUrl);
      setTalkingAvatarResult({videoUrl:url, model:model || '',sceneImageUrl,sceneVerified});
    };
    void restore().catch(error => {
      if (current() && error?.job && !restoreLegacyClip(error.job)) setGlobalError(error.message);
    }).finally(() => { if (!disposed) setRecoveringAvatar(false); });
    return () => { disposed = true; setRecoveringAvatar(false); };
  }, [activePersona.id, mode]);

  useEffect(() => {
    if (!initialBrief) return;
    const briefKey = JSON.stringify(initialBrief);
    if (appliedBriefRef.current === briefKey) return;
    appliedBriefRef.current = briefKey;

    if (initialBrief.outcome) setSelectedOutcome(initialBrief.outcome);
    if (initialBrief.aspectRatio) {
      if (initialBrief.kind === 'video') setSelectedVideoAspectRatio(initialBrief.aspectRatio);
      else setSelectedAspectRatio(initialBrief.aspectRatio);
    }
    if (initialBrief.initialTool === 'lip-sync') setSelectedLipSyncModel(SYNC_LIPSYNC);
    else if (initialBrief.initialTool === 'extend-video') setVideoSubMode('extend');
    else if (initialBrief.kind === 'video') setVideoPrompt(initialBrief.prompt);
    else if (initialBrief.kind === 'talking-avatar') setAvatarScript(initialBrief.prompt);
    else setImagePrompt(initialBrief.prompt);
  }, [initialBrief]);

  const selectedReferencePersona = refPersonaId !== 'none' ? personas.find(p => p.id === refPersonaId) : null;
  const refPersonaImage = selectedReferencePersona?.referenceImage || selectedReferencePersona?.avatar || null;
  const allRefImages: string[] = Array.from(new Set([
    ...(uploadedAvatarImage ? [uploadedAvatarImage] : []),
    ...(!excludePersonaRef && refPersonaImage ? [refPersonaImage] : []),
    ...refImages.map(img => img.url),
  ])).filter(Boolean);
  const effectiveRefImage = allRefImages[0] || null;
  const hasRefImage = allRefImages.length > 0;

  const videoSourcePersonaImage = videoSourcePersonaId !== 'none' ? (personas.find(p => p.id === videoSourcePersonaId)?.referenceImage ?? null) : null;
  const effectiveVideoSourceImage = videoSourceImage || videoSourcePersonaImage || null;
  const activeVersion = imageHistory[activeHistoryIndex] || null;

  useEffect(() => {
    let current = true;
    setModelsLoading(true);
    setModelCatalogError(false);
    fetchAllModelTypes()
      .then(({ models: m, editModels: em, upscaleModels: um, videoModels: vm }) => {
        if (!current) return;
        if (!m.length && !vm.length) throw new Error('No creation models are available.');
        setModels(m);
        setEditModels(em);
        setUpscaleModels(um);
        setVideoModels(vm);
        setSelectedModel(existing => m.some(model => model.id === existing) ? existing : pickDefaultImageModel(m)?.id || '');
        if (em.length > 0) setSelectedEditModel(em[0].id);
        if (um.length > 0) setSelectedUpscaleModel(um[0].id);
        const preferredVideo = pickDefaultVideoModelForType(vm, 'text-to-video');
        if (preferredVideo) setSelectedVideoModel(existing => vm.some(model => model.id === existing) ? existing : preferredVideo.id);
      })
      .catch(() => {
        if (current) setModelCatalogError(true);
      })
      .finally(() => {
        if (current) setModelsLoading(false);
      });
    return () => { current = false; };
  }, [modelCatalogRequest]);

  useEffect(() => {
    if (mode === 'image' && models.length > 0 && imageModelChoice === 'default') {
      setSelectedModel(automatic('image',routing,false,models));
    }
    if (!isPro && mode === 'video' && videoSubMode!=='edit' && videoModels.length > 0) {
      setSelectedVideoModel(current => chooseModelForOutcome(videoModels, selectedOutcome, current, true));
    }
  }, [isPro, mode, models, selectedOutcome, videoModels, imageModelChoice,routing.adult,routing.quality]);

  useEffect(() => {
    if (!isPro || !initialBrief?.requestedModel) return;
    const briefKey = `${initialBrief.kind}:${initialBrief.requestedModel}`;
    if (appliedModelBriefRef.current === briefKey) return;
    const availableModels = initialBrief.kind === 'video' ? videoModels : models;
    if (availableModels.length === 0) return;
    const match = findRequestedModel(availableModels, initialBrief.requestedModel);
    appliedModelBriefRef.current = briefKey;
    if (!match) {
      toast(`Model “${initialBrief.requestedModel}” was not found. Your current default is selected.`);
      return;
    }
    if (initialBrief.kind === 'video') setSelectedVideoModel(match.id);
    else { setSelectedModel(match.id); setImageModelChoice(match.id); }
    toast.success(`Using ${match.name}`);
  }, [initialBrief, isPro, models, videoModels]);

  useEffect(() => {
    if (!selectedVideoModel) return;
    const selectedVideoInfo = videoModels.find(m => m.id === selectedVideoModel);
    if (!selectedVideoInfo) return;

    const isGoogle = selectedVideoInfo.provider?.toLowerCase().includes('google') || false;

    if (isGoogle) {
      if (!['16:9', '9:16', '1:1'].includes(selectedVideoAspectRatio)) {
        setSelectedVideoAspectRatio('16:9');
      }
      if (!['720p', '1080p'].includes(selectedVideoResolution)) {
        setSelectedVideoResolution('720p');
      }
    } else {
      if (!['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'].includes(selectedVideoAspectRatio)) {
        setSelectedVideoAspectRatio('16:9');
      }
      if (!['480p', '720p', '1080p', '4k'].includes(selectedVideoResolution)) {
        setSelectedVideoResolution('720p');
      }
    }
  }, [selectedVideoModel, videoModels]);

  const sortedModels = useMemo(() => {
    function getModelTopPriority(m: { id: string; name: string }): number {
      const id = (m.id || '').toLowerCase();
      const name = (m.name || '').toLowerCase();

      // 1. SeeDream 5.0 Pro (TOP DEFAULT)
      if (id.includes('seedream-v5') || name.includes('seedream 5.0 pro') || name.includes('seedream 5') || id.includes('seedream')) return 1;

      // 2. Qwen 3.0 Pro
      if (id.includes('qwen-3.0-pro') || id.includes('qwen-3-pro') || name.includes('qwen 3.0 pro') || name.includes('qwen 3')) return 2;

      // 3. GPT Image 2 / Nano Banana Pro
      if (id.includes('gpt-image') || name.includes('gpt image 2') || name.includes('gpt 2') || id.includes('nano-banana-pro') || name.includes('nano banana pro')) return 3;

      // 4. Wan 3.0 Pro / Wan 7 Pro
      if (id.includes('wan-3.0') || name.includes('wan 3.0') || id.includes('wan-2.7-pro') || id.includes('wan-7-pro') || name.includes('wan 7 pro') || name.includes('wan 2.7 pro') || id.includes('wan-2.1') || name.includes('wan')) return 4;

      // 5. Qwen 2 Pro
      if (id.includes('qwen-2.0-pro') || id.includes('qwen-2-pro') || name.includes('qwen 2 pro') || id.includes('qwen-image')) return 5;

      return 100;
    }
    return [...models].sort((a, b) => getModelTopPriority(a) - getModelTopPriority(b) || a.name.localeCompare(b.name));
  }, [models]);

  const groupedModels = useMemo(() => {
    function getModelTopPriority(m: { id: string; name: string }): number {
      const id = (m.id || '').toLowerCase();
      const name = (m.name || '').toLowerCase();

      if (id.includes('seedream-v5') || name.includes('seedream 5.0 pro') || name.includes('seedream 5') || id.includes('seedream')) return 1;
      if (id.includes('qwen-3.0-pro') || id.includes('qwen-3-pro') || name.includes('qwen 3.0 pro') || name.includes('qwen 3')) return 2;
      if (id.includes('gpt-image') || name.includes('gpt image 2') || name.includes('gpt 2') || id.includes('nano-banana-pro') || name.includes('nano banana pro')) return 3;
      if (id.includes('wan-3.0') || name.includes('wan 3.0') || id.includes('wan-2.7-pro') || id.includes('wan-7-pro') || name.includes('wan 7 pro') || name.includes('wan 2.7 pro') || id.includes('wan-2.1') || name.includes('wan')) return 4;
      if (id.includes('qwen-2.0-pro') || id.includes('qwen-2-pro') || name.includes('qwen 2 pro') || id.includes('qwen-image')) return 5;

      return 100;
    }

    const featured: ModelInfo[] = [];
    const rest: ModelInfo[] = [];

    sortedModels.forEach(m => {
      if (getModelTopPriority(m) <= 5) {
        featured.push(m);
      } else {
        rest.push(m);
      }
    });

    featured.sort((a, b) => getModelTopPriority(a) - getModelTopPriority(b));

    const groups: Record<string, ModelInfo[]> = { '🔥 Featured Models': featured };
    rest.forEach(m => {
      const g = m.provider || 'Other';
      if (!groups[g]) groups[g] = [];
      groups[g].push(m);
    });

    return groups;
  }, [sortedModels]);

  const groupedEditModels = useMemo(() => {
    const groups: Record<string, ModelInfo[]> = {};
    editModels.forEach(m => { if (!groups[m.provider]) groups[m.provider] = []; groups[m.provider].push(m); });
    return groups;
  }, [editModels]);

  const groupedUpscaleModels = useMemo(() => {
    const groups: Record<string, ModelInfo[]> = {};
    upscaleModels.forEach(m => { if (!groups[m.provider]) groups[m.provider] = []; groups[m.provider].push(m); });
    return groups;
  }, [upscaleModels]);

  const groupedVideoModels = useMemo(() => {
    const t2v: Record<string, ModelInfo[]> = {};
    const i2v: Record<string, ModelInfo[]> = {};
    const v2v: Record<string, ModelInfo[]> = {};
    videoModels.forEach(m => {
      const modelType = getVideoModelType(m);
      const target = modelType === 'video-to-video' ? v2v : (modelType === 'image-to-video' ? i2v : t2v);
      if (!target[m.provider]) target[m.provider] = [];
      target[m.provider].push(m);
    });
    return { t2v, i2v, v2v };
  }, [videoModels]);

  const selectedModelInfo = useMemo(() => models.find(m => m.id === selectedModel), [models, selectedModel]);

  const resolutionOpts = useMemo(() => {
    const opts = [{ value: '1k', label: '1K Resolution' }];
    if (!selectedModel) return opts;
    const mid = selectedModel.toLowerCase();
    if (mid==='google:nano-banana-3') return ['1k','2k','4k','8k'].map(value=>({value,label:value.toUpperCase()}));
    if (mid.includes('venice') || mid.includes('flux') || mid.includes('ultra') || mid.includes('dev') || mid.includes('pro')) {
      opts.push({ value: '2k', label: '2K Resolution' });
    }
    if (mid.includes('venice') || mid.includes('ultra') || mid.includes('dev')) {
      opts.push({ value: '4k', label: '4K Resolution' });
    }
    return opts;
  }, [selectedModel]);

  useEffect(() => {
    if (!resolutionOpts.some(o => o.value === selectedResolution)) {
      setSelectedResolution('1k');
    }
  }, [selectedModel, resolutionOpts, selectedResolution]);
  const isI2VModel = getVideoModelType(videoModels.find(model => model.id === selectedVideoModel) || { id: selectedVideoModel }) === 'image-to-video';

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const saveMediaToLibrary = async (media: GeneratedImage) => {
    setSaved(false);
    setGlobalError(null);
    const group = personas.some(p=>p.id===activePersona.id) ? activePersona.id : UNASSIGNED_LIBRARY_ID;
    try {
      const persisted = await api.images.create(group, media);
      window.dispatchEvent(new Event(STUDIO_LIBRARY_CHANGE));
      setPersonas(prev => prev.map(p => p.id === group
        ? { ...p, visualLibrary: [...(p.visualLibrary || []).filter(item => item.id !== persisted.id), persisted] }
        : p));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Could not save to the library. Please try again.');
    }
  };

  const handleImageGenerate = async () => {
    if (!selectedModel) return;
    setIsGenerating(true);
    setGlobalError(null);
    setMultiResults([]);
    setSelectedVariation(0);
    setImageHistory([]);
    setActiveHistoryIndex(0);
    setPostAction(null);
    setActionError(null);

    try {
      const isIdentityModel = selectedModelInfo?.isIdentityModel ?? false;
      const allRefs = Array.from(new Set([
        ...(uploadedAvatarImage ? [uploadedAvatarImage] : []),
        ...allRefImages,
        ...(activePersona.referenceImage ? [activePersona.referenceImage] : [])
      ])).filter(Boolean);
      const resolvedRef = allRefs[0] || undefined;
      const extraRefs = allRefs.slice(1);

      if (isIdentityModel && !resolvedRef) {
        setGlobalError('This model requires a face reference image. Please upload a photo or set a reference image on your persona profile.');
        setIsGenerating(false);
        return;
      }

      const personaWithRef = resolvedRef ? { ...activePersona, referenceImage: resolvedRef } : { ...activePersona, referenceImage: undefined };
      const result = await generateImage({
        persona: personaWithRef,
        modelId: selectedModel,
        environment: selectedEnv,
        outfitStyle: selectedOutfit,
        framing: selectedFraming,
        mood: selectedMood,
        additionalInstructions: withCameraAngle(withExpression([imagePrompt.trim(), activePresetChips.map(c => PRESET_EXPANSIONS[c]).filter(Boolean).join(', ')].filter(Boolean).join(', '),expression,expressionIntensity),imageAngle),
        additionalImages: extraRefs.length > 0 ? extraRefs : undefined,
        naturalLook,
        identityLock,
        count: imageCount,
        aspectRatio: selectedAspectRatio,
        resolution: selectedResolution,
        lora: selectedLoras.length > 0 ? selectedLoras.map(l => ({ model: l.model, weight: l.weight })) : undefined,
      });

      const now = Date.now();
      if (Array.isArray(result)) {
        const entries: GeneratedEntry[] = result.map((r, i) => ({
          id: `img-${now}-${i}`,
          imageUrl: r.imageUrl,
          model: r.model,
          promptUsed: r.promptUsed || imagePrompt || '',
          label: `Variation ${i + 1}`,
          timestamp: now,
        }));
        setGeneratedFeed(prev => [...entries, ...prev]);
        setFocusedEntryId(entries[0].id);
        setMultiResults(result);
        setSelectedVariation(0);
        const version: ImageVersion = { imageUrl: result[0].imageUrl, model: result[0].model, promptUsed: result[0].promptUsed || imagePrompt || '', label: 'Variation 1' };
        setImageHistory([version]);
        setActiveHistoryIndex(0);

        try {
          const raw = accountLocalStorage.getItem('ai_influencer_gallery');
          const gallery = raw ? JSON.parse(raw) : [];
          result.forEach((r, i) => {
            gallery.unshift({
              id: `img-${now}-${i}`,
              url: r.imageUrl,
              prompt: r.promptUsed || imagePrompt || '',
              timestamp: now,
              model: r.model || selectedModel,
              mediaType: 'image',
              personaId: activePersona.id,
            });
          });
          accountLocalStorage.setItem('ai_influencer_gallery', JSON.stringify(gallery.slice(0, 100)));
        } catch (e) {}
      } else {
        const entry: GeneratedEntry = {
          id: `img-${now}-0`,
          imageUrl: result.imageUrl,
          model: result.model,
          promptUsed: result.promptUsed || imagePrompt || '',
          label: 'Generated',
          timestamp: now,
        };
        setGeneratedFeed(prev => [entry, ...prev]);
        setFocusedEntryId(entry.id);
        const version: ImageVersion = { imageUrl: result.imageUrl, model: result.model, promptUsed: result.promptUsed || imagePrompt || '', label: 'Original' };
        setImageHistory([version]);
        setActiveHistoryIndex(0);

        try {
          const raw = accountLocalStorage.getItem('ai_influencer_gallery');
          const gallery = raw ? JSON.parse(raw) : [];
          gallery.unshift({
            id: `img-${now}-0`,
            url: result.imageUrl,
            prompt: result.promptUsed || imagePrompt || '',
            timestamp: now,
            model: result.model || selectedModel,
            mediaType: 'image',
            personaId: activePersona.id,
          });
          accountLocalStorage.setItem('ai_influencer_gallery', JSON.stringify(gallery.slice(0, 100)));
        } catch (e) {}
      }
    } catch (err: unknown) {
      setGlobalError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleEdit = async () => {
    if (!activeVersion?.imageUrl || !editPrompt.trim() || !selectedEditModel) return;
    setIsProcessing(true);
    setActionError(null);
    try {
      const data = await editImage(activeVersion.imageUrl, editPrompt, selectedEditModel, editAdditionalImage || undefined);
      const newResult = { imageUrl: data.imageUrl, model: data.model, promptUsed: editPrompt };
      const editLabel = `Edit ${imageHistory.filter(v => v.label.startsWith('Edit')).length + 1}`;
      const version: ImageVersion = { imageUrl: data.imageUrl, model: data.model, promptUsed: editPrompt, label: editLabel };
      const newHistory = [...imageHistory, version];
      setImageHistory(newHistory);
      setActiveHistoryIndex(newHistory.length - 1);
      const now = Date.now();
      const entry: GeneratedEntry = { id: `edit-${now}`, imageUrl: data.imageUrl, model: data.model, promptUsed: editPrompt, label: editLabel, timestamp: now };
      setGeneratedFeed(prev => [entry, ...prev]);
      setFocusedEntryId(entry.id);
      setPostAction(null);
      setEditPrompt('');
      setEditAdditionalImage(null);
      setEditAdditionalImageName(null);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Editing failed.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpscale = async () => {
    if (!activeVersion?.imageUrl || !selectedUpscaleModel) return;
    setIsProcessing(true);
    setActionError(null);
    try {
      const data = await upscaleImage(activeVersion.imageUrl, selectedUpscaleModel);
      const newResult = { imageUrl: data.imageUrl, model: data.model, promptUsed: activeVersion.promptUsed };
      const upscaleLabel = `Upscale ${imageHistory.filter(v => v.label.startsWith('Upscale')).length + 1}`;
      const version: ImageVersion = { imageUrl: data.imageUrl, model: data.model, promptUsed: activeVersion.promptUsed, label: upscaleLabel };
      const newHistory = [...imageHistory, version];
      setImageHistory(newHistory);
      setActiveHistoryIndex(newHistory.length - 1);
      const now = Date.now();
      const entry: GeneratedEntry = { id: `upscale-${now}`, imageUrl: data.imageUrl, model: data.model, promptUsed: activeVersion.promptUsed, label: upscaleLabel, timestamp: now };
      setGeneratedFeed(prev => [entry, ...prev]);
      setFocusedEntryId(entry.id);
      setPostAction(null);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Upscaling failed.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleVideoGenerate = async () => {
    if (!selectedVideoModel || !videoPrompt.trim()) return;
    setIsGenerating(true);setVideoEditProgress('Checking video…');
    setGlobalError(null);
    setVideoResult(null);
    setExtendResult(null);
    setExtendError(null);

    const selectedVideoInfo = videoModels.find(m => m.id === selectedVideoModel);
    const selectedVideoType = getVideoModelType(selectedVideoInfo || { id: selectedVideoModel });
    const isI2V = selectedVideoType === 'image-to-video';
    const isV2V = selectedVideoType === 'video-to-video';

    try {
      const effectiveRef = videoSourceVideo || videoSourceImage || (videoSourcePersonaId !== 'none' ? personas.find(p => p.id === videoSourcePersonaId)?.referenceImage : null);
      const sourceImg = isV2V ? undefined : effectiveVideoSourceImage || videoSourceImage || effectiveRef || undefined;
      const sourceVid = videoSourceVideo || (effectiveRef?.startsWith('blob:') || effectiveRef?.startsWith('data:video') ? effectiveRef : undefined) || sourceImg;

      if (isI2V && !sourceImg && !effectiveRef) {
        throw new Error('Image-to-video models require a source image. Select a persona or upload an image.');
      }
      if (videoSubMode==='edit' && !isV2V)throw Error('Choose a video editing model.');
      if (videoSubMode==='edit' && !videoSourceVideo) throw new Error('Upload a video to edit.');
      if (isV2V && !sourceVid && !sourceImg && !effectiveRef) {
        throw new Error('Video-to-video/editing models require an uploaded source reference.');
      }

      const supportsAspectRatio = selectedVideoInfo?.supportedProperties?.some(p => ['aspect_ratio', 'aspectRatio', 'ratio'].includes(p)) ?? false;
      const supportsDuration = selectedVideoInfo?.supportedProperties?.some(p => ['duration', 'length', 'seconds'].includes(p)) ?? false;
      const supportsResolution = selectedVideoInfo?.supportedProperties?.some(p => ['resolution', 'quality', 'size'].includes(p)) ?? false;

      const data = await generateVideo(
        withExpression(videoPrompt,expression,expressionIntensity),
        selectedVideoModel,
        sourceImg,
        identityLock,
        naturalLook,
        supportsAspectRatio ? selectedVideoAspectRatio : undefined,
        supportsDuration ? selectedVideoDuration : undefined,
        supportsResolution ? selectedVideoResolution : undefined,
        isV2V ? sourceVid : undefined,
        generateAudioToggle,
        undefined,
        videoSourcePersonaId !== 'none' ? videoSourcePersonaId : undefined,setVideoEditProgress,enhanced
      );
      setVideoResult(data);
    } catch (err: unknown) {
      setGlobalError(err instanceof Error ? err.message : 'Video generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleExtendVideo = async () => {
    const extensionSource=videoSourceVideo||videoResult?.videoUrl;
    if (!extensionSource || !selectedVideoModel) return;
    setIsExtending(true);
    setExtendError(null);
    setExtendResult(null);
    try {
      let frameDataUrl:string;
      if(videoSourceVideo){
        try{frameDataUrl=await captureLastVideoFrame(extensionSource)}catch(error){
          if(/^(data:|blob:)/.test(extensionSource))throw error;
          const response=await authFetch('/api/extract-last-frame',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({videoUrl:extensionSource})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not read the final video frame');frameDataUrl=data.frameDataUrl;
        }
      }else{
        const response=await authFetch('/api/extract-last-frame',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({videoUrl:extensionSource})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not read the final video frame');frameDataUrl=data.frameDataUrl;
      }

      const selectedVideoInfo = videoModels.find(m => m.id === selectedVideoModel);
      const supportsAspectRatio = selectedVideoInfo?.supportedProperties?.some(p => ['aspect_ratio', 'aspectRatio', 'ratio'].includes(p)) ?? false;
      const supportsDuration = selectedVideoInfo?.supportedProperties?.some(p => ['duration', 'length', 'seconds'].includes(p)) ?? false;
      const supportsResolution = selectedVideoInfo?.supportedProperties?.some(p => ['resolution', 'quality', 'size'].includes(p)) ?? false;

      const data = await generateVideo(
        withExpression(videoPrompt,expression,expressionIntensity),
        selectedVideoModel,
        frameDataUrl,
        identityLock,
        naturalLook,
        supportsAspectRatio ? selectedVideoAspectRatio : undefined,
        supportsDuration ? selectedVideoDuration : undefined,
        supportsResolution ? selectedVideoResolution : undefined
      );
      setExtendResult(data);
      setVideoResult(data);
    } catch (err: unknown) {
      setExtendError(err instanceof Error ? err.message : 'Video extension failed.');
    } finally {
      setIsExtending(false);
    }
  };

  const handleSaveExtendedVideo = () => {
    if (!extendResult?.videoUrl) return;
    const media: GeneratedImage = {
      id: `vid-ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      url: extendResult.videoUrl,
      prompt: `Extended: ${videoPrompt}`,
      timestamp: Date.now(),
      model: extendResult.model,
      mediaType: 'video',
    };
    saveMediaToLibrary(media);
  };

  const handleTextGenerate = async () => {
    if (!textTopic.trim()) return;
    setIsGenerating(true);
    setGlobalError(null);
    setTextResult('');

    try {
      let result: string;
      if (mode === 'prompt') {
        result = await enhancePrompt(textTopic);
      } else {
        const contentType = mode as 'transcript' | 'multi-scene';
        result = await generateContent(
          contentType,
          textTopic,
          { name: persona.name, niche: persona.niche, tone: persona.tone, platform: persona.platform, bio: persona.bio },
          contentType === 'multi-scene' ? sceneCount : undefined
        );
      }
      setTextResult(result);
    } catch (err: unknown) {
      const fallback = mode === 'prompt' ? 'Prompt enhancement failed.' : 'Content generation failed.';
      setGlobalError(err instanceof Error ? err.message : fallback);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCreatePrompts = async () => {
    if (!createRequest.trim()) return;
    setIsCreating(true);
    setCreateError(null);
    setCreatedPrompts([]);
    try {
      const prompts = await createPrompts({
        request: createRequest,
        count: promptCount,
        persona: {
          name: persona.name,
          niche: persona.niche,
          tone: persona.tone,
          visualStyle: persona.visualStyle,
          platform: persona.platform,
        },
      });
      setCreatedPrompts(prompts);
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : 'Prompt creation failed.');
    } finally {
      setIsCreating(false);
    }
  };

  const copyPrompt = (text: string, index: number) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedPromptIndex(index);
      setTimeout(() => setCopiedPromptIndex(null), 1800);
    }).catch(() => {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      try { document.execCommand('copy'); } catch (_) {}
      document.body.removeChild(el);
      setCopiedPromptIndex(index);
      setTimeout(() => setCopiedPromptIndex(null), 1800);
    });
  };

  const handleAngleGenerate = async () => {
    const sourceImg = angleSourceImage || persona.referenceImage || null;
    if (!sourceImg) return;
    setIsGenerating(true);
    setGlobalError(null);
    setAngleResult(null);
    try {
      const data = await generateAngleImage({
        imageBase64: sourceImg,
        modelId: angleModel,
        horizontalAngle: String(angleHorizontal),
        verticalAngle: String(angleVertical),
        distance: String(angleDistance),
      });
      setAngleResult(data);
    } catch (err: unknown) {
      setGlobalError(err instanceof Error ? err.message : 'Angle generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddRefImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      setRefImages(prev => [...prev, { id: `ri-${Date.now()}-${Math.random().toString(36).slice(2,5)}`, url, name: file.name }]);
    };
    reader.readAsDataURL(file);
  };

  const applyQuickStyle = (qs: typeof QUICK_STYLES[0]) => {
    setSelectedEnv(qs.env);
    setSelectedOutfit(qs.outfit);
    setSelectedFraming(qs.framing);
    setSelectedMood(qs.mood);
    setActiveQuickStyle(qs.id);
  };

  const clearQuickStyle = () => setActiveQuickStyle(null);

  const handleEnhanceField = async (text: string, setter: (v: string) => void, fieldKey: string) => {
    if (!text.trim() || enhancingField) return;
    setEnhancingField(fieldKey);
    try {
      const enhanced = await enhancePrompt(text);
      setter(enhanced);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Enhancement failed.');
    } finally {
      setEnhancingField(null);
    }
  };

  const handleSaveAngleImage = () => {
    if (!angleResult?.imageUrl) return;
    const media: GeneratedImage = {
      id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      url: angleResult.imageUrl,
      prompt: `Angle: ${angleHorizontal}, ${angleVertical}, ${angleDistance}`,
      timestamp: Date.now(),
      model: angleResult.model,
    };
    saveMediaToLibrary(media);
  };

  const handleSaveImage = () => {
    if (!activeVersion?.imageUrl) return;
    const media: GeneratedImage = {
      id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      url: activeVersion.imageUrl,
      prompt: activeVersion.promptUsed || imagePrompt || '',
      timestamp: Date.now(),
      environment: selectedEnv,
      outfit: selectedOutfit,
      framing: selectedFraming,
      model: activeVersion.model,
    };
    saveMediaToLibrary(media);
  };

  const handleSaveVideo = () => {
    if (!videoResult?.videoUrl) return;
    const media: GeneratedImage = {
      id: `vid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      url: videoResult.videoUrl,
      prompt: videoPrompt || '',
      timestamp: Date.now(),
      model: videoResult.model,
      mediaType: 'video',
    };
    saveMediaToLibrary(media);
  };

  const handleFileUpload = (setter: (v: string | null) => void, nameSetter: (v: string | null) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type.startsWith('video/') || /\.(mp4|mov|webm|mkv|avi|m4v)$/i.test(file.name)) {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      const objectUrl = URL.createObjectURL(file);
      video.src = objectUrl;
      let captured = false;

      const finishCapture = (dataUrl: string) => {
        if (captured) return;
        captured = true;
        setter(dataUrl);
        nameSetter(file.name);
      };

      video.onloadeddata = () => {
        video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
      };
      video.onseeked = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 1024;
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
        if (ctx) {
          ctx.drawImage(video, 0, 0, w, h);
          finishCapture(canvas.toDataURL('image/jpeg', 0.85));
        } else {
          finishCapture(objectUrl);
        }
      };
      video.onerror = () => finishCapture(objectUrl);
      setTimeout(() => finishCapture(objectUrl), 1500);
    } else if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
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
            setter(canvas.toDataURL('image/jpeg', 0.85));
          } else {
            setter(ev.target?.result as string);
          }
          nameSetter(file.name);
        };
        img.onerror = () => {
          setter(ev.target?.result as string);
          nameSetter(file.name);
        };
        img.src = ev.target?.result as string;
      };
      reader.readAsDataURL(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        setter(reader.result as string);
        nameSetter(file.name);
      };
      reader.readAsDataURL(file);
    }
  };

  const downloadFile = (url: string, ext: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${persona.name.replace(/\s+/g, '_')}_${Date.now()}.${ext}`;
    if (ext === 'mp4') a.target = '_blank';
    a.click();
  };

  const currentModeConfig = MODE_CONFIG.find(m => m.id === mode)!;

  const renderModelSelect = (
    value: string,
    onChange: (v: string) => void,
    grouped: Record<string, ModelInfo[]>,
    showRefWarning = false,
    showLabel = true
  ) => {
    const allModels = Object.values(grouped).flat();
    const selectedInfo = allModels.find(m => m.id === value);
    return (
      <div className="space-y-1.5">
        {showLabel && (
          <label className="text-xs font-bold text-[var(--text-tertiary)] uppercase flex items-center gap-1.5">
            <Cpu className="w-3 h-3" /> AI Model
          </label>
        )}
        {modelsLoading ? (
          <div className="flex items-center gap-2 px-3 py-2.5 bg-[var(--bg-elevated)] rounded-xl text-sm text-[var(--text-secondary)]">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading models...
          </div>
        ) : (
          <div className="relative">
            <CompanyModelSelect
              value={value}
              onChange={e => onChange(e.target.value)}
              className="w-full bg-[var(--bg-elevated)] border-[var(--border-default)] rounded-xl px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-[var(--accent-primary)] outline-none appearance-none pr-10"
            >
              {Object.entries(grouped).map(([provider, providerModels]) => (
                <optgroup key={provider} label="All models">
                  {providerModels.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name}{m.releaseLabel ? ` ✨ ${m.releaseLabel}` : ''}{m.price > 0 ? (billingInfo?.isCreator ? ` ($${m.price.toFixed(3)})` : ` (${m.price} credits)`) : ' (Free)'}{m.nsfw ? ' 🔞' : ''}{showRefWarning && hasRefImage && !canUseReference(m, models) ? ' ⚠ No ref support' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </CompanyModelSelect>
          </div>
        )}
        {selectedInfo?.nsfw && (
          <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
            🔞 Uncensored — NSFW content enabled
          </span>
        )}
      </div>
    );
  };

  const renderVideoModelSelect = () => {
    const { t2v, i2v, v2v } = groupedVideoModels;
    const selectedVideoInfo = videoModels.find(m => m.id === selectedVideoModel);
    return (
      <div className="space-y-1.5">
        <label className="text-xs font-bold text-[var(--text-tertiary)] uppercase flex items-center gap-1.5">
          <Cpu className="w-3 h-3" /> Video Model
        </label>
        {modelsLoading ? (
          <div className="flex items-center gap-2 px-3 py-2.5 bg-[var(--bg-elevated)] rounded-xl text-sm text-[var(--text-secondary)]">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading models...
          </div>
        ) : (
          <div className="relative">
            <CompanyModelSelect
              value={selectedVideoModel}
                  data-video-model-select
                  aria-label="Video model"
              onChange={e => setSelectedVideoModel(e.target.value)}
              className="w-full bg-[var(--bg-elevated)] border-[var(--border-default)] rounded-xl px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-pink-500 outline-none appearance-none pr-10"
            >
              {Object.keys(t2v).length > 0 && (
                <optgroup label="Text-to-Video">
                  {Object.entries(t2v).map(([provider, ms]) =>
                    ms.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.name}{m.releaseLabel ? ` ✨ ${m.releaseLabel}` : ''}{m.price > 0 ? (billingInfo?.isCreator ? ` $${m.price.toFixed(3)}` : ` ${m.price} credits`) : ' Free'}{m.nsfw ? ' 🔞' : ''}
                      </option>
                    ))
                  )}
                </optgroup>
              )}
              {Object.keys(i2v).length > 0 && (
                <optgroup label="Image-to-Video">
                  {Object.entries(i2v).map(([provider, ms]) =>
                    ms.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.name}{m.releaseLabel ? ` ✨ ${m.releaseLabel}` : ''}{m.price > 0 ? (billingInfo?.isCreator ? ` $${m.price.toFixed(3)}` : ` ${m.price} credits`) : ' Free'}{m.nsfw ? ' 🔞' : ''}
                      </option>
                    ))
                  )}
                </optgroup>
              )}
              {Object.keys(v2v).length > 0 && (
                <optgroup label="Video-to-Video">
                  {Object.entries(v2v).map(([provider, ms]) =>
                    ms.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.name}{m.releaseLabel ? ` ✨ ${m.releaseLabel}` : ''}{m.price > 0 ? (billingInfo?.isCreator ? ` $${m.price.toFixed(3)}` : ` ${m.price} credits`) : ' Free'}{m.nsfw ? ' 🔞' : ''}
                      </option>
                    ))
                  )}
                </optgroup>
              )}
            </CompanyModelSelect>
          </div>
        )}
        {selectedVideoInfo?.nsfw && (
          <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
            🔞 Uncensored — NSFW content enabled
          </span>
        )}
      </div>
    );
  };

  const renderChipSelector = (
    label: string,
    Icon: typeof Layout,
    value: string,
    onChange: (v: string) => void,
    options: string[],
    accentClass = 'bg-[var(--gradient-primary)]'
  ) => (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <Icon className="w-3 h-3 text-[var(--text-tertiary)]" />
        <span className="text-xs font-bold text-[var(--text-tertiary)] uppercase tracking-wide">{label}</span>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
        {options.map(o => {
          const active = value === o;
          return (
            <button
              key={o}
              onClick={() => { onChange(o); clearQuickStyle(); }}
              className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold transition-all border ${
                active
                  ? `${accentClass} text-white border-transparent shadow-sm`
                  : 'bg-white/5 border-white/10 text-[var(--text-secondary)] hover:bg-white/10 hover:text-white'
              }`}
            >
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );

    const HERO_SLIDES = [
    {
      title: "Nano Banana Pro",
      desc: "Create hyper-consistent digital creator portraits with cinematic lighting and custom outfits.",
      image: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80",
      thumbnails: [
        "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=250&h=350&q=80",
        "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=250&h=350&q=80",
        "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=250&h=350&q=80",
        "https://images.unsplash.com/photo-1501196354995-cbb51c65aaea?auto=format&fit=crop&w=250&h=350&q=80"
      ],
      badge: "Face-Consistent",
      badgeColor: "bg-amber-500/10 text-amber-400 border-amber-500/20"
    },
    {
      title: "Flux 1.1 Pro",
      desc: "Produce ultra-detailed editorial photoshoots with complex text prompts and structures.",
      image: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=1200&q=80",
      thumbnails: [
        "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=250&h=350&q=80",
        "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=250&h=350&q=80",
        "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=250&h=350&q=80",
        "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=250&h=350&q=80"
      ],
      badge: "Ultra Quality",
      badgeColor: "bg-[var(--accent-muted)] text-[var(--accent-primary)] border-[var(--border-strong)]"
    },
    {
      title: "Imagen 4 Ultra",
      desc: "Outstanding photorealism and spatial coherence under complex multi-subject descriptions.",
      image: "https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=1200&q=80",
      thumbnails: [
        "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=250&h=350&q=80",
        "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=250&h=350&q=80",
        "https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?auto=format&fit=crop&w=250&h=350&q=80",
        "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=250&h=350&q=80"
      ],
      badge: "Photorealistic",
      badgeColor: "bg-amber-500/10 text-amber-400 border-amber-500/20"
    }
  ];

  const renderImageMode = () => {
    const selectedReferencePersona = refPersonaId !== 'none' ? personas.find(p => p.id === refPersonaId) : null;
    const reference = selectedReferencePersona?.referenceImage || selectedReferencePersona?.avatar;
    const busy = isGenerating || isProcessing;
    const missingReference = Boolean(selectedModelInfo?.isIdentityModel && !effectiveRefImage && !activePersona.referenceImage && !uploadedAvatarImage);
    const canGenerate = Boolean(imagePrompt.trim() && selectedModel && !modelsLoading && !busy && !missingReference);
    const unitPrice = selectedModelInfo?.resolutionPrices?.[selectedResolution] ?? selectedModelInfo?.price ?? 0;
    const cost = unitPrice * imageCount;
    const costLabel = modelsLoading ? 'Checking cost…' : !selectedModel ? 'Choose an image model' : cost > 0 ? billingInfo?.isCreator ? `$${cost.toFixed(3)} estimated` : `${cost} credits estimated` : 'No generation charge shown';
    return (
      <div className="image-studio-workspace">
        <section className="image-studio-brief" aria-label="Create a photo">
          <div className="image-studio-fields">
          <div className="image-studio-persona-and-model">
          <div className="image-studio-persona">
            {selectedReferencePersona ? <button type="button" className="image-studio-persona-photo" onClick={()=>setPrimaryReferenceOpen(true)} aria-label="Change reference photo" title="Change reference photo">{reference ? <img src={reference} alt=""/> : <UserRound size={24}/>}<span>Change</span></button> : <UserRound aria-hidden="true" size={24}/> }
            <div>
              <label htmlFor="image-persona" className="sr-only">Who's in your photo?</label>
              <select id="image-persona" value={refPersonaId} onChange={e => { const id=e.target.value; setRefPersonaId(id); setLocalPersonaId(id); onSelectPersona(id==='none'?'empty':id); }}>
                <option value="none">Create without a persona</option>
                {personas.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          </div>

          </div>
          <div className="image-studio-prompt">
            <label htmlFor="image-description" className="sr-only">Describe your photo</label>
            <textarea id="image-description" value={imagePrompt} onChange={e => setImagePrompt(e.target.value)} placeholder="describe your scene here" />

          </div>
          <div className="image-studio-composition">
          <label className="image-studio-model-select" htmlFor="image-model"><span>Model</span>
            <CompanyModelSelect id="image-model" aria-label="Model" value={imageModelChoice} disabled={modelsLoading} onChange={e=>{setImageModelChoice(e.target.value);setSelectedModel(resolveImageModelChoice(models,e.target.value));}}>
              <option value="default">Auto · {routeLabel(automatic('image',routing,false,models))||'Unavailable'}</option>
              <optgroup label="Latest OpenAI, Gemini & Seedream">{imageModelOptions.latest.map(model=><option key={model.id} value={model.id} data-nsfw={model.nsfw}>{model.name}</option>)}</optgroup>
              <optgroup label="All models">{imageModelOptions.other.map(model=><option key={model.id} value={model.id} data-nsfw={model.nsfw}>{model.name}</option>)}</optgroup>
            </CompanyModelSelect>
          </label>
          <label className="image-studio-field" htmlFor="image-shape">Photo shape
            <select id="image-shape" value={selectedAspectRatio} onChange={e => setSelectedAspectRatio(e.target.value)}>
              {[...ASPECT_RATIO_OPTIONS, {value:'4:3',label:'Landscape (4:3)'}].map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          <label className="image-studio-field" htmlFor="image-resolution">Resolution
            <select id="image-resolution" value={selectedResolution} onChange={e => setSelectedResolution(e.target.value)}>
              {resolutionOpts.map(o => <option key={o.value} value={o.value}>{o.value.toUpperCase()}</option>)}
            </select>
          </label>
          </div>

          <div>
            <button type="button" className="image-studio-upload" onClick={()=>setReferencePickerOpen(true)}><Plus size={16} aria-hidden="true"/> Add references <span>(optional)</span></button>
            {refImages.length > 0 && <div className="image-studio-references">{refImages.map(ref => <div key={ref.id}><img src={ref.url} alt={ref.name} /><button type="button" aria-label={`Remove ${ref.name}`} onClick={() => setRefImages(prev => prev.filter(r => r.id!==ref.id))}><X size={14}/></button></div>)}</div>}
          </div>

          </div>
          <div className="image-studio-footer">
          <details className="image-studio-options">
            <summary>More options <span>Expression, style & settings</span></summary>
            <div className="image-studio-option-content">
              <ExpressionControls value={expression} intensity={expressionIntensity} onChange={setExpression} onIntensityChange={setExpressionIntensity} />
              <button type="button" onClick={() => handleEnhanceField(imagePrompt, setImagePrompt, 'imagePrompt')} disabled={!imagePrompt.trim() || !!enhancingField}><Wand2 size={16}/> {enhancingField === 'imagePrompt' ? 'Improving description…' : 'Help improve my description'}</button>
              <div className="image-studio-settings">
                <label className="image-studio-field" htmlFor="image-angle">Angle
                <select id="image-angle" value={imageAngle} onChange={e=>setImageAngle(e.target.value as ImageCameraAngle)}>{IMAGE_CAMERA_ANGLES.map(angle=><option key={angle.id} value={angle.id}>{angle.label}</option>)}</select>
                </label>
                <label>Number of photos<select value={imageCount} onChange={e => setImageCount(Number(e.target.value))}>{[1,2,3,4].map(n => <option key={n} value={n}>{n} {n===1?'photo':'photos'}</option>)}</select></label>
              </div>
              <button type="button" onClick={() => setStyleOptionsOpen(!styleOptionsOpen)} aria-expanded={styleOptionsOpen}>Style presets</button>
          {/* Style presets panel */}
          {styleOptionsOpen && (
            <div className="border-t border-white/5 pt-4 space-y-4 transition-all duration-350">

              {/* Preset Templates */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold text-[var(--text-tertiary)] uppercase tracking-wide">Preset Templates</p>
                  {activeQuickStyle && (
                    <button onClick={clearQuickStyle} className="text-xs text-[var(--accent-primary)] hover:text-[var(--accent-secondary)] transition-colors">Clear</button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5">
                  {QUICK_STYLES.map(qs => (
                    <button
                      key={qs.id}
                      type="button"
                      onClick={() => applyQuickStyle(qs)}
                      className={`relative flex flex-col items-center gap-1.5 p-2 rounded-xl text-xs font-bold transition-all border overflow-hidden ${
                        activeQuickStyle === qs.id
                          ? 'bg-[var(--accent-muted)] text-[var(--text-primary)] border-[var(--border-strong)] shadow-[var(--shadow-glow)]'
                          : `bg-gradient-to-br ${qs.gradient} ${qs.border} text-[var(--text-secondary)] hover:text-white ${qs.glow}`
                      }`}
                    >
                      <span className="text-base">{qs.emoji}</span>
                      <span className="truncate w-full text-center font-extrabold">{qs.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Chips Preset Builder */}
              <div className="space-y-2 pt-2 border-t border-white/5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold text-[var(--text-tertiary)] uppercase tracking-wide">Style Preset Builder</p>
                  {activePresetChips.length > 0 && (
                    <button
                      onClick={() => setActivePresetChips([])}
                      className="text-xs text-[var(--accent-primary)] hover:text-[var(--accent-secondary)] transition-colors"
                    >
                      Reset Chips
                    </button>
                  )}
                </div>

                <div className="space-y-3 max-h-[140px] overflow-y-auto pr-1 custom-scrollbar">
                  {PRESET_CATEGORIES.map(category => (
                    <div key={category.name} className="space-y-1">
                      <label className="text-xs font-black text-[var(--text-muted)] uppercase tracking-wider block">{category.name}</label>
                      <div className="flex flex-wrap gap-1">
                        {category.presets.map(preset => {
                          const isActive = activePresetChips.includes(preset);
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                setActivePresetChips(prev =>
                                  prev.includes(preset) ? prev.filter(x => x !== preset) : [...prev, preset]
                                );
                              }}
                              className={`px-2 py-0.5 rounded-lg text-xs font-bold transition-all border ${
                                isActive
                                  ? 'bg-[var(--accent-muted)] border-[var(--border-strong)] text-[var(--text-primary)] shadow-sm'
                                  : 'bg-white/5 border-white/5 text-[var(--text-tertiary)] hover:border-white/15 hover:text-white'
                              }`}
                            >
                              {preset}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Style Director selectors */}
              <div className="space-y-2 pt-2 border-t border-white/5">
                <p className="text-xs font-extrabold text-[var(--text-tertiary)] uppercase tracking-wide">Style Director</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { label: 'Environment', value: selectedEnv, onChange: (v: string) => { clearQuickStyle(); setSelectedEnv(v); }, options: ENVIRONMENTS },
                    { label: 'Outfit', value: selectedOutfit, onChange: (v: string) => { clearQuickStyle(); setSelectedOutfit(v); }, options: OUTFITS },
                    { label: 'Framing', value: selectedFraming, onChange: (v: string) => { clearQuickStyle(); setSelectedFraming(v); }, options: FRAMING },
                    { label: 'Mood', value: selectedMood, onChange: (v: string) => { clearQuickStyle(); setSelectedMood(v); }, options: MOODS },
                  ].map(({ label, value, onChange, options }) => (
                    <div key={label} className="space-y-1">
                      <label className="text-xs font-black text-[var(--text-tertiary)] uppercase tracking-wide block">{label}</label>
                      <div className="relative">
                        <select
                          value={value}
                          onChange={e => onChange(e.target.value)}
                          className="w-full bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl px-2.5 py-1.5 text-xs text-white outline-none appearance-none pr-6 font-medium"
                        >
                          {options.map(o => <option key={o} value={o}>{o}</option>)}
                        </select>
                        <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-[var(--text-tertiary)] pointer-events-none" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

              <button type="button" onClick={() => setLoraPanelOpen(!loraPanelOpen)} aria-expanded={loraPanelOpen}>Advanced style adapters {selectedLoras.length > 0 ? `(${selectedLoras.length} selected)` : ''}</button>
                {/* LoRA Popover Dropdown */}
                {loraPanelOpen && (
                  <div className="relative w-full bg-[#161618] border border-white/15 rounded-2xl p-3 shadow-2xl backdrop-blur-xl">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
                      <div className="flex items-center gap-1.5">
                        <Sparkles size={13} className="text-[#E7C477]" />
                        <span className="text-xs font-bold text-white">Community LoRA & Aesthetics</span>
                      </div>
                      <button type="button" onClick={() => setLoraPanelOpen(false)} className="text-slate-400 hover:text-white p-0.5"><X size={13} /></button>
                    </div>

                    <div className="space-y-1.5 max-h-52 overflow-y-auto custom-scrollbar pr-1">
                      {POPULAR_LORAS.map(l => {
                        const active = selectedLoras.find(x => x.model === l.id);
                        return (
                          <div key={l.id} className={`p-2 rounded-xl border text-left transition-all ${active ? 'bg-[#E7C477]/10 border-[#E7C477]/60' : 'bg-[#1E1E22] border-white/5 hover:border-white/15'}`}>
                            <div className="flex items-center justify-between">
                              <button
                                type="button"
                                onClick={() => {
                                  if (active) setSelectedLoras(prev => prev.filter(x => x.model !== l.id));
                                  else setSelectedLoras(prev => [...prev, { model: l.id, weight: l.defaultWeight, name: l.name }]);
                                }}
                                className="text-[11px] font-bold text-slate-200 hover:text-[#E7C477] flex items-center gap-1.5 cursor-pointer"
                              >
                                <span>{active ? '✅' : '➕'}</span>
                                <span className="truncate max-w-[170px]">{l.name}</span>
                              </button>
                              <span className="text-xs px-1.5 py-0.5 rounded bg-black/40 text-slate-400 font-mono">{l.tag}</span>
                            </div>
                            {active && (
                              <div className="mt-1.5 pt-1 border-t border-white/5 flex items-center gap-2">
                                <span className="text-xs text-slate-400">Weight:</span>
                                <input
                                  type="range"
                                  min="0.1"
                                  max="1.5"
                                  step="0.05"
                                  value={active.weight}
                                  onChange={e => {
                                    const w = parseFloat(e.target.value);
                                    setSelectedLoras(prev => prev.map(x => x.model === l.id ? { ...x, weight: w } : x));
                                  }}
                                  className="w-full h-1 accent-[#E7C477] bg-white/10 rounded cursor-pointer"
                                />
                                <span className="text-xs font-mono text-[#E7C477] w-7 text-right">{active.weight.toFixed(2)}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Custom Civitai LoRA Input */}
                    <div className="mt-2.5 pt-2 border-t border-white/10">
                      <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Custom Civitai / Air LoRA</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="curn:civitai:..."
                          value={customLoraInput}
                          onChange={e => setCustomLoraInput(e.target.value)}
                          className="flex-1 bg-[#101012] border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-200 outline-none placeholder:text-slate-600"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!customLoraInput.trim()) return;
                            const id = customLoraInput.trim();
                            if (!selectedLoras.find(x => x.model === id)) {
                              setSelectedLoras(prev => [...prev, { model: id, weight: customLoraWeight, name: 'Custom Civitai LoRA' }]);
                            }
                            setCustomLoraInput('');
                          }}
                          className="bg-[#E7C477] text-black font-bold text-xs px-2 py-1 rounded-lg hover:bg-[#F2D58D] cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </div>
                )}

            </div>
          </details>
          <div className="image-studio-submit">
            <div><span>{costLabel}</span></div>
            <button type="button" className="btn-gold-primary" disabled={!canGenerate} onClick={() => { if (canGenerate) void handleImageGenerate(); }}>{busy ? <Loader2 size={18} className="animate-spin"/> : <Sparkles size={18}/>} {busy ? 'Creating your photo…' : imageCount > 1 ? `Generate ${imageCount} photos` : 'Generate Photo'}</button>
            {missingReference && <p role="status" className="image-studio-hint">This model needs a persona or reference photo.</p>}
          </div>
          </div>
        </section>
        <section className="image-studio-results" aria-label="Your photos">

          <div className="image-studio-canvas" data-empty={!activeVersion && !busy} aria-busy={busy}>
            {activeVersion && !busy && <button type="button" className="image-studio-enlarge" aria-label="Enlarge image" title="Enlarge image" onClick={()=>setLightboxImageUrl(activeVersion.imageUrl)}><Maximize2 size={18} aria-hidden="true"/></button>}
            {busy ? <div className="image-studio-empty" role="status"><Loader2 size={32} className="animate-spin"/><h3>{isProcessing ? 'Updating your photo…' : 'Creating your photo…'}</h3><p>You can stay here while we bring your idea to life.</p></div>
              : activeVersion ? <img src={activeVersion.imageUrl} alt="Your generated photo" />
              : <div className="image-studio-empty"><div className="image-studio-empty-frame"><ImageIcon size={36} strokeWidth={1}/></div><h3>Your photo will appear here</h3><p>Choose who's in it, describe your idea, and press Generate photo.</p></div>}
          </div>
        {/* Post Generation Toolkit for Active Version */}
        {activeVersion && !isGenerating && !isProcessing && (
          <div className="image-studio-toolkit">
            <div className="image-studio-actions">
              <button type="button" onClick={()=>downloadFile(activeVersion.imageUrl,'png')}><Download size={14}/> Download</button>
              <button onClick={() => setPostAction(postAction === 'edit' ? null : 'edit')} className={`flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${postAction === 'edit' ? 'btn-gold-primary' : 'bg-[#1E1E22] text-[#F5F1E8] hover:border-[#E7C477]/40 border border-white/10'}`}>
                <Pencil className="w-3.5 h-3.5" /> Edit Image
              </button>
              <button onClick={() => setPostAction(postAction === 'upscale' ? null : 'upscale')} className={`flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${postAction === 'upscale' ? 'btn-gold-primary' : 'bg-[#1E1E22] text-[#F5F1E8] hover:border-[#E7C477]/40 border border-white/10'}`}>
                <ArrowUpCircle className="w-3.5 h-3.5" /> Upscale 4K
              </button>
              <button onClick={handleSaveImage} disabled={saved} className="flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 btn-gold-secondary transition-all disabled:opacity-50 shadow-md">
                {saved ? <><Check className="w-3.5 h-3.5 text-[#E7C477]" /> Saved!</> : <><CheckCircle className="w-3.5 h-3.5" /> Save to Library</>}
              </button>
            </div>

            {actionError && (
              <div role="alert" className="rounded-xl border border-red-400/40 bg-red-950/30 p-3 text-sm text-red-100">
                <p className="font-semibold">Image update failed — your original image is still displayed.</p>
                <p className="mt-1">{actionError}</p>
              </div>
            )}

            {postAction === 'edit' && (
              <div className="bg-[#161618] border border-white/10 rounded-xl p-3.5 space-y-3">
                {renderModelSelect(selectedEditModel, setSelectedEditModel, groupedEditModels)}
                <textarea value={editPrompt} onChange={e => setEditPrompt(e.target.value)} placeholder="Describe what to change in the active image..." className="w-full bg-[#08080A] border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 resize-none h-16 outline-none focus:border-[#E7C477]" />
                <div className="flex gap-2">
                  <label className="flex-1 flex items-center gap-2 px-3 py-2 bg-[#08080A] rounded-lg cursor-pointer hover:bg-[#1E1E22] text-xs text-slate-300 border border-white/10">
                    <Upload className="w-3.5 h-3.5 text-[#E7C477]" />
                    <span className="truncate">{editAdditionalImageName || 'Add reference (optional)'}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload(setEditAdditionalImage, setEditAdditionalImageName)} />
                  </label>
                  <button onClick={handleEdit} disabled={isProcessing || !editPrompt.trim()} className="px-4 py-2 btn-gold-primary rounded-lg text-xs font-bold disabled:opacity-50">
                    {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Apply Edit'}
                  </button>
                </div>
              </div>
            )}

            {postAction === 'upscale' && (
              <div className="bg-[#161618] border border-white/10 rounded-xl p-3.5 space-y-3">
                {renderModelSelect(selectedUpscaleModel, setSelectedUpscaleModel, groupedUpscaleModels)}
                <button onClick={handleUpscale} disabled={isProcessing} className="w-full py-2 btn-gold-primary rounded-lg text-xs font-bold disabled:opacity-50 flex items-center justify-center gap-1.5">
                  {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <><ArrowUpCircle className="w-4 h-4" /> Enhance Resolution</>}
                </button>
              </div>
            )}
          </div>
        )}


        {/* ── INTERMEDIATE SECTION: Variation History Stream Thumbnails ── */}
        {generatedFeed.length > 0 && (
          <div className="space-y-2 bg-[#0E0E10] border border-white/10 p-3.5 rounded-2xl">
            <span className="text-xs font-bold text-[#F2D58D] uppercase tracking-wider block">Recent creations</span>
            <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-hide select-none">
              {generatedFeed.map(entry => {
                const isFocused = focusedEntryId === entry.id;
                return (
                  <button
                    type="button"
                    aria-pressed={isFocused}
                    key={entry.id}
                    onClick={() => {
                      setFocusedEntryId(entry.id);
                      setImageHistory([{ imageUrl: entry.imageUrl, model: entry.model, promptUsed: entry.promptUsed, label: entry.label }]);
                      setActiveHistoryIndex(0);
                      setPostAction(null);

                    }}
                    className={`relative rounded-xl overflow-hidden border cursor-pointer transition-all shrink-0 w-16 h-20 group/thumb ${
                      isFocused ? 'border-[#E7C477] ring-2 ring-[#E7C477]/40 scale-95 shadow-lg' : 'border-white/10 hover:border-white/40 hover:scale-105'
                    }`}
                    title="Select photo"
                  >
                    <img src={entry.imageUrl} alt={entry.label} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="text-xs font-bold text-[#161618] bg-[#E7C477] px-1 py-0.5 rounded shadow">Select</span>
                    </div>
                    <div className="absolute bottom-1 left-1 px-1 py-0.5 bg-black/80 rounded text-[7px] font-bold text-white max-w-[calc(100%-8px)] truncate">
                      {entry.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}


        </section>
      </div>
    );
  };

  const renderVideoMode = () => {
    const selectedVideoInfo = videoModels.find(m => m.id === selectedVideoModel);
    const isGoogleVideo = selectedVideoInfo?.provider?.toLowerCase().includes('google') || false;
    const selectedVideoType = getVideoModelType(selectedVideoInfo || { id: selectedVideoModel });
    const isI2V = selectedVideoType === 'image-to-video';
    const isV2V = selectedVideoType === 'video-to-video';
    const videoAction = videoSubMode === 'extend' ? 'Extend Video' : videoSubMode === 'edit' ? 'Edit Video' : 'Generate Video';
    const videoCostHint=videoSubMode==='edit'?' · Credits per part':selectedVideoInfo?.price ? (billingInfo?.isCreator ? ` · Estimated $${selectedVideoInfo.price.toFixed(3)}` : ` · Estimated ${selectedVideoInfo.price} credits`) : '';

    const videoAspectRatioOptions = [
      { value: '16:9', label: '16:9 Landscape' },
      { value: '9:16', label: '9:16 Shorts' },
      { value: '1:1', label: '1:1 Square' },
      { value: '4:3', label: '4:3 Standard' },
      { value: '2:3', label: '2:3 Tall' }
    ];

    const videoResolutionOptions = [
      { value: '720p', label: '720p High Def' },
      { value: '1080p', label: '1080p Full HD' },
      { value: '4k', label: '4K Ultra HD' }
    ];

    const effectiveVideoSource = videoSourceVideo || videoSourceImage || (videoSourcePersonaId !== 'none' ? (personas.find(p => p.id === videoSourcePersonaId)?.referenceImage ?? null) : null);

    const uploadVideoReference:React.ChangeEventHandler<HTMLInputElement>=async event=>{
      const file=event.target.files?.[0];if(!file)return;
      if(videoSubMode==='generate'){handleFileUpload(setVideoSourceImage,setVideoSourceImageName)(event);setVideoSourceVideo(null);setVideoSourceVideoName(null);event.target.value='';return}
      event.target.value='';setVideoUploadBusy(true);
      try{const video=await readVideoUpload(file);setVideoSourceVideo(video);setVideoSourceVideoName(file.name);setVideoSourceImage(null);setVideoSourceImageName(null);setVideoSourcePersonaId('none');setGlobalError(null)}catch(error){setGlobalError(error instanceof Error?error.message:'Could not load the video.')}finally{setVideoUploadBusy(false)}
    };

    return (
      <div className="video-studio-workspace flex flex-col gap-4 w-full max-w-5xl mx-auto pb-10">

        {extendError && (
          <div role="alert" className="rounded-xl border border-red-400/40 bg-red-950/30 p-3 text-sm text-red-100">
            <p className="font-semibold">Video extension failed. Your previous video is unchanged.</p>
            <p className="mt-1">{extendError}</p>
          </div>
        )}
        {/* ── TOP SECTION: Alternating Hero Slideshow / Video Output Canvas ── */}
        <div className={`relative w-full ${videoResult?.videoUrl || isGenerating || isExtending ? 'min-h-[220px] h-[min(42dvh,420px)] max-h-[420px]' : 'h-auto'} rounded-[24px] border border-white/10 bg-[#08080A] overflow-hidden shadow-2xl transition-all duration-500`}>
          {isGenerating || isExtending ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#08080A]/90 z-10 select-none">
              <Loader2 className="w-8 h-8 text-[#E7C477] animate-spin" />
              <p className="text-xs font-bold text-white/90 animate-pulse uppercase tracking-wider">
                {isExtending ? 'Extending Cinematic Video...' : 'Generating Cinematic Video...'}
              </p>
            </div>
          ) : videoResult?.videoUrl ? (
            <div className="relative w-full h-full min-h-0 flex items-center justify-center select-none p-3 bg-[#0E0E10] rounded-2xl group overflow-hidden">
              <video
                src={videoResult.videoUrl}
                controls
                autoPlay
                loop
                className="max-w-full max-h-[38dvh] object-contain rounded-2xl shadow-2xl transition-all duration-300 border border-white/10 cursor-pointer hover:ring-2 hover:ring-[#E7C477]/50"
                onClick={() => setLightboxVideoUrl(videoResult.videoUrl)}
              />

              <div className="absolute bottom-3 right-3 flex items-center gap-2 z-20">
                <button
                  onClick={e => { e.stopPropagation(); setLightboxVideoUrl(videoResult.videoUrl); }}
                  className="btn-gold-primary px-3 py-1.5 rounded-xl text-xs font-bold shadow-lg flex items-center gap-1.5 cursor-pointer"
                  title="Enlarge Full Screen"
                >
                  <Maximize2 className="w-3.5 h-3.5" /> Fullscreen
                </button>
                <button
                  onClick={e => {
                    e.stopPropagation();
                    const media: GeneratedImage = {
                      id: `vid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      url: videoResult.videoUrl,
                      prompt: videoPrompt,
                      timestamp: Date.now(),
                      model: videoResult.model,
                      mediaType: 'video',
                    };
                    saveMediaToLibrary(media);
                  }}
                  className="px-3 py-1.5 bg-black/80 backdrop-blur-sm rounded-xl text-white hover:bg-black transition-all border border-white/10 hover:border-[#E7C477] shadow-lg flex items-center gap-1.5 text-xs font-bold cursor-pointer"
                  title="Save to Library"
                >
                  {saved ? <Check className="w-3.5 h-3.5 text-[#E7C477]" /> : <FolderOpen className="w-3.5 h-3.5" />}
                  <span>{saved ? 'Saved' : 'Save'}</span>
                </button>
                <button
                  onClick={e => { e.stopPropagation(); downloadFile(videoResult.videoUrl, 'mp4'); }}
                  className="p-2 bg-black/80 backdrop-blur-sm rounded-xl text-white hover:bg-black transition-all border border-white/10 hover:border-[#E7C477] shadow-lg cursor-pointer"
                  title="Download Video"
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  onClick={e => { e.stopPropagation(); handleVideoGenerate(); }}
                  className="p-2 bg-black/80 backdrop-blur-sm rounded-xl text-white hover:bg-[#1E1E22] transition-all border border-white/10 shadow-lg cursor-pointer"
                  title="Regenerate"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
              <div className="absolute top-3 left-3 px-3 py-1 bg-black/80 backdrop-blur-md border border-white/15 rounded-lg text-xs font-bold text-[#F2D58D] shadow-md">
                {videoResult.model}
              </div>
            </div>
          ) : (
            <LatestVideoModels models={videoModels}/>
          )}
        </div>

        {videoResult?.sceneVerified && videoResult.sceneImageUrl && <details className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3">
          <summary className="cursor-pointer text-xs font-semibold text-emerald-200">Verified starting image</summary>
          <img src={videoResult.sceneImageUrl} alt="The identity-checked scene used to start this video" className="mt-3 max-h-64 rounded-lg object-contain" />
        </details>}

        <div className="video-prompt-composer">
          <div className="video-mode-tabs">{([{id:'generate',label:'Generate'},{id:'edit',label:'Edit'},{id:'extend',label:'Extend'}] as const).map(tab=><button type="button" key={tab.id} aria-pressed={videoSubMode===tab.id} disabled={videoUploadBusy} onClick={()=>{setVideoSubMode(tab.id);setVideoUploadMenuOpen(false);if(tab.id!=='generate'){setVideoSourceImage(null);setVideoSourceImageName(null);setVideoSourcePersonaId('none')}else{setVideoSourceVideo(null);setVideoSourceVideoName(null)}}}>{tab.label}</button>)}</div>
          <div className="video-prompt-body">
            <textarea id="video-scene-description" aria-label="Describe the scene" placeholder="Describe the scene" value={videoPrompt} onChange={e=>setVideoPrompt(e.target.value)}/>
            {effectiveVideoSource&&<div className="video-reference-chip">{videoSourceVideo?<video src={videoSourceVideo} onLoadedMetadata={e=>setEditSeconds(e.currentTarget.duration)} muted playsInline preload="metadata" aria-label="Uploaded source video"/>:<img src={effectiveVideoSource} alt="Video reference"/>}<span>{videoSourceVideoName||videoSourceImageName||(videoSourcePersonaId!=='none'?personas.find(p=>p.id===videoSourcePersonaId)?.name:'Reference')}</span><button type="button" aria-label="Remove video reference" title="Remove reference" onClick={()=>{setVideoSourcePersonaId('none');setVideoSourceImage(null);setVideoSourceImageName(null);setVideoSourceVideo(null);setVideoSourceVideoName(null);}}><X size={14}/></button></div>}
          </div>
            <input ref={videoImageLibraryInputRef} type="file" accept={videoSubMode==='generate'?'image/*,video/*':VIDEO_UPLOAD_ACCEPT} hidden onChange={uploadVideoReference}/>
            <input ref={videoImageFilesInputRef} type="file" accept={videoSubMode==='generate'?'image/*,video/*':VIDEO_UPLOAD_ACCEPT} hidden onChange={uploadVideoReference}/>
            <input ref={videoVideoLibraryInputRef} type="file" accept={VIDEO_UPLOAD_ACCEPT} hidden onChange={uploadVideoReference}/>
            <input ref={videoVideoFilesInputRef} type="file" accept={VIDEO_UPLOAD_ACCEPT} hidden onChange={uploadVideoReference}/>
          <p className="video-settings-summary">
            {selectedVideoInfo?.name || 'Choose a model'}{videoCostHint}
          </p>
          <div className="video-prompt-toolbar"><div className="video-prompt-icons">
            <div className="video-upload-control relative shrink-0">
              <button
                type="button"
                aria-label={videoSubMode==='generate'?'Add a video or image reference':'Upload a video'}
                title={videoSubMode==='generate'?'Add a video or image reference':'Upload a video'}
                disabled={videoUploadBusy}
                onClick={() => setVideoUploadMenuOpen(!videoUploadMenuOpen)}
                className="w-10 h-10 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-slate-350 hover:bg-white/10 hover:text-white transition-all shadow-md"
              >
                {videoUploadBusy?<Loader2 size={18} className="animate-spin"/>:<Plus size={18}/>}
              </button>

              {videoUploadMenuOpen && (
                <>
                  <div className="fixed inset-0 z-29" onClick={() => setVideoUploadMenuOpen(false)} />
                  <div className="absolute left-0 bottom-full mb-2 w-56 rounded-xl border border-white/10 bg-[#141416] p-1.5 shadow-2xl z-30 space-y-1 select-none">
                    <button
                      type="button"
                      onClick={() => {
                        setVideoUploadMenuOpen(false);
                        openCreateAssetPicker((url) => {
                          if(videoSubMode==='generate'){setVideoSourceImage(url);setVideoSourceImageName('Selected from Saved Library');setVideoSourceVideo(null)}else{setVideoSourceVideo(url);setVideoSourceVideoName('Selected from Video Library');setVideoSourceImage(null);setVideoSourceImageName(null);setVideoSourcePersonaId('none')}
                        }, videoSubMode==='generate'?'Select an image':'Select a video',videoSubMode==='generate'?'image':'video');
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-pink-400 bg-pink-500/10 hover:bg-pink-500/20 flex items-center gap-2 font-bold transition-all border border-pink-500/20 mb-1"
                    >
                      <FolderHeart size={14} className="text-pink-400" />
                      Choose from Saved Library
                    </button>

                    {videoSubMode==='generate'&&<>
                    {/* Image Group */}
                    <div className="px-2.5 py-1 text-xs font-black text-slate-500 uppercase tracking-widest border-b border-white/5">
                      Upload Image
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setVideoUploadMenuOpen(false);
                        videoImageLibraryInputRef.current?.click();
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-white/5 hover:text-white flex items-center gap-2 font-bold transition-all"
                    >
                      <ImageIcon size={13} className="text-amber-400" />
                      Photo Library
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVideoUploadMenuOpen(false);
                        videoImageFilesInputRef.current?.click();
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-white/5 hover:text-white flex items-center gap-2 font-bold transition-all"
                    >
                      <FolderOpen size={13} className="text-[var(--accent-primary)]" />
                      Browse Files
                    </button>

                    </>}
                    {/* Video Group */}
                    <div className="px-2.5 py-1 pt-1.5 text-xs font-black text-slate-500 uppercase tracking-widest border-b border-white/5">
                      Upload Video
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setVideoUploadMenuOpen(false);
                        videoVideoLibraryInputRef.current?.click();
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-white/5 hover:text-white flex items-center gap-2 font-bold transition-all"
                    >
                      <Film size={13} className="text-pink-400" />
                      Video Library
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVideoUploadMenuOpen(false);
                        videoVideoFilesInputRef.current?.click();
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-white/5 hover:text-white flex items-center gap-2 font-bold transition-all"
                    >
                      <FolderOpen size={13} className="text-[var(--accent-primary)]" />
                      Browse Files
                    </button>
                  </div>
                </>
              )}
            </div>


            {videoSubMode==='generate'&&<VideoIconSelect label="Persona reference" value={videoSourcePersonaId} options={[{value:'none',label:'No persona reference'},...personas.map(p=>({value:p.id,label:p.name}))]} onChange={id=>{setVideoSourcePersonaId(id);setVideoSourceImage(null);setVideoSourceImageName(null);setVideoSourceVideo(null);setVideoSourceVideoName(null);}} icon={<UserRound size={17}/>}/>}
                <CompanyModelSelect iconOnly triggerIcon={<Cpu size={17}/>} title={`Video model: ${selectedVideoInfo?.name || 'Choose a model'}${videoCostHint}`}
                  value={selectedVideoModel}
                  data-video-model-select
                  aria-label="Video model"
                  onChange={e => setSelectedVideoModel(e.target.value)}
                  className="bg-[#161f30] border border-white/10 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-200 outline-none appearance-none pr-6 hover:bg-white/[0.08] hover:border-white/20 transition-all cursor-pointer h-8 text-ellipsis overflow-hidden max-w-[215px]"
                >
                  {videoSubMode === 'generate' && (
                    <>
                      <optgroup label="Text-to-Video">
                        {Object.entries(groupedVideoModels.t2v).map(([provider, list]) =>
                          list.map(m => (
                            <option key={m.id} value={m.id}>
                              {m.name} [T2V] ({billingInfo?.isCreator ? `$${(m.price || 0).toFixed(3)}` : `${m.price || 0} credits`}) {m.nsfw ? '🌶️' : ''}
                            </option>
                          ))
                        )}
                      </optgroup>
                      <optgroup label="Image-to-Video">
                        {Object.entries(groupedVideoModels.i2v).map(([provider, list]) =>
                          list.map(m => (
                            <option key={m.id} value={m.id}>
                              {m.name} [I2V] ({billingInfo?.isCreator ? `$${(m.price || 0).toFixed(3)}` : `${m.price || 0} credits`}) {m.nsfw ? '🌶️' : ''}
                            </option>
                          ))
                        )}
                      </optgroup>
                    </>
                  )}
                  {videoSubMode === 'edit' && (
                    <optgroup label="Video-to-Video">
                      <option value="wavespeed-v2v:runway-gen3-v2v">Runway Gen-3 V2V ({billingInfo?.isCreator ? '$0.080' : '5 credits'}) 🌶️</option>
                      <option value="wavespeed-v2v:kling-v2v">Kling v2v Editing ({billingInfo?.isCreator ? '$0.060' : '5 credits'})</option>
                      {Object.entries(groupedVideoModels.v2v).map(([provider, list]) =>
                        list.map(m => (
                          <option key={m.id} value={m.id}>
                            {m.name} [V2V] ({billingInfo?.isCreator ? `$${(m.price || 0).toFixed(3)}` : `${m.price || 0} credits`}) {m.nsfw ? '🌶️' : ''}
                          </option>
                        ))
                      )}
                    </optgroup>
                  )}
                  {videoSubMode === 'extend' && (
                    <optgroup label="Image-to-Video (Extenders)">
                      {Object.entries(groupedVideoModels.i2v).map(([provider, list]) =>
                        list.map(m => (
                          <option key={m.id} value={m.id}>
                            {m.name} [Extend] ({billingInfo?.isCreator ? `$${(m.price || 0).toFixed(3)}` : `${m.price || 0} credits`}) {m.nsfw ? '🌶️' : ''}
                          </option>
                        ))
                      )}
                    </optgroup>
                  )}
                </CompanyModelSelect>
            {videoSubMode!=='edit'&&<VideoIconSelect label="Video duration" value={String(selectedVideoDuration)} options={[3,5,8,12,15].map(n=>({value:String(n),label:`${n} seconds`}))} onChange={value=>setSelectedVideoDuration(Number(value))} icon={<Clock size={17}/>}/> }
            <VideoIconSelect label="Video aspect ratio" value={selectedVideoAspectRatio} options={videoAspectRatioOptions} onChange={setSelectedVideoAspectRatio} icon={<Layout size={17}/>}/>
            <VideoIconSelect label="Video resolution" value={selectedVideoResolution} options={videoResolutionOptions} onChange={setSelectedVideoResolution} icon={<Maximize2 size={17}/>}/>
            <VideoIconSelect label="Facial expression" value={expression} options={EXPRESSIONS.map(item=>({value:item.id,label:item.label}))} onChange={value=>setExpression(value as ExpressionId)} icon={<Smile size={17}/>}/>
            <VideoIconSelect label="Expression intensity" value={expressionIntensity} options={['subtle','natural','strong'].map(value=>({value,label:value[0].toUpperCase()+value.slice(1)}))} onChange={value=>setExpressionIntensity(value as ExpressionIntensity)} disabled={expression==='auto'} icon={<Sliders size={17}/>}/>
            <button type="button" className="video-icon-control" aria-label={`Generate audio: ${generateAudioToggle?'on':'off'}`} aria-pressed={generateAudioToggle} title={`Generate audio: ${generateAudioToggle?'on':'off'}`} onClick={()=>setGenerateAudioToggle(!generateAudioToggle)}>{generateAudioToggle?<Volume2 size={17}/>:<VolumeX size={17}/>}</button>
            <button type="button" className="video-icon-control" aria-label="Improve scene description" title="Improve scene description" disabled={!videoPrompt.trim()||!!enhancingField} onClick={()=>handleEnhanceField(videoPrompt,setVideoPrompt,'videoPrompt')}>{enhancingField==='videoPrompt'?<Loader2 size={17} className="animate-spin"/>:<Wand2 size={17}/>}</button>
          </div>
            <button
              onClick={videoSubMode === 'extend' ? handleExtendVideo : handleVideoGenerate}
              disabled={
                isGenerating || isExtending || videoUploadBusy || !selectedVideoModel || !videoPrompt.trim() ||
                (videoSubMode === 'extend' && !videoSourceVideo && !videoResult?.videoUrl) ||
                (videoSubMode === 'generate' && isI2V && !effectiveVideoSource) ||
                (videoSubMode === 'edit' && !videoSourceVideo)
              }
              className="video-generate-icon btn-gold-primary"
              aria-label={videoAction}
              title={`${videoSubMode==='extend'?'Extend video':videoSubMode==='edit'?'Edit video':'Generate video'}${videoCostHint}`}
            >
              {isGenerating || isExtending ? <Loader2 size={19} className="animate-spin"/> : <Video size={19}/>}
              <span>{isGenerating || isExtending ? 'Processing…' : videoAction}</span>
            </button>
          </div>
        </div>
        {videoSubMode==='edit'&&<p role="status" className="text-xs">{isGenerating?videoEditProgress:<Continuity model={selectedVideoModel} seconds={videoSourceVideo?editSeconds:0} enabled={enhanced} change={setEnhanced}/>}</p>}
      </div>
    );
  };

  const renderTextMode = () => {
    const isPromptMode = mode === 'prompt';
    const isMultiScene = mode === 'multi-scene';
    const placeholders: Record<string, string> = {
      'prompt': 'Paste a rough prompt idea to polish it...',
      'transcript': 'Enter a topic or hook for your video script...',
      'multi-scene': 'Enter a topic for your multi-scene video script...',
    };
    const buttonLabels: Record<string, string> = {
      'prompt': 'Enhance Prompt',
      'transcript': 'Generate Transcript',
      'multi-scene': 'Generate Multi-Scene Script',
    };

    const textOutputPanel = (result: string) => (
      <div className="bg-[var(--bg-elevated)]/50 border border-[var(--border-default)] rounded-2xl p-4 relative min-h-[120px]">
        {result ? (
          <>
            <div className="absolute top-3 right-3 flex gap-1.5">
              <button onClick={() => copyToClipboard(result)} className="p-1.5 bg-[var(--bg-overlay)] hover:bg-[var(--bg-overlay)] rounded-lg transition-colors" title="Copy">
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-[var(--text-secondary)]" />}
              </button>
              <button
                onClick={() => {
                  const blob = new Blob([result], { type: 'text/plain' });
                  const url = URL.createObjectURL(blob);
                  downloadFile(url, 'txt');
                  URL.revokeObjectURL(url);
                }}
                className="p-1.5 bg-[var(--bg-overlay)] hover:bg-[var(--bg-overlay)] rounded-lg transition-colors" title="Export"
              >
                <Download className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
              </button>
            </div>
            <div className="prose prose-invert prose-sm max-w-none pr-16">
              <p className="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">{result}</p>
            </div>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
            <FileText className="w-10 h-10 text-[var(--text-muted)] opacity-25" />
            <p className="text-xs text-[var(--text-muted)]">Your output will appear here</p>
          </div>
        )}
      </div>
    );

    if (isPromptMode) {
      return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* LEFT: controls */}
          <div className="space-y-4">
            <div className="flex bg-[var(--bg-elevated)]/60 rounded-xl p-1 gap-1">
              {(['create', 'enhance'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setPromptTab(tab)}
                  className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all capitalize ${promptTab === tab ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow' : 'text-[var(--text-secondary)] hover:text-white'}`}
                >
                  {tab === 'create' ? '✦ Create' : '⚡ Enhance'}
                </button>
              ))}
            </div>

            {promptTab === 'create' ? (
              <div className="space-y-4">
                <div className="relative">
                  <textarea
                    value={createRequest}
                    onChange={e => setCreateRequest(e.target.value)}
                    placeholder={`e.g. "3 luxury hotel rooftop prompts at golden hour" or "beach photoshoot, moody cinematic lighting"`}
                    className="w-full bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl px-3 py-2.5 pr-10 text-sm text-white placeholder-[var(--text-muted)] resize-none h-28 outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleEnhanceField(createRequest, setCreateRequest, 'createRequest')}
                    disabled={!createRequest.trim() || !!enhancingField}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-[var(--bg-overlay)] hover:bg-emerald-500/30 text-emerald-400 hover:text-emerald-300 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                    title="Enhance with AI"
                  >
                    {enhancingField === 'createRequest' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--text-tertiary)] uppercase">Number of Prompts</label>
                  <div className="flex gap-2">
                    {[1, 3, 5].map(n => (
                      <button
                        key={n}
                        onClick={() => setPromptCount(n)}
                        className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${promptCount === n ? 'bg-emerald-600 text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-white'}`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  onClick={handleCreatePrompts}
                  disabled={isCreating || !createRequest.trim()}
                  className="w-full py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-emerald-600 to-teal-500 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                >
                  {isCreating ? <><Loader2 className="w-4 h-4 animate-spin" /> Creating prompts...</> : <><Sparkles className="w-4 h-4" /> Create Prompts</>}
                </button>
                {createError && (
                  <div className="flex items-start gap-2 bg-rose-500/10 border border-rose-500/30 rounded-xl p-3 text-sm text-rose-400">
                    <span className="shrink-0 mt-0.5">⚠</span> {createError}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative">
                  <textarea
                    value={textTopic}
                    onChange={e => setTextTopic(e.target.value)}
                    placeholder={placeholders['prompt']}
                    className="w-full bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl px-3 py-2.5 pr-10 text-sm text-white placeholder-[var(--text-muted)] resize-none h-28 outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleEnhanceField(textTopic, setTextTopic, 'textTopicPrompt')}
                    disabled={!textTopic.trim() || !!enhancingField}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-[var(--bg-overlay)] hover:bg-emerald-500/30 text-emerald-400 hover:text-emerald-300 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                    title="Enhance with AI"
                  >
                    {enhancingField === 'textTopicPrompt' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <button
                  onClick={handleTextGenerate}
                  disabled={isGenerating || !textTopic.trim()}
                  className="w-full py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-emerald-600 to-teal-500 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                >
                  {isGenerating ? <><Loader2 className="w-4 h-4 animate-spin" /> Enhancing...</> : <><Sparkles className="w-4 h-4" /> Enhance Prompt</>}
                </button>
              </div>
            )}
          </div>

          {/* RIGHT: output */}
          <div className="lg:sticky lg:top-4 space-y-3">
            {promptTab === 'create' ? (
              createdPrompts.length > 0 ? (
                <div className="space-y-3">
                  {createdPrompts.map((p, i) => (
                    <div key={i} className="bg-[var(--bg-elevated)]/50 border border-[var(--border-default)] rounded-2xl p-4 relative group">
                      <div className="absolute top-3 right-3 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => copyPrompt(p, i)} className="p-1.5 bg-[var(--bg-overlay)] rounded-lg transition-colors" title="Copy prompt">
                          {copiedPromptIndex === i ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-[var(--text-secondary)]" />}
                        </button>
                      </div>
                      <p className="text-xs text-emerald-400 font-bold mb-1.5 uppercase tracking-wide">Prompt {i + 1}</p>
                      <p className="text-sm text-[var(--text-primary)] leading-relaxed pr-10">{p}</p>
                      <div className="mt-3 flex items-center gap-3">
                        <button onClick={() => copyPrompt(p, i)} className="text-xs text-[var(--text-secondary)] hover:text-white font-semibold transition-colors flex items-center gap-1">
                          {copiedPromptIndex === i ? <><Check className="w-3 h-3 text-emerald-400" /> Copied!</> : <><Copy className="w-3 h-3" /> Copy</>}
                        </button>
                        <button onClick={() => { setImagePrompt(p); updateMode('image'); setGlobalError(null); }} className="text-xs text-emerald-400 hover:text-emerald-300 font-bold transition-colors flex items-center gap-1">
                          <ChevronsRight className="w-3 h-3" /> Use this prompt
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-[var(--bg-elevated)]/50 border border-[var(--border-default)] rounded-2xl min-h-[160px] flex flex-col items-center justify-center gap-2">
                  <Sparkles className="w-10 h-10 text-[var(--text-muted)] opacity-25" />
                  <p className="text-xs text-[var(--text-muted)]">Generated prompts will appear here</p>
                </div>
              )
            ) : (
              textOutputPanel(textResult)
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* LEFT: controls */}
        <div className="space-y-4">
          <div className="relative">
            <textarea
              value={textTopic}
              onChange={e => setTextTopic(e.target.value)}
              placeholder={placeholders[mode]}
              className={`w-full bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl px-3 py-2.5 pr-10 text-sm text-white placeholder-[var(--text-muted)] resize-none h-28 outline-none focus:ring-2 ${currentModeConfig.ringClass}`}
            />
            <button
              type="button"
              onClick={() => handleEnhanceField(textTopic, setTextTopic, 'textTopic')}
              disabled={!textTopic.trim() || !!enhancingField}
              className="absolute top-2 right-2 p-1.5 rounded-lg bg-[var(--bg-overlay)] hover:bg-white/10 text-[var(--text-secondary)] hover:text-white transition-all disabled:opacity-30 disabled:cursor-not-allowed"
              title="Enhance with AI"
            >
              {enhancingField === 'textTopic' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
            </button>
          </div>

          {isMultiScene && (
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[var(--text-tertiary)] uppercase">Scene Count</label>
              <div className="flex gap-2">
                {[2, 3, 4, 5, 6].map(n => (
                  <button
                    key={n}
                    onClick={() => setSceneCount(n)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-bold transition-all ${sceneCount === n ? 'bg-[var(--accent-primary)] text-[#15120b]' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-white'}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={handleTextGenerate}
            disabled={isGenerating || !textTopic.trim()}
            className={`w-full py-3 rounded-xl font-bold text-sm bg-gradient-to-r ${currentModeConfig.gradient} hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2`}
          >
            {isGenerating ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating...</> : <><Sparkles className="w-4 h-4" /> {buttonLabels[mode]}</>}
          </button>
        </div>

        {/* RIGHT: output */}
        <div className="lg:sticky lg:top-4">
          {textOutputPanel(textResult)}
        </div>
      </div>
    );
  };


  const renderTalkingAvatarMode = () => {
    const model = LIPSYNC_MODELS.find(item => item.id === selectedLipSyncModel);
    const needsVideo = model?.inputType === 'video';
    const portrait = selectedAvatarSource;
    const savedAvatar = selectedLipSyncModel === 'heygen' && activePersona.heygenAvatarId;
    const audioMode = selectedAvatarVoice === 'custom-upload';
    const missingSource = needsVideo ? !selectedAvatarVideoSource : !portrait && !savedAvatar;
    const audioIssue = audioMode && uploadedAudio && avatarAudioError(selectedLipSyncModel, uploadedAudio.duration);
    const missingSpeech = audioMode ? !uploadedAudio || !!audioIssue : !avatarScript.trim();
    const audioPolicy = avatarAudioPolicy(selectedLipSyncModel);
    const panel = 'min-w-0 rounded-2xl border border-white/10 bg-[var(--bg-surface)] p-4 space-y-3';
    const field = 'w-full rounded-xl border border-white/15 bg-[var(--bg-elevated)] px-3 py-2.5 text-sm text-white';
    const action = 'min-h-10 rounded-xl border border-white/15 px-3 py-2 text-sm hover:bg-white/5';

    return (
      <div className="mx-auto grid w-full max-w-6xl gap-4 pb-24 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] md:items-start">
        <div className="min-w-0 space-y-4">
          <section className={panel} aria-labelledby="avatar-source-heading">
            <div className="flex gap-2">
              <button type="button" className={action} disabled={recordingAudio || readingAudio} aria-pressed={!needsVideo} onClick={()=>setSelectedLipSyncModel(INFINITE_HD)}>Talking photo</button>
              <button type="button" className={action} disabled={recordingAudio || readingAudio} aria-pressed={needsVideo} onClick={()=>setSelectedLipSyncModel(SYNC_LIPSYNC)}>Lip-sync video</button>
            </div>
            <p className="text-sm">{model?.name} · Change in Model settings</p>
            <h2 id="avatar-source-heading" className="text-base font-semibold">{needsVideo ? 'Source video' : 'Who’s speaking?'}</h2>
            <select aria-label="Persona" className={field} value={localPersonaId} onChange={event => {
              setLocalPersonaId(event.target.value);
              if (event.target.value !== 'none') onSelectPersona(event.target.value);
            }}>
              <option value="none">Use my own source</option>
              {personas.map(persona => <option key={persona.id} value={persona.id}>{persona.name}</option>)}
            </select>
            <input ref={avatarVideoUploadRef} type="file" hidden accept={LIP_SYNC_ACCEPT} onChange={async event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (!file) return;
              const revision = ++avatarRevision.current;
              setSelectedAvatarVideoSource('');
              setUploadedAvatarVideoName(null);
              setTalkingAvatarResult(null);
              setGlobalError(null);
              setUploadingLipSync(true);
              try {
                const ref = await uploadWorkspaceVideo(lipSyncVideo(file));
                const source = await resolvePortraitUrl(ref);
                if (revision !== avatarRevision.current) return;
                setSelectedAvatarVideoSource(source);
                setUploadedAvatarVideoName(file.name);
              } catch (error) {
                if (revision === avatarRevision.current) setGlobalError(error instanceof Error ? error.message : 'Could not upload this video.');
              } finally {
                setUploadingLipSync(false);
              }
            }} />
            {needsVideo && <p role="status" className="text-sm text-[var(--text-secondary)]">
              {uploadingLipSync ? 'Uploading video to private storage…' : 'MP4, MOV or WebM · Up to 50 MB'}
            </p>}
            <input ref={avatarImageUploadRef} type="file" hidden accept="image/*" onChange={async event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (!file) return;
              try {
                const image = await processImageFile(file);
                setUploadedAvatarImage(image);
                setSelectedAvatarSource(image);
              } catch {
                toast.error('Could not open this photo.');
              }
            }} />
            {needsVideo && selectedAvatarVideoSource && <p className="break-words text-sm text-[var(--text-secondary)]">{uploadedAvatarVideoName || 'Source video selected'}</p>}
            {!needsVideo && availableImages.length > 0 && (
              <div className="flex gap-2 overflow-x-auto p-1" aria-label="Persona photos">
                {availableImages.map((image, index) => {
                  const label = image === uploadedAvatarImage ? 'Upload' : image === activePersona.avatar ? 'Profile'
                    : image === activePersona.referenceImage ? 'Reference' : 'Photo ' + (index + 1);
                  return (
                    <button key={index} type="button" aria-label={availableImages.length > 1 ? `Use persona photo ${index + 1} · ${label}` : 'Use persona photo 1'} aria-pressed={portrait === image}
                      className="flex shrink-0 flex-col items-center gap-1 text-xs text-[var(--text-secondary)]"
                      disabled={isGenerating || recoveringAvatar} onClick={() => setSelectedAvatarSource(image)}>
                      <img src={image} alt="" className={`h-12 w-12 rounded-lg border-2 object-cover ${portrait === image ? 'border-[#E7C477]' : 'border-transparent'}`} />
                      {availableImages.length > 1 && <span>{label}</span>}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={action} disabled={uploadingLipSync || isGenerating || recoveringAvatar} onClick={() => needsVideo ? avatarVideoUploadRef.current?.click() : avatarImageUploadRef.current?.click()}>
                {needsVideo ? 'Upload video' : 'Upload photo'}
              </button>
              <button type="button" className={action} onClick={() => setIsWebcamCreatorOpen(true)}>Use webcam</button>
              {!needsVideo && <button type="button" className={action} onClick={() => updateMode('image')}>Create a photo</button>}
            </div>
          </section>

          <section className={panel} aria-labelledby="avatar-speech-heading">
            <h2 id="avatar-speech-heading" className="text-base font-semibold">What should they say?</h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={action} disabled={readingAudio || recordingAudio} aria-pressed={!audioMode} onClick={() => {
                if (audioMode) setSelectedAvatarVoice(TTS_VOICES[3].id);
              }}>Write a script</button>
              <button type="button" className={action} disabled={readingAudio || recordingAudio} aria-pressed={audioMode} onClick={() => {
                if (uploadedAudio) setSelectedAvatarVoice('custom-upload');
                else audioUploadRef.current?.click();
              }}>Upload audio</button>
              <input ref={audioUploadRef} type="file" hidden accept="audio/*,video/*,.mp3,.wav,.m4a,.ogg,.mp4,.mov,.webm" multiple={audioPolicy.files > 1} onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void useAudioFile(file);
              }} />
            </div>
            <AvatarAudioInfo id={selectedLipSyncModel} />
            {audioPolicy.recording && canRecordAudio() && <CloneRecorder key={selectedLipSyncModel}
              label="Record audio" limit={audioPolicy.max ?? Infinity} onStart={() => {previewToken.current++; audioPreviewRef.current?.pause(); setPlayingPreviewId(null);}}
              disabled={isGenerating || readingAudio} onUse={useAudioFile} onActiveChange={setRecordingAudio} />}
            {readingAudio && <p role="status">Checking audio…</p>}
            {audioIssue && <p role="alert" className="text-amber-200">{audioIssue}</p>}
            {audioMode && uploadedAudio ? (
              <div className="space-y-2">
                <p className="break-words text-sm">{uploadedAudio.name} · {Number(uploadedAudio.duration.toFixed(2))}s</p>
                <audio controls src={uploadedAudio.url} className="w-full" />
                <button type="button" className={action} disabled={readingAudio || recordingAudio} onClick={() => audioUploadRef.current?.click()}>Replace audio</button>
              </div>
            ) : (
              <>
                <textarea aria-label="Avatar script" value={avatarScript} onChange={event => setAvatarScript(event.target.value)}
                  className={`${field} min-h-36 resize-y`} placeholder="Write the words your avatar should say…" />
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-36 flex-1 text-sm">
                    Voice
                    <select className={`${field} mt-1`} value={audioMode ? TTS_VOICES[3].id : selectedAvatarVoice}
                      onChange={event => setSelectedAvatarVoice(event.target.value)}>
                      {[...new Set(allVoices.map(voice => voice.engine))].map(engine => (
                        <optgroup key={engine} label={engine === 'grok-tts' ? 'Grok · xAI' : engine}>
                          {allVoices.filter(voice => voice.engine === engine).map(voice => <option key={voice.id} value={voice.id}>{voice.name}</option>)}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <button type="button" className={action} onClick={event => {
                    const voice = allVoices.find(item => item.id === selectedAvatarVoice);
                    if (voice) void handleVoicePreview(event, voice);
                  }}>{playingPreviewId === selectedAvatarVoice ? 'Stop preview' : 'Preview voice'}</button>
                </div>

              </>
            )}
            {!audioMode && <div>
                <AvatarVoiceClone key={activePersona.id} onReady={selectAvatarClone} />
            </div>}
          </section>

          <details className={panel} open={needsVideo || undefined}>
            <summary className="cursor-pointer text-sm font-semibold">Model settings</summary>
            <CompanyModelSelect aria-label="Avatar model" items={avatarModelOptions}
              renderMeta={item => <AvatarAudioInfo id={item.id} />} disabled={recordingAudio || readingAudio}
              value={selectedLipSyncModel} className={field} onChange={event => setSelectedLipSyncModel(event.target.value)} />
          </details>
          <button type="button" className="btn-gold-primary flex min-h-12 w-full items-center justify-center gap-2 px-4 disabled:opacity-50"
            onClick={handleGenerateTalkingAvatar} disabled={isGenerating || recoveringAvatar || uploadingLipSync || missingSource || missingSpeech || recordingAudio || readingAudio}>
            {isGenerating ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} />}
            {uploadingLipSync ? 'Uploading video…' : recoveringAvatar ? 'Checking saved video…' : isGenerating ? 'Generating video…' : 'Generate video'}
          </button>
          {!isGenerating && !audioIssue && (missingSource || missingSpeech) && <p className="text-sm text-[var(--text-secondary)]">
            {missingSource ? (needsVideo ? 'Add a source video to continue.' : 'Choose a persona photo or upload one to continue.') : 'Write a script or upload audio to continue.'}
          </p>}
        </div>

        <section className={panel} aria-labelledby="avatar-preview-heading">
          <h2 id="avatar-preview-heading" className="text-base font-semibold">{talkingAvatarResult ? 'Your video' : recoveringAvatar ? 'Saved video' : needsVideo ? 'Source video' : 'Selected photo'}</h2>
          <div className="flex min-h-48 items-center justify-center overflow-hidden rounded-xl bg-black/30">
            {recoveringAvatar ? <p role="status">Checking your existing render…</p> : isGenerating ? <p role="status" className="flex items-center gap-2 p-4"><Loader2 size={18} className="animate-spin" /> Generating video…</p>
              : talkingAvatarResult?.videoUrl ? <video src={talkingAvatarResult.videoUrl} className="max-h-[60dvh] w-full" controls playsInline />
              : needsVideo && selectedAvatarVideoSource ? <video src={selectedAvatarVideoSource} className="max-h-[60dvh] w-full" controls playsInline />
              : !needsVideo && portrait ? <img src={portrait} alt="Selected avatar portrait" className="max-h-[55dvh] w-full object-contain" />
              : <p className="p-4 text-sm text-[var(--text-secondary)]">Your avatar preview will appear here.</p>}
          </div>
          {talkingAvatarResult && (
            <div className="flex flex-wrap gap-2">
              {talkingAvatarResult.legacyClip && !activePersona.visualLibrary?.some(item => item.id === talkingAvatarResult.legacyClip?.id) &&
                <button type="button" className={action} disabled={savingClip} onClick={async () => {
                  const clip = talkingAvatarResult.legacyClip;
                  if (!clip || savingClip) return;
                  setSavingClip(true);
                  try { await saveMediaToLibrary(clip); } finally { setSavingClip(false); }
                }}>{savingClip ? 'Saving…' : 'Save to Library'}</button>}
              <button type="button" className={action} onClick={() => downloadFile(talkingAvatarResult.videoUrl, 'mp4')}>Download</button>
              <button type="button" className={action} onClick={async () => {
                try {
                  await navigator.clipboard.writeText(talkingAvatarResult.videoUrl);
                  toast.success('Video link copied.');
                } catch {
                  toast.error('Could not copy the video link.');
                }
              }}>Copy link</button>
            </div>
          )}
          {talkingAvatarResult?.sceneVerified && talkingAvatarResult.sceneImageUrl && <details>
            <summary className="cursor-pointer text-sm">Verified portrait</summary>
            <img src={talkingAvatarResult.sceneImageUrl} alt="Verified avatar portrait" className="mt-2 max-h-48 rounded-lg" />
          </details>}
        </section>
      </div>
    );
  };

  const handleSelectCapability = (capability: CreationCapabilityId) => {
    if (capability === 'edit-upscale') {
      nav.push({ view: 'intelligence', params: { initialTool: 'upscaler' } });
      return;
    }

    setMode(capability);
    nav.push({ view: 'create', subView: capability });
  };

  const isCapabilityWorkspace = Boolean(
    subView && ['image', 'video', 'talking-avatar', 'voice', 'stitcher'].includes(subView),
  );
  const workspaceMeta: Record<string, { title: string; description: string }> = {
    image: {
      title: 'Image Studio',
      description: 'Choose a persona, describe a scene, and make it yours.',
    },
    video: {
      title: 'Video Studio',
      description: 'Your persona’s scene image is checked before animation. Starting from a persona reference also generates an opening image, billed separately; uploaded scenes are checked and reused.',
    },
    'talking-avatar': {
      title: 'Talking Avatar Studio',
      description: 'Choose a portrait or video, then add a script, recording or audio file.',
    },
    voice: {
      title: voiceTool === 'dub' ? 'Dubbing' : voiceTool === 'song' ? 'Song Studio' : voiceTool === 'isolate' ? VOICE_TOOL_NAME : 'Voice & Audio Studio',
      description: voiceTool === 'dub' ? 'Translate a recording and keep the timing of the original conversation.' : voiceTool === 'song' ? 'Polish your vocals and build a backing track around your performance.' : voiceTool === 'isolate' ? 'Reduce background noise and bring the main speaker forward.' : 'Create voiceovers, use saved voices, or clone a new voice.',
    },
    stitcher: {
      title: 'Video Editor',
      description: 'Stitch scenes together and shape them into one final video.',
    },
  };
  const activeWorkspaceMeta = workspaceMeta[mode] || {
    title: 'Create content',
    description: 'Build your next AI-powered asset.',
  };

  return (
    <div className={`${mode==='image' && isCapabilityWorkspace ? 'image-studio-page ' : ''}flex-1 bg-[var(--bg-base)] text-white p-4 max-w-full mx-auto w-full selection:bg-emerald-500/30 flex flex-col overflow-y-auto overflow-x-hidden custom-scrollbar`}>

      {/* ── CREATE HUB HEADER ── */}
      <div className="creation-workspace-heading mb-4 flex flex-col md:flex-row md:items-center justify-between gap-3 px-1 border-b border-[#E7C477]/10 pb-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-serif text-[#F5F1E8] tracking-tight flex items-center gap-2">
            {isCapabilityWorkspace ? activeWorkspaceMeta.title : 'Create content'}
          </h1>
          {isCapabilityWorkspace && mode !== 'video' && <p className="text-xs text-[#8C909A] mt-0.5 max-w-3xl font-sans">{activeWorkspaceMeta.description}</p>}
        </div>
      </div>

      {!isCapabilityWorkspace && (
        <QuickStartHub
          activeCapability={(['image', 'video', 'talking-avatar', 'voice', 'stitcher'] as string[]).includes(mode)
            ? mode as CreationCapabilityId
            : 'image'}
          onSelectCapability={handleSelectCapability}
        />
      )}

      {modelCatalogError && (mode === 'image' || mode === 'video') && (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-100">
          <p>Couldn’t load the model list. Retry without losing your draft.</p>
          <button type="button" className="btn-gold-secondary rounded-lg px-3 py-2" onClick={() => setModelCatalogRequest(version => version + 1)}>Retry loading models</button>
        </div>
      )}

      {globalError && !globalError.includes('Failed query:') && !globalError.includes('DrizzleQueryError') && (
        <div role="alert" className="mb-4 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <p className="text-sm text-rose-300">{globalError}</p>
        </div>
      )}

      {/* ── MODE RENDERING ── */}
      <div
        id="advanced-creation-controls"
        className={`flex-1 relative flex-col scroll-mt-4 ${isCapabilityWorkspace ? 'flex' : 'hidden'}`}
      >
        {mode === 'image' && renderImageMode()}
        {mode === 'video' && renderVideoMode()}
        {mode === 'talking-avatar' && renderTalkingAvatarMode()}
        {mode === 'voice' && (voiceTool === 'dub' ? <Dubbing/> : voiceTool === 'song' ? <SongStudio/> : voiceTool === 'isolate' ? <VoiceEnhancer/> : <VoiceView key={voiceTool} initialTool={voiceTool} persona={activePersona} personas={personas} onSelectPersona={onSelectPersona} nav={nav} billingInfo={billingInfo} />)}
        {mode === 'stitcher' && <VideoStitcher persona={activePersona} personas={personas} onSelectPersona={onSelectPersona} onUpdatePersonas={setPersonas} />}
      </div>



      {isWebcamCreatorOpen && (
        <WebcamAvatarCreator
          isOpen={isWebcamCreatorOpen}
          onClose={() => setIsWebcamCreatorOpen(false)}
          personaName={activePersona.name || 'My Persona'}
          onComplete={handleWebcamCreatorComplete}
        />
      )}

      {/* Fullscreen Enlarged Image Lightbox Modal (Edge-to-Edge True Screen Fill) */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-[999999] bg-black/98 w-screen h-screen flex items-center justify-center p-0 m-0 overflow-hidden animate-fadeIn"
          onClick={() => setLightboxImageUrl(null)}
        >
          {/* Top Floating Action Bar */}
          <div
            className="absolute top-4 right-4 sm:right-6 flex items-center gap-2.5 z-[1000000] bg-zinc-950/90 backdrop-blur-xl border border-white/20 p-2 rounded-2xl shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex bg-white/10 p-1 rounded-xl border border-white/10 gap-1">
              <button
                onClick={() => setLightboxZoomMode('fill')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all cursor-pointer ${lightboxZoomMode === 'fill' ? 'bg-[var(--accent-primary)] text-[#15120b] shadow' : 'text-slate-300 hover:text-white'}`}
                title="Fill Entire Screen"
              >
                🖼️ Fill Screen
              </button>
              <button
                onClick={() => setLightboxZoomMode('fit')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all cursor-pointer ${lightboxZoomMode === 'fit' ? 'bg-[var(--accent-primary)] text-[#15120b] shadow' : 'text-slate-300 hover:text-white'}`}
                title="Fit Aspect Ratio"
              >
                📐 Fit Aspect
              </button>
              <button
                onClick={() => setLightboxZoomMode('zoom')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all cursor-pointer ${lightboxZoomMode === 'zoom' ? 'bg-[var(--accent-primary)] text-[#15120b] shadow' : 'text-slate-300 hover:text-white'}`}
                title="150% Super Zoom"
              >
                🔍 150% Zoom
              </button>
            </div>

            <button
              onClick={() => downloadFile(lightboxImageUrl, 'png')}
              className="px-4 py-2 rounded-xl btn-gold-primary font-extrabold text-xs uppercase tracking-wider flex items-center gap-2 transition-all shadow-lg cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download HD
            </button>
            <button
              onClick={() => setLightboxImageUrl(null)}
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
            <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
            <span className="text-xs font-black text-white uppercase tracking-wider">ByteDance SeeDream 5.0 Pro HD</span>
          </div>

          {/* 100% Edge-to-Edge Max Display Image */}
          <div className="w-screen h-screen flex items-center justify-center p-0 m-0 overflow-hidden">
            <img
              src={lightboxImageUrl}
              alt="Enlarged Visual"
              className={`select-none transition-all duration-300 ${
                lightboxZoomMode === 'fill'
                  ? 'w-screen h-screen object-cover shadow-2xl scale-[1.02]'
                  : lightboxZoomMode === 'zoom'
                  ? 'w-screen h-screen object-cover scale-150 cursor-grab active:cursor-grabbing shadow-2xl'
                  : 'max-w-[98vw] max-h-[98vh] w-auto h-auto object-contain drop-shadow-[0_0_60px_rgba(0,0,0,0.9)] rounded-xl'
              }`}
            />
          </div>

          {/* Bottom Center Floating Hint Pill */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-5 py-2 rounded-full bg-zinc-950/90 backdrop-blur-xl border border-white/20 text-xs text-zinc-300 font-semibold shadow-2xl z-[1000000] pointer-events-none">
            Mode: <strong className="text-white uppercase">{lightboxZoomMode}</strong> • Click anywhere or press <kbd className="px-2 py-0.5 rounded bg-white/20 text-white font-mono text-xs ml-1">ESC</kbd> to exit full screen
          </div>
        </div>
      )}

      {/* Fullscreen Enlarged Video Lightbox Modal (Edge-to-Edge True Screen Fill) */}
      {lightboxVideoUrl && (
        <div
          className="fixed inset-0 z-[999999] bg-black/98 w-screen h-screen flex items-center justify-center p-0 m-0 overflow-hidden animate-fadeIn"
          onClick={() => setLightboxVideoUrl(null)}
        >
          {/* Top Floating Action Bar */}
          <div
            className="absolute top-4 right-4 sm:right-6 flex items-center gap-2.5 z-[1000000] bg-zinc-950/90 backdrop-blur-xl border border-white/20 p-2 rounded-2xl shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <button
              onClick={() => downloadFile(lightboxVideoUrl, 'mp4')}
              className="px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-white font-extrabold text-xs uppercase tracking-wider flex items-center gap-2 transition-all shadow-lg cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download Video
            </button>
            <button
              onClick={() => setLightboxVideoUrl(null)}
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
            <Film className="w-4 h-4 text-pink-400" />
            <span className="text-xs font-black text-white uppercase tracking-wider">Fullscreen Video Preview</span>
          </div>

          {/* 100% Edge-to-Edge Max Display Video */}
          <div className="w-screen h-screen flex items-center justify-center p-4 m-0 overflow-hidden" onClick={e => e.stopPropagation()}>
            <video
              src={lightboxVideoUrl}
              controls
              autoPlay
              loop
              className="max-w-[96vw] max-h-[92vh] w-auto h-auto object-contain drop-shadow-[0_0_60px_rgba(244,63,94,0.3)] rounded-2xl border border-white/10"
            />
          </div>

          {/* Bottom Center Floating Hint Pill */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-5 py-2 rounded-full bg-zinc-950/90 backdrop-blur-xl border border-white/20 text-xs text-zinc-300 font-semibold shadow-2xl z-[1000000] pointer-events-none">
            Press <kbd className="px-2 py-0.5 rounded bg-white/20 text-white font-mono text-xs ml-1">ESC</kbd> or click outside to exit full screen
          </div>
        </div>
      )}

      {/* ── LUXURY AI MODEL SELECTION MODAL ── */}
      {isModelModalOpen && (
        <div className="fixed inset-0 z-[999999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="bg-[#161618] border border-white/10 rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Header */}
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-[#1E1E22]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#E7C477]/15 border border-[#E7C477]/30 flex items-center justify-center text-[#F2D58D] shadow-md">
                  <Cpu size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white font-serif tracking-tight">Select AI Generation Model</h3>
                  <p className="text-xs text-slate-400">Choose from 130+ photorealistic, flux, and ultra-fast AI image engines</p>
                </div>
              </div>
              <button
                onClick={() => setIsModelModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-all border border-transparent hover:border-white/10 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Search Bar & Category Filter Tabs */}
            <div className="p-3 bg-[#08080A] border-b border-white/10 space-y-2.5">
              <div className="relative">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#E7C477]" />
                <input
                  type="text"
                  value={modelSearchQuery}
                  onChange={e => setModelSearchQuery(e.target.value)}
                  placeholder="Search by name or feature…"
                  className="w-full bg-[#161618] border border-white/10 rounded-xl pl-10 pr-9 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#E7C477] transition-all"
                />
                {modelSearchQuery && (
                  <button
                    onClick={() => setModelSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white font-bold"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Category Filters */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-hide text-xs font-bold">
                {[
                  { id: 'all', label: `All Models (${models.length})` },
                  { id: 'new', label: '✨ New & Upgraded' },
                  { id: 'featured', label: '⭐ Featured' },
                  { id: 'flux', label: '🔥 Flux & Recraft' },
                  { id: 'uncensored', label: '🌶️ Uncensored' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setModelCategoryFilter(tab.id as any)}
                    className={`px-3 py-1 rounded-xl transition-all border whitespace-nowrap cursor-pointer ${
                      modelCategoryFilter === tab.id
                        ? 'btn-gold-primary text-black font-bold shadow-md'
                        : 'bg-[#161618] border-white/10 text-slate-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Model Cards Grid */}
            <div className="p-4 overflow-y-auto custom-scrollbar flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#0E0E10]">
              {modelsLoading ? (
                <div className="col-span-2 py-12 text-center flex flex-col items-center justify-center gap-2">
                  <Loader2 className="w-6 h-6 text-[#E7C477] animate-spin" />
                  <span className="text-xs text-slate-400 font-medium">Loading AI Models...</span>
                </div>
              ) : filteredModels.length === 0 ? (
                <div className="col-span-2 py-12 text-center flex flex-col items-center justify-center gap-2">
                  <AlertCircle className="w-6 h-6 text-slate-500" />
                  <span className="text-xs text-slate-400 font-medium">No models match "{modelSearchQuery}"</span>
                  <button onClick={() => { setModelSearchQuery(''); setModelCategoryFilter('all'); }} className="text-xs text-[#E7C477] underline font-bold mt-1">Reset Filters</button>
                </div>
              ) : (
                filteredModels.map(m => {
                  const isSelected = selectedModel === m.id;
                  return (
                    <div
                      key={m.id}
                      onClick={() => {
                        setSelectedModel(m.id);
                        setImageModelChoice(m.id);
                        setIsModelModalOpen(false);
                        toast.success(`Selected model: ${m.name}`);
                      }}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2.5 group ${
                        isSelected
                          ? 'bg-[#1E1E22] border-[#E7C477] ring-2 ring-[#E7C477]/30 shadow-xl'
                          : 'bg-[#141416] border-white/10 hover:border-white/30 hover:bg-[#1E1E22]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${isSelected ? 'border-[#E7C477] bg-[#E7C477]' : 'border-white/30 group-hover:border-white/60'}`}>
                            {isSelected && <Check size={11} className="text-black stroke-[3]" />}
                          </div>
                          <div>
                            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                              {m.name}
                              {m.releaseLabel && <span className="text-xs px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">✨ {m.releaseLabel}</span>}
                              {m.nsfw && <span className="text-xs px-1 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">🔞</span>}
                            </h4>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[#F2D58D] bg-[#E7C477]/10 px-2 py-0.5 rounded-lg border border-[#E7C477]/20 shrink-0">
                          {m.price > 0 ? (billingInfo?.isCreator ? `$${m.price.toFixed(3)}` : `${m.price} credits`) : 'Free'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">{m.description || 'High-precision photorealistic AI image generation model.'}</p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {primaryReferenceOpen && selectedReferencePersona && <PersonaPrimaryReferenceDialog key={selectedReferencePersona.id} persona={selectedReferencePersona} onClose={()=>setPrimaryReferenceOpen(false)} onSaved={updated=>{setPersonas(previous=>previous.map(p=>p.id===updated.id?updated:p));}} />}
      {referencePickerOpen&&<CarouselImageDialog referenceGroups={referenceGroups} uploadGroup={activePersona.name || 'No persona'} loading={referenceLoading} libraryError={referenceError} purpose="reference" format="instagram" personaPhotos={[activePersona.referenceImage,activePersona.avatar,...(activePersona.additionalReferenceImages||[])].filter((u):u is string=>!!u)} libraryPhotos={(activePersona.visualLibrary||[]).map(i=>i.url)} onUploadReferences={async photos=>{
        const group = personas.some(p=>p.id===activePersona.id) ? activePersona.id : UNASSIGNED_LIBRARY_ID;
        const unique = [...new Map(photos.map(photo=>[photo.url, photo])).values()];
        const finished: {id:string;url:string;name:string}[]=[];
        const savedRows: GeneratedImage[]=[];
        const uploadedKeys=new Set<string>();
        let failures=0;
        for (const photo of unique) {
          try {
            // The image API stores the pixels privately before creating the Library record.
            const saved=await api.images.create(group,{id:await referenceUploadId(group,photo.url),url:photo.url,prompt:photo.name,timestamp:Date.now(),mediaType:'image',model:REFERENCE_UPLOAD_MODEL});
            const key=libraryMediaKey(saved.url);
            if (!uploadedKeys.has(key)) finished.push({id:saved.id,url:usableLibraryImage(saved.url)?saved.url:photo.url,name:photo.name});
            if (!uploadedKeys.has(key)) savedRows.push(saved);
            uploadedKeys.add(key);
          } catch { failures++; }
        }
        if (savedRows.length) setPersonas(current=>current.map(p=>p.id===group?{...p,visualLibrary:[...savedRows,...(p.visualLibrary||[]).filter(i=>!savedRows.some(s=>s.id===i.id))]}:p));
        setRefImages(current=>{
          const seen=new Set(current.map(i=>libraryMediaKey(i.url)));
          return [...current,...finished.filter(i=>{const key=libraryMediaKey(i.url);if(seen.has(key))return false;seen.add(key);return true;})];
        });
        if (finished.length) window.dispatchEvent(new Event(STUDIO_LIBRARY_CHANGE));
        if (failures) throw new Error(`${failures} of ${unique.length} photos could not be saved. Try those files again.`);
        setReferencePickerOpen(false);
      }} onChoose={url=>{if(url)setRefImages(prev=>prev.some(i=>libraryMediaKey(i.url)===libraryMediaKey(url))?prev:[...prev,{id:crypto.randomUUID(),url,name:'Library reference'}]);setReferencePickerOpen(false)}} onClose={()=>setReferencePickerOpen(false)}/>}
      <AssetPickerModal
        isOpen={isCreateAssetPickerOpen}
        onClose={() => setIsCreateAssetPickerOpen(false)}
        onSelectAsset={(url) => {
          if (createAssetPickerCallback) createAssetPickerCallback(url);
        }}
        title={createAssetPickerTitle}
        acceptMediaType={createAssetPickerMediaType}
        currentPersona={persona}
      />
    </div>
  );
}
