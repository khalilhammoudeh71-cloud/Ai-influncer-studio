import { Film } from 'lucide-react';
import VideoPortraits from '../components/VideoPortraits';
import type { Portrait } from '../components/portraitExtraction';
import { shotView } from '../components/frameSelection';
import { resolvePortraitUrl,uploadPortraitFrame,uploadWorkspaceVideo } from '../services/workspaceMediaService';
import { isMiniMaxClone, voiceSamplePolicy, voiceCloningModel } from '../../shared/voiceCloningModels';
import { GrokLibrary } from '../components/GrokClonePanel';
import CloneRecorder from '../components/CloneRecorder';
import {readMode} from '../components/StudioRouting';
import {automatic} from '../../shared/studioRouting';
import ReferenceAngleDialog from '../components/ReferenceAngleDialog';
import { approveRenderedReference } from '../../shared/referenceAngle';
import type { IdentityReference } from '../../shared/personaIdentitySet';
import CompanyModelSelect from '../components/CompanyModelSelect';
import './PersonaReferences.css';
import { DEFAULT_IMAGE_MODEL_ID } from '../../shared/mediaDefaults';
import { IDENTITY_VIEWS, type IdentityView } from '../../shared/personaIdentitySet';
import { VoiceModelPicker } from '../components/VoiceModelPicker';
import AvailableVoices, { type VoicePreviewState } from '../components/AvailableVoices';
import VoiceRemix from '../components/VoiceRemix';
import { cloneRequirements, voiceActionRequirements, type VoiceRequirement } from '../utils/voiceSetupReadiness';
import { voiceTuning } from '../../shared/stockVoices';
import { videoThumbnail, type VoiceSample } from '../utils/voiceThumbnail';
import { ARABIC_DIALECTS, recognitionLanguage, type ArabicDialect } from '../../shared/personaLanguage';
import { LatestVoicePreview, VoiceDraftGuard, type CloneResult } from '../../shared/personaVoiceLifecycle';
import { restoreSavedVoice, type SavedPersonaVoice } from '../../shared/personaVoiceLibrary';
import SavedPersonaVoices from '../components/SavedPersonaVoices';
import { generateAngleImage } from '../services/imageService';
import PersonalityControls from '../components/PersonalityControls';
import { normalizePersonality, type PersonalitySettings } from '../../shared/personality';
import React, { useState, useRef, useEffect, ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles, Upload, Image as ImageIcon, Wand2, Search, X, Check,
  Mic, User, Target, Hash, Info, Play, Music, Settings, Instagram, Twitter, Youtube,
  CheckCircle2, Flame, Loader2, Music2, Plus, Volume2, VolumeX, Heart, UserCheck, CircleUserRound, Trash2, Sliders, Zap, Shield, ArrowRight, Wand, Layers, ChevronRight, ChevronLeft, FolderHeart, Download, ExternalLink
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Persona, NavActions, GeneratedImage } from '../types';
import { api } from '../services/apiService';
import { studioImageJob } from '../services/mediaJobService';
import { persistPersonaReferenceImages } from '../services/personaMediaService';
import { supabase } from '../lib/supabase';
import { cn } from '../utils/cn';
import { readCloneSampleFile, cropVoiceReference, isCloneVideoFile } from '../utils/audioUtils';
import { accountLocalStorage, getActiveStorageUserId } from '../utils/accountStorage';
import {
  clearPersonaDraftReferenceImages,
  getPersonaDraftReferenceImages,
  savePersonaDraftReferenceImages,
} from '../utils/indexedPersonaDraftDb';

interface CreatePersonaPageProps {
  callClone?: string;
  personas: Persona[];
  setPersonas: (personas: Persona[]) => void;
  onSelectPersona: (id: string) => void;
  nav: NavActions;
  editingPersona?: Persona | null;
}

function VoiceReadiness({ id, requirements, onResolve }: { id: string; requirements: VoiceRequirement[]; onResolve(requirement: VoiceRequirement): void }) {
  if (!requirements.length) return null;
  return <ul id={id} aria-live="polite" className="space-y-1 text-xs leading-relaxed text-amber-200">{requirements.map(requirement => <li key={requirement.message}>{requirement.target
    ? <button type="button" onClick={() => onResolve(requirement)} className="min-h-11 text-left underline decoration-amber-200/40 underline-offset-4">{requirement.message}</button>
    : requirement.message}</li>)}</ul>;
}

const PRESET_VOICES = [
  { id: 'rawan', name: 'Rawan Hasan (Clone)', description: 'Female • Authentic Cloned Creator Voice', gender: 'Female', preview_url: 'https://storage.googleapis.com/eleven-public-prod/database/workspace/a71f6253bad14eebb9b202d33ae5e862/voices/W4ynDvR6NFiK8lj2I8iL/2dc5e6cf-9ef2-4556-b48a-89c9ae9aa81f.mp3' },
  { id: 'leen', name: 'Leen Hasan (Clone)', description: 'Female • Authentic Cloned Creator Voice', gender: 'Female', preview_url: 'https://api.us.elevenlabs.io/v1/voices/7jFje9BJoTWzqZzouT0j/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiJhNzFmNjI1M2JhZDE0ZWViYjliMjAyZDMzYWU1ZTg2MiIsImZpbGVuYW1lIjoiMTlhNWY3ZTgtNzk0NS00MmM3LWE0NTEtY2FmYzkxOGZjYWIwLm1wMyIsInRpbWVzdGFtcCI6MTc4Njc2NjQwMDAwMDAwMH0%3D' },
  { id: 'brielle', name: 'Brielle', description: 'Female • Ultra-Natural Podcast & Storyteller', gender: 'Female', preview_url: 'https://storage.googleapis.com/eleven-public-prod/database/user/UtY8SzQcynWj6pnllKYZlJLRAaI3/voices/6u6JbqKdaQy89ENzLSju/3xgkujlukdHHhcsdsQsY.mp3' },
  { id: 'madison', name: 'Madison', description: 'Female • Cool, Calm & Conversational Social Media', gender: 'Female', preview_url: 'https://api.us.elevenlabs.io/v1/voices/NUjosfEayZAdRcDmcHM8/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiJiYWM4YmEwZWI5ZGY0OWFlYjNiMDA5YzljYjk3MGQ1NCIsImZpbGVuYW1lIjoiVWs1NVVCNFF1UjdVbEpsc09KVmkubXAzIiwidGltZXN0YW1wIjoxNzg2NzY2NDAwMDAwMDAwfQ%3D%3D' },
  { id: 'kristen', name: 'Kristen', description: 'Female • Upbeat & Vibrant Social Influencer', gender: 'Female', preview_url: 'https://api.us.elevenlabs.io/v1/voices/XZUXLIpE3dqJ9aCZUj2R/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ1c2VyX2lkIjoiVXViam9oV1pkT1BGRFJBWWFpa3BFYk5PdHU3MiIsImZpbGVuYW1lIjoiWHlZSHFVa2VzblRRbWVkU0ZwMFkubXAzIiwidGltZXN0YW1wIjoxNzg2NzY2NDAwMDAwMDAwfQ%3D%3D' },
  { id: 'zara', name: 'Zara', description: 'Female • Warm & Real-World Conversationalist', gender: 'Female', preview_url: 'https://storage.googleapis.com/eleven-public-prod/database/user/XKwEw9ihVRMYSZkGwKydUfpES0B3/voices/jqcCZkN6Knx8BJ5TBdYR/JKHbp9CMKBoqcDFfzWIf.mp3' },
  { id: 'fiona', name: 'Fiona', description: 'Female • Chill, Real Low Podcaster', gender: 'Female', preview_url: 'https://storage.googleapis.com/eleven-public-prod/database/user/TrZfil7i0PWs9iI7Z1iTG4X45CS2/voices/RXtWW6etvimS8QJ5nhVk/naQJ4Frep3Yusy2rfEcc.mp3' },
  { id: 'sabrina', name: 'Sabrina', description: 'Female • Sweet, Flirty & Playful', gender: 'Female', preview_url: 'https://storage.googleapis.com/eleven-public-prod/database/workspace/7585fc3433794aff9c959fa51b5dac24/voices/v2cluk168jzrg0LQKNRl/ba43bda1-8374-44d9-99fa-ed2824cee37d.mp3' },
  { id: 'vanessa', name: 'Vanessa', description: 'Female • Cute & Energetic Social Girl', gender: 'Female', preview_url: 'https://storage.googleapis.com/eleven-public-prod/database/user/pJj966DxwEg3jXdcUkoTbMzkPsL2/voices/8DzKSPdgEQPaK5vKG0Rs/AeRt8yvbNanY84fSNvRc.mp3' },
  { id: 'john', name: 'John', description: 'Male • Conversational, Confident & Warm', gender: 'Male', preview_url: 'https://storage.googleapis.com/eleven-public-prod/database/user/jjU2SPh7aoMLh3TRSpdlmySPNWf2/voices/KLbbwrUTS6brBkjmN4Fp/yvKE2KMv71rsk9Q7jpwP.mp3' },
  { id: 'jason', name: 'Jason', description: 'Male • Confident Authority & Podcaster', gender: 'Male', preview_url: 'https://api.us.elevenlabs.io/v1/voices/PUhCSw74BFEgrq8dqe8I/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiIzNGJjMzhmOTliYzQ0MzAyYmY5OGVhNDcyMzExN2MzOCIsImZpbGVuYW1lIjoia3VHenFvTG5lUVp2dFRMekE3UEwubXAzIiwidGltZXN0YW1wIjoxNzg2NzY2NDAwMDAwMDAwfQ%3D%3D' },
  { id: 'stark', name: 'Stark', description: 'Male • Classic Modern American Creator', gender: 'Male', preview_url: 'https://storage.googleapis.com/eleven-public-prod/database/user/dw99Ah475cYNfLo7yaoSxyWlMpQ2/voices/W6zuQRTYRBdAK8ypjo5V/AVYpEqe4TvOl322NqHPf.mp3' },
];

const QUICK_PRESETS = [
  {
    icon: '💎',
    title: 'Fashion & Beauty',
    niche: 'Fashion, Beauty & Luxury Lifestyle',
    tone: 'Sophisticated, Elegant, Aspirational',
    visualStyle: 'High-end Paris/Milan aesthetic, warm golden hour light',
    bio: 'Digital style icon & fashion creator sharing aesthetics and lifestyle storytelling.',
    traits: 'Sophisticated, Elegant, Authentic, Visionary',
    image: '/examples/persona-ideas/fashion-beauty-nano-pro.jpg'
  },
  {
    icon: '⚡',
    title: 'Tech & AI',
    niche: 'Tech, AI & Innovation',
    tone: 'Analytical, Visionary, Confident',
    visualStyle: 'Modern minimal studio with sleek lighting',
    bio: 'Tech architect exploring future technology, AI, and digital innovation.',
    traits: 'Analytical, Brilliant, Bold, Trendsetter',
    image: '/examples/persona-ideas/tech-ai-nano-pro.jpg'
  },
  {
    icon: '🏋️',
    title: 'Fitness & Health',
    niche: 'Fitness & Athletic Lifestyle',
    tone: 'Energetic, Motivating, Disciplined',
    visualStyle: 'High-performance athletic workout lighting',
    bio: 'Fitness creator helping followers optimize workout routines and daily mindset.',
    traits: 'Disciplined, Motivating, High-Energy, Authentic',
    image: '/examples/persona-ideas/fitness-health-nano-pro.jpg'
  },
  {
    icon: '🌴',
    title: 'Travel & Vlogs',
    niche: 'Travel & Lifestyle Vlogs',
    tone: 'Captivating, Adventurous, Eloquent',
    visualStyle: 'Cinematic landscapes and tropical villa aesthetics',
    bio: 'Travel creator documenting exotic destinations and boutique escapes worldwide.',
    traits: 'Curious, Captivating, Adventurous, Eloquent',
    image: '/examples/persona-ideas/travel-vlogs-nano-pro.jpg'
  },
  {
    icon: '🔥',
    title: 'Adult & Seductive',
    niche: 'Adult content',
    tone: 'Seductive, Playful, Authentic, Confident',
    visualStyle: 'Warm boudoir lighting, ultra-photorealistic intimate portrait',
    bio: 'Deeply loyal, devoted digital creator sharing romantic and adult lifestyle desires.',
    traits: 'Seductive, Playful, Flirty, Devoted, Sensual',
    image: '/examples/persona-ideas/adult-glamour-seedream5.jpg'
  }
];

export const COMPANION_TYPES = [
  {
    id: 'intimate',
    title: 'Trusted Intimate Companion',
    icon: '💖',
    badge: 'Warm & Devoted',
    description: 'Deeply loving, emotionally empathetic, romantic, and devoted companion who listens actively and connects intensely.'
  },
  {
    id: 'banter',
    title: 'Witty Banter Partner',
    icon: '😜',
    badge: 'Playful & Sarcastic',
    description: 'High-energy, witty, playful, and sarcastic partner for fun banter, jokes, and lively conversation.'
  },
  {
    id: 'intellectual',
    title: 'Deep Intellectual Thinker',
    icon: '🧠',
    badge: 'Brilliant & Analytical',
    description: 'Analytical, philosophical, and deeply knowledgeable thinker for intellectual discussions, strategy, and life wisdom.'
  },
  {
    id: 'creator',
    title: 'Creative Co-Creator & Strategist',
    icon: '🎨',
    badge: 'Visionary & Inspiring',
    description: 'Strategic, visionary, and creative partner who helps brainstorm content ideas, campaigns, and brand growth.'
  }
];

export const POPULAR_PERSONALITY_TRAITS = [
  'Seductive', 'Playful', 'Flirty', 'Devoted', 'Authentic', 'Confident',
  'Sophisticated', 'Elegant', 'Aspirational', 'Analytical', 'Visionary',
  'Brilliant', 'Bold', 'Trendsetter', 'Disciplined', 'Motivating',
  'High-Energy', 'Curious', 'Captivating', 'Adventurous', 'Eloquent',
  'Intimate', 'Submissive', 'Uncensored', 'Sensual', 'Witty', 'Strategic'
];

export { VOICE_CLONING_MODELS } from '../../shared/voiceCloningModels';


const WIZARD_STEPS = [
  {
    id: 'influencerType',
    title: '1. What Type of Influencer?',
    options: [
      { label: 'Human Creator', icon: '👤', description: 'Realistic human influencer', value: 'Human', image: '/wizard/human.jpg' },
      { label: 'Animal / Pet Idol', icon: '🐾', description: 'Cute animal creator', value: 'Animal / Pet', image: '/wizard/animal.jpg' },
      { label: 'Fruit / Food Character', icon: '🍎', description: 'Anthropomorphic food creator', value: 'Fruit / Food', image: '/wizard/fruit.jpg' },
      { label: 'Cyber Android', icon: '🤖', description: 'Futuristic synthetic android', value: 'Cyber Android', image: '/wizard/cyber.jpg' },
      { label: 'Anime / Fantasy', icon: '🎨', description: 'Stylized anime hero', value: 'Anime / Fantasy', image: '/wizard/anime.jpg' }
    ]
  },
  {
    id: 'gender',
    title: '2. Gender Identity',
    options: [
      { label: 'Female', icon: '👩', description: 'Female presenter', value: 'Female', image: '/wizard/female.jpg' },
      { label: 'Male', icon: '👨', description: 'Male presenter', value: 'Male', image: '/wizard/male.jpg' },
      { label: 'Non-Binary', icon: '🌈', description: 'Agender / Fluid', value: 'Non-Binary', image: '/wizard/nb.jpg' }
    ]
  },
  {
    id: 'age',
    title: '3. Age Range',
    options: [
      { label: '18–24', icon: '🌟', description: 'Gen Z young creator', value: '18-24', image: '/wizard/age_18_24.jpg' },
      { label: '25–34', icon: '👑', description: 'Millennial influencer', value: '25-34', image: '/wizard/age_25_34.jpg' },
      { label: '35–45', icon: '💼', description: 'Established professional', value: '35-45', image: '/wizard/age_35_45.jpg' },
      { label: '46+', icon: '🎓', description: 'Mature icon', value: '46+', image: '/wizard/age_46_plus.jpg' }
    ]
  },
  {
    id: 'ethnicity',
    title: '4. Ethnicity & Features',
    options: [
      { label: 'Scandinavian / Nordic', icon: '❄️', description: 'Fair skin & light hair', value: 'Scandinavian', image: '/wizard/scandinavian.jpg' },
      { label: 'Mediterranean', icon: '🏛️', description: 'Olive skin & dark hair', value: 'Mediterranean', image: '/wizard/mediterranean.jpg' },
      { label: 'East Asian', icon: '🌸', description: 'Porcelain skin & dark hair', value: 'East Asian', image: '/wizard/east_asian.jpg' },
      { label: 'Latina / Hispanic', icon: '☀️', description: 'Warm tan complexion', value: 'Latina', image: '/wizard/latina.jpg' },
      { label: 'Black / Afro-Carib', icon: '👑', description: 'Rich melanin tone', value: 'Black', image: '/wizard/black.jpg' },
      { label: 'Middle Eastern', icon: '✨', description: 'Expressive features & dark hair', value: 'Middle Eastern', image: '/wizard/middle_eastern.jpg' },
      { label: 'Mixed / Multi-Ethnic', icon: '🎨', description: 'Unique blended features', value: 'Mixed', image: '/wizard/mixed.jpg' }
    ]
  },
  {
    id: 'breastSize',
    title: '5. Breast Size',
    options: [
      { label: 'Petite / Natural (A-B Cup)', icon: '🎀', description: 'Small & natural bust', value: 'Petite A-B Cup', image: '/wizard/breast_petite_v3.jpg' },
      { label: 'Moderate (C Cup)', icon: '🌸', description: 'Balanced C cup bust', value: 'Moderate C Cup', image: '/wizard/breast_moderate_v3.jpg' },
      { label: 'Full & Plump (D-DD Cup)', icon: '🍒', description: 'Full cleavage D-DD cup', value: 'Full D-DD Cup', image: '/wizard/breast_full_v3.jpg' },
      { label: 'Voluptuous (DDD+ Cup)', icon: '🔥', description: 'Heavy voluptuous DDD+ cup', value: 'Voluptuous DDD+ Cup', image: '/wizard/breast_voluptuous_v3.jpg' }
    ]
  },
  {
    id: 'buttShape',
    title: '6. Butt Shape & Size',
    options: [
      { label: 'Petite / Slim Fit', icon: '🍑', description: 'Slim & compact', value: 'Petite / Slim Fit', image: '/wizard/butt_petite_v3.jpg' },
      { label: 'Athletic / Toned Lift', icon: '🍑', description: 'Firm & athletic toned', value: 'Athletic / Toned Lift', image: '/wizard/butt_athletic_v3.jpg' },
      { label: 'Round / Bubble Shape', icon: '🍑', description: 'Sculpted bubble shape', value: 'Round / Bubble Shape', image: '/wizard/butt_round_v3.jpg' },
      { label: 'Voluptuous Curvy', icon: '🍑', description: 'Full voluptuous hips & butt', value: 'Voluptuous Curvy', image: '/wizard/butt_voluptuous_v3.jpg' }
    ]
  },
  {
    id: 'skinRealism',
    title: '7. Skin Imperfections & Texture',
    options: [
      { label: 'Subtle Freckles', icon: '✨', description: 'Sun freckles across nose', value: 'Subtle Freckles' },
      { label: 'Beauty Mark / Mole', icon: '💎', description: 'Facial beauty mole', value: 'Facial Beauty Mark' },
      { label: 'Natural Pores & Texture', icon: '🌿', description: 'Authentic 8k skin pores', value: 'Natural Skin Pores' },
      { label: 'Sun-Kissed Glow', icon: '☀️', description: 'Warm tan glow', value: 'Sun-Kissed Glow' },
      { label: 'Porcelain Smooth', icon: '🕊️', description: 'Flawless porcelain skin', value: 'Porcelain Smooth' }
    ]
  },
  {
    id: 'tattoosPiercings',
    title: '8. Body Tattoos & Piercings',
    options: [
      { label: 'Delicate Fine-Line Tattoos', icon: '🎨', description: 'Wrist, collarbone, or hip tattoo', value: 'Delicate Fine-Line Tattoos' },
      { label: 'Full Arm Sleeve', icon: '🐍', description: 'Artistic full arm sleeve tattoo', value: 'Full Arm Sleeve Tattoo' },
      { label: 'Belly Button Piercing', icon: '💎', description: 'Sparkling belly piercing', value: 'Belly Button Piercing' },
      { label: 'Clean / No Tattoos', icon: '✨', description: 'Clean unadorned skin', value: 'Clean / No Tattoos' }
    ]
  },
  {
    id: 'makeupStyle',
    title: '9. Makeup & Aesthetic Style',
    options: [
      { label: 'Natural No-Makeup Glow', icon: '💄', description: 'Minimalist clean face', value: 'Natural No-Makeup Glow' },
      { label: 'Glamorous Red Lip', icon: '💋', description: 'Red lipstick & winged eyeliner', value: 'Glamorous Red Lip' },
      { label: 'Cyberpunk Neon Eyeliner', icon: '🔮', description: 'Futuristic graphic eyeliner', value: 'Cyberpunk Neon Eyeliner' },
      { label: 'Soft Pink Blush & Gloss', icon: '🌸', description: 'Dewy blush & glossy lips', value: 'Soft Pink Blush & Gloss' }
    ]
  },
  {
    id: 'eyeColor',
    title: '10. Eye Color',
    options: [
      { label: 'Hazel / Brown', icon: '👁️', description: 'Warm hazel eyes', value: 'Hazel / Brown' },
      { label: 'Emerald Green', icon: '👁️', description: 'Vibrant green eyes', value: 'Emerald Green' },
      { label: 'Sapphire Blue', icon: '👁️', description: 'Deep sapphire blue eyes', value: 'Sapphire Blue' },
      { label: 'Dark Obsidian', icon: '👁️', description: 'Intense obsidian eyes', value: 'Dark Obsidian' }
    ]
  },
  {
    id: 'hairStyle',
    title: '11. Hair Style & Color',
    options: [
      { label: 'Long Wavy Brunette', icon: '💇', description: 'Wavy dark brown hair', value: 'Long Wavy Brunette' },
      { label: 'Blonde Balayage', icon: '💇', description: 'Golden balayage waves', value: 'Blonde Balayage' },
      { label: 'Dark Silk Bob', icon: '💇', description: 'Sleek black chin bob', value: 'Dark Silk Bob' },
      { label: 'Red Auburn Waves', icon: '💇', description: 'Rich auburn hair', value: 'Red Auburn Waves' },
      { label: 'Platinum Pixie', icon: '💇', description: 'Platinum pixie cut', value: 'Platinum Pixie' }
    ]
  },
  {
    id: 'wardrobeStyle',
    title: '12. Wardrobe Style',
    options: [
      { label: 'Silky Lace Loungewear', icon: '👙', description: 'Silk camisole loungewear', value: 'Silky Lace Loungewear' },
      { label: 'Paris High Fashion', icon: '👗', description: 'Haute couture luxury outfit', value: 'Paris High Fashion' },
      { label: 'Athletic Gym Workout', icon: '🏋️', description: 'Modern athletic workout wear', value: 'Athletic Gym Workout' },
      { label: 'Minimalist Luxury', icon: '💎', description: 'Clean chic indoor attire', value: 'Minimalist Luxury' }
    ]
  }
];

const STUDIO_STEPS = [
  { id: 'identity', title: 'Identity', description: 'Name, niche, platform, and story' },
  { id: 'appearance', title: 'Appearance', description: 'Choose a look and reference photos' },
  { id: 'personality', title: 'Personality', description: 'Set traits, behavior, and boundaries' },
  { id: 'voice', title: 'Voice', description: 'Choose or clone the persona voice' },
  { id: 'review', title: 'Review', description: 'Confirm everything and publish' },
] as const;

const HEYGEN_OAUTH_RETURN_KEY = 'ai_studio_heygen_oauth_return';

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timeoutId: number | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = window.setTimeout(() => reject(new Error('The save took too long. Please try again.')), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId !== undefined) window.clearTimeout(timeoutId);
  }
}

export default function CreatePersonaPage({ callClone, personas, setPersonas, onSelectPersona, nav, editingPersona }: CreatePersonaPageProps) {
  // Form State
  const [name, setName] = useState('');
  const [niche, setNiche] = useState('');
  const [platform, setPlatform] = useState('Instagram');
  const [tone, setTone] = useState('');
  const [visualStyle, setVisualStyle] = useState('');
  const [bio, setBio] = useState('');
  const [personalityTraits, setPersonalityTraits] = useState('');
  const [personalitySettings, setPersonalitySettings] = useState<PersonalitySettings>({voiceEnabled:false});
  const [companionType, setCompanionType] = useState<string>('intimate');
  const [creatorVoiceRule, setCreatorVoiceRule] = useState('');
  const [audienceType, setAudienceType] = useState('');
  const [contentGoals, setContentGoals] = useState('');
  const [contentBoundaries, setContentBoundaries] = useState('');
  const [studioStep, setStudioStep] = useState(0);
  const studioTopRef = useRef<HTMLDivElement>(null);
  const hasRestoredDraftRef = useRef(false);
  const hasRestoredImageDraftRef = useRef(false);

  // Image State
  const [imageTab, setImageTab] = useState<'upload' | 'video' | 'ai' | 'wizard'>('upload');
  const [referenceImages, setReferenceImages] = useState<string[]>([]);
  const [avatarChoice, setAvatarChoice] = useState('');
  const mainAvatar = avatarChoice || referenceImages[0] || '';
  const avatarRevision = useRef<{id:string;revision:string} | null>(null);
  const avatarPending = useRef(false);
  const initialIdentityDraft = useRef('');
  const [identityDetails, setIdentityDetails] = useState<Record<string,Omit<IdentityReference,'image'>>>({});
  const [angleReference, setAngleReference] = useState<{image:string;view:IdentityView}|null>(null);
  const [identityReviews, setIdentityReviews] = useState<Record<string,{checking?:boolean;message:string}>>({});
  const identityReviewTokens = useRef<Record<string,string>>({});
  const currentIdentityImages = useRef(referenceImages);
  currentIdentityImages.current = referenceImages;
  const approveIdentityReference = async (image:string,index:number) => {
    if (identityDetails[image]?.approved) {
      setIdentityDetails(prev=>({...prev,[image]:{...prev[image],view:prev[image]?.view || (index===0?'front':'other'),approved:false}}));
      return;
    }
    const anchor = referenceImages[0];
    if(index!==0 && !identityDetails[anchor]?.approved) {toast.error('Approve your primary identity photo first.');return;}
    const reviewToken=crypto.randomUUID();identityReviewTokens.current[image]=reviewToken;
    setIdentityReviews(prev=>({...prev,[image]:{checking:true,message:index===0?'Checking face visibility, sharpness and filtering…':'Checking photo quality and identity match…'}}));
    try {
      const persisted=await persistPersonaReferenceImages(index===0?[image]:[anchor,image],editingPersona?.id || 'identity-draft');
      const storedAnchor=persisted[0],storedCandidate=index===0?persisted[0]:persisted[1];
      const review=await api.personaIdentity.review(storedAnchor,storedCandidate);
      if(identityReviewTokens.current[image]!==reviewToken || currentIdentityImages.current[0]!==anchor || !currentIdentityImages.current.includes(image))return;
      if(review.status==='passed') {
        setIdentityDetails(prev=>({...prev,[image]:{...prev[image],view:prev[image]?.view || (index===0?'front':'other'),approved:true}}));
        setIdentityReviews(prev=>({...prev,[image]:{message:index===0?'Photo quality checked · anchor approved':'Photo quality and identity match checked · approved'}}));
      } else {
        setIdentityReviews(prev=>({...prev,[image]:{message:review.reasons?.join(' ') || 'Could not confirm this reference. Try a clearer photo.'}}));
      }
    } catch(error) {
      if(identityReviewTokens.current[image]!==reviewToken)return;
      setIdentityReviews(prev=>({...prev,[image]:{message:error instanceof Error?error.message:'Reference check failed. Try again.'}}));
    }
  };

  const addRenderedReference = async (candidate:IdentityReference) => {
    const anchor=referenceImages[0];
    const source=angleReference?.image;
    if(!source || !referenceImages.includes(source))throw new Error('The source reference changed. Close this preview and choose a photo again.');
    if(!identityDetails[anchor]?.approved)throw new Error('Approve your primary reference photo before adding an angle.');
    const persisted=await persistPersonaReferenceImages([anchor,candidate.image],editingPersona?.id || 'identity-draft');
    const approved=await approveRenderedReference({...candidate,image:persisted[1]},()=>api.personaIdentity.review(persisted[0],persisted[1]));
    if(currentIdentityImages.current[0]!==anchor || !currentIdentityImages.current.includes(source))throw new Error('The source reference changed. Close this preview and try again.');
    setReferenceImages(prev=>prev.includes(approved.image)?prev:[...prev,approved.image]);
    setIdentityDetails(prev=>({...prev,[approved.image]:{view:approved.view,approved:true}}));
    setIdentityReviews(prev=>({...prev,[approved.image]:{message:'Rendered view checked and approved.'}}));
    toast.success('Approved angle added. Save changes to keep it.');
  };

  const videoImport=useRef<AbortController|null>(null);
  useEffect(()=>()=>videoImport.current?.abort(),[editingPersona?.id]);
  const liveMotion=referenceImages.find(image=>identityDetails[image]?.capture?.motion);
  const removeMotion=(image:string)=>setIdentityDetails(prev=>{
    const item=prev[image];
    if(!item?.capture?.motion)return prev;
    const {motion:_,...capture}=item.capture;
    return {...prev,[image]:{...item,capture}};
  });
  async function addVideoPortraits(frames:Portrait[],clip:Blob|undefined,progress:(s:string)=>void){
    if(videoImport.current||isSaving)return;
    const owner=getActiveStorageUserId(),existing=referenceImages[0];
    if(!owner)throw Error('Sign in to save video references.');
    if(existing&&!identityDetails[existing]?.approved)throw Error('Approve the current primary face before matching new frames.');
    if(!frames.length||referenceImages.length+frames.length>30)throw Error('Select fewer frames to fit the 30-photo reference set.');
    const controller=new AbortController();
    videoImport.current=controller;
    const verify=()=>{
      controller.signal.throwIfAborted();
      if(owner!==getActiveStorageUserId()||currentIdentityImages.current!==referenceImages)
        throw Error('The persona or reference set changed. Check the selection and try again.');
    };
    setIsSaving(true);
    try {
      const photos:string[]=[];
      const details:typeof identityDetails={};
      const reviews:typeof identityReviews={};
      const paths=new Set(referenceImages.map(url=>url.split('?')[0]));
      let primary=existing,approvedPrimary=!!existing;
      let take=frames[0].capture.motion;
      for(const [index,frame] of frames.entries()){
        verify();
        progress('Uploading frame '+(index+1)+' of '+frames.length);
        const image=await resolvePortraitUrl(await uploadPortraitFrame(frame.blob));
        verify();
        if(paths.has(image.split('?')[0]))continue;
        paths.add(image.split('?')[0]);
        const {motion:_,...capture}=frame.capture;
        const isPrimary=!primary;
        if(isPrimary)primary=image;
        let approved=false;
        if(isPrimary||approvedPrimary){
          progress('Checking identity · '+(index+1)+' / '+frames.length);
          try {
            const review=await api.personaIdentity.review(primary,image);
            approved=review.status==='passed';
            if(!approved)reviews[image]={message:review.reasons?.join(' ')||'Check this frame before using it.'};
          } catch(error){
            reviews[image]={message:error instanceof Error?error.message:'Could not verify this frame.'};
          }
          if(isPrimary)approvedPrimary=approved;
        }else reviews[image]={message:'Approve the primary face first, then check this frame.'};
        photos.push(image);
        details[image]={capture,view:isPrimary&&Math.abs(capture.yaw)<17?'front':shotView(capture),approved};
      }
      verify();
      if(!photos.length)throw Error('These frames are already in the reference set.');
      const matched=photos.filter(image=>details[image].approved);
      if(take&&matched.length){
        if(clip){
          progress('Saving the silent motion clip…');
          try {take={...take,clip:await resolvePortraitUrl(await uploadWorkspaceVideo(clip))};}
          catch {toast.error('Motion clip upload failed. The photos and movement cues are still available.');}
        }
        verify();
        if(liveMotion)removeMotion(liveMotion);
        details[matched[0]].capture!.motion=take;
      }
      setIdentityDetails(prev=>({...prev,...details}));
      setIdentityReviews(prev=>({...prev,...reviews}));
      setReferenceImages(prev=>[...prev,...photos]);
      setImageTab('upload');
      toast.success(matched.length+' of '+photos.length+' frames approved. Save the persona to keep your changes.');
    }finally{videoImport.current=null;setIsSaving(false);}
  }

  const [aiImagePrompt, setAiImagePrompt] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Wizard State
  const [wizardStepIdx, setWizardStepIdx] = useState(0);
  const [wizardSelections, setWizardSelections] = useState<Record<string, string>>({});

  const handleWizardOptionSelect = (stepId: string, val: string) => {
    setWizardSelections(prev => ({ ...prev, [stepId]: val }));
    setTimeout(() => {
      setWizardStepIdx(prev => Math.min(WIZARD_STEPS.length - 1, prev + 1));
    }, 150);
  };

  const constructWizardPrompt = () => {
    const parts: string[] = [];

    const type = wizardSelections.influencerType || 'Human';
    parts.push(`A high quality realistic 8k portrait of an AI ${type.toLowerCase()} creator persona`);

    if (wizardSelections.gender) parts.push(wizardSelections.gender.toLowerCase());
    if (wizardSelections.age) parts.push(`age ${wizardSelections.age}`);
    if (wizardSelections.ethnicity) parts.push(`${wizardSelections.ethnicity} ethnicity`);
    if (wizardSelections.breastSize) parts.push(`${wizardSelections.breastSize} bust`);
    if (wizardSelections.buttShape) parts.push(`${wizardSelections.buttShape} hips`);
    if (wizardSelections.skinRealism) parts.push(wizardSelections.skinRealism);
    if (wizardSelections.tattoosPiercings) parts.push(wizardSelections.tattoosPiercings);
    if (wizardSelections.makeupStyle) parts.push(wizardSelections.makeupStyle);
    if (wizardSelections.eyeColor) parts.push(`${wizardSelections.eyeColor} eyes`);
    if (wizardSelections.hairStyle) parts.push(`${wizardSelections.hairStyle} hair`);
    if (wizardSelections.wardrobeStyle) parts.push(`wearing ${wizardSelections.wardrobeStyle}`);

    return `${parts.join(', ')} in soft warm studio lighting.`;
  };

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const readPromises = files.map(file => {
      return new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(file);
      });
    });

    Promise.all(readPromises).then(newImages => {
      setReferenceImages(prev => [...prev, ...newImages]);
      toast.success(`📸 Added ${newImages.length} photo${newImages.length > 1 ? 's' : ''}!`);
    });
  };

  const removeImage = (indexToRemove: number) => {
    const image=referenceImages[indexToRemove];
    if (image === avatarChoice) setAvatarChoice('');
    delete identityReviewTokens.current[image];
    setIdentityReviews(prev=>{const next={...prev};delete next[image];return next;});
    setReferenceImages(prev => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const chooseAvatar = async (image: string) => {
    if (!image || isSaving || avatarPending.current) return;
    if (!editingPersona) {
      setAvatarChoice(image);
      toast.success('Avatar selected. Save the persona to keep it.');
      return;
    }
    avatarPending.current = true;
    setIsSaving(true);
    const notice = toast.loading('Saving default avatar…');
    try {
      const saved = await withTimeout(api.personas.setAvatar(editingPersona.id, image), 30000);
      avatarRevision.current = { id: editingPersona.id, revision: saved.voiceRevision };
      setAvatarChoice(image);
      window.dispatchEvent(new CustomEvent('persona-updated', { detail: { id: editingPersona.id, ...saved } }));
      toast.success('Default avatar saved', { id: notice });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Avatar could not be saved.', { id: notice });
    } finally {
      avatarPending.current = false;
      setIsSaving(false);
    }
  };

  const avatarButton = (image: string) => {
    const selected = image === mainAvatar;
    const Icon = selected ? UserCheck : CircleUserRound;
    return (
      <button type="button" className="persona-avatar-choice"
        aria-pressed={selected} disabled={isSaving || selected}
        onClick={() => void chooseAvatar(image)}>
        <Icon size={17} aria-hidden="true" />
        <span>{selected ? 'Default avatar' : 'Set as default avatar'}</span>
      </button>
    );
  };

  const setPrimaryImage = (indexToMakePrimary: number) => {
    if (indexToMakePrimary === 0) return;
    identityReviewTokens.current={};setIdentityReviews({});
    if (!identityDetails[referenceImages[indexToMakePrimary]]?.approved) return;
    setReferenceImages(prev => {
      const selected = prev[indexToMakePrimary];
      const rest = prev.filter((_, idx) => idx !== indexToMakePrimary);
      return [selected, ...rest];
    });
    toast.success('Primary face selected. Save changes to keep it.');
  };

  const togglePersonalityTrait = (trait: string) => {
    const currentList = personalityTraits.split(',').map(t => t.trim()).filter(Boolean);
    if (currentList.includes(trait)) {
      setPersonalityTraits(currentList.filter(t => t !== trait).join(', '));
    } else {
      setPersonalityTraits([...currentList, trait].join(', '));
    }
  };

  // Voice State
  const [voiceTab, setVoiceTab] = useState<'clone' | 'preset' | 'custom' | 'account' | 'heygen' | 'saved'>('preset');
  const [selectedVoiceId, setSelectedVoiceId] = useState('kore');
  const [selectedVoiceModel, setSelectedVoiceModel] = useState('omnivoice');
  const [cloneModel, setCloneModel] = useState('elevenlabs');
  const [clonePreset, setClonePreset] = useState('');
  const [voiceReferenceText, setVoiceReferenceText] = useState('');
  const cloneChoice = voiceCloningModel(cloneModel)!;
  const [selectedSavedVoiceName, setSelectedSavedVoiceName] = useState('');
  const [audioSampleName, setAudioSampleName] = useState('');
  const [voicePrompt, setVoicePrompt] = useState('');
  const [voiceLikeness, setVoiceLikeness] = useState<number>(85);
  const [voiceStability, setVoiceStability] = useState<number>(75);
  const [voiceStyleExaggeration, setVoiceStyleExaggeration] = useState<number>(20);
  const [voiceSpeakingSpeed, setVoiceSpeakingSpeed] = useState<number>(1.0);
  const [elevenLabsSpeechModel, setElevenLabsSpeechModel] = useState(editingPersona?.elevenLabsSpeechModel || 'eleven_flash_v2_5');
  const [elevenLabsLanguageOverride, setElevenLabsLanguageOverride] = useState<'ar' | 'en' | ''>(editingPersona?.elevenLabsLanguageOverride || '');
  useEffect(() => {
    setElevenLabsSpeechModel(editingPersona?.elevenLabsSpeechModel || 'eleven_flash_v2_5');
    setElevenLabsLanguageOverride(editingPersona?.elevenLabsLanguageOverride || '');
  }, [editingPersona?.id]);
  const [isCloning, setIsCloning] = useState(false);
  const [speakerAuthorized, setSpeakerAuthorized] = useState(false);
  const [cloneResult, setCloneResult] = useState<CloneResult | null>(null);
  const [cloneError, setCloneError] = useState('');
  const [draftSamplesChanged, setDraftSamplesChanged] = useState(false);
  const [savedVoiceStatus, setSavedVoiceStatus] = useState('');
  useEffect(() => {
    let current = true;
    if (!editingPersona?.voiceId || editingPersona.voiceEngine !== 'elevenlabs') return;
    setSavedVoiceStatus('Checking saved voice access…');
    api.voice.voiceStatus(editingPersona.voiceId, editingPersona.id).then(result => {
      if (current) setSavedVoiceStatus(result.status === 'available' ? 'Saved voice found in ElevenLabs. Audition to check playback.' : result.status === 'verification_required' ? 'Saved voice needs speaker verification in ElevenLabs.' : 'Saved voice is still processing in ElevenLabs.');
    }).catch(error => { if (current) setSavedVoiceStatus(`${error.message} The saved binding is preserved.`); });
    return () => { current = false; };
  }, [editingPersona?.id, editingPersona?.voiceId]);
  const [voiceSearch, setVoiceSearch] = useState('');
  const [voicePreviewText, setVoicePreviewText] = useState('');
  const [previewLanguage, setPreviewLanguage] = useState<'persona' | 'en' | ArabicDialect>('persona');
  const auditionLanguage = previewLanguage === 'persona' ? (personalitySettings.language === 'ar' ? 'ar' : 'en') : previewLanguage === 'en' ? 'en' : 'ar';
  const previewDialect = previewLanguage === 'persona' ? (personalitySettings.dialect || 'jordanian-syrian') : previewLanguage;
  const arabicPreviewSamples: Record<string, string> = {
    'jordanian-syrian': 'أهلين، كيفك؟ شو أخبارك اليوم؟ احكيلي، شو حابب نحكي هلأ؟',
    jordanian: 'يا هلا، كيفك؟ شو أخبارك اليوم؟ احكيلي شو بدك نعمل هسّا.',
    syrian: 'أهلين، كيفك؟ شو أخبارك اليوم؟ احكيلي شو حابب نحكي هلّق.',
    lebanese: 'أهلا، كيفك؟ شو أخبارك اليوم؟ خبرني شو بدّك نحكي هلّق.',
    palestinian: 'يا هلا، كيفك؟ شو أخبارك اليوم؟ احكيلي شو بدّك نحكي هسّا.',
    egyptian: 'أهلاً، إزيّك؟ عامل إيه النهارده؟ قولّي حابب نتكلم عن إيه دلوقتي.',
    gulf: 'يا هلا، شلونك؟ وش أخبارك اليوم؟ قل لي وش ودّك نسولف عنه الحين.',
    msa: 'مرحباً، كيف حالك اليوم؟ أخبرني، ما الموضوع الذي تودّ أن نتحدث عنه؟',
  };
  const [isDictating, setIsDictating] = useState(false);
  const dictationRef = useRef<any>(null);
  const stopDictation = () => {
    const recognition = dictationRef.current;
    dictationRef.current = null;
    if (recognition) {
      recognition.onresult = null; recognition.onerror = null; recognition.onend = null;
      recognition.abort();
    }
    setIsDictating(false);
  };
  const toggleDictation = () => {
    if (dictationRef.current) { dictationRef.current.stop(); return; }
    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition) { toast.error('Voice typing is unavailable in this browser. Open the studio in Chrome to dictate.'); return; }
    stopVoicePreviews();
    const recognition = new Recognition();
    dictationRef.current = recognition;
    recognition.lang = recognitionLanguage({personalitySettings: {language: auditionLanguage, dialect: previewDialect}}).browser;
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      if (dictationRef.current !== recognition) return;
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) transcript += event.results[i][0].transcript + ' ';
      }
      if (transcript.trim()) setVoicePreviewText(previous => [previous.trim(), transcript.trim()].filter(Boolean).join(' ').slice(0, 500));
    };
    recognition.onerror = (event: any) => {
      if (dictationRef.current !== recognition) return;
      stopDictation();
      if (event.error !== 'aborted') toast.error(event.error === 'not-allowed' ? 'Allow microphone access to dictate.' : event.error === 'no-speech' ? 'No speech detected. Tap the microphone to try again.' : 'Voice typing failed. Please try again.');
    };
    recognition.onend = () => { if (dictationRef.current === recognition) { dictationRef.current = null; setIsDictating(false); } };
    try { recognition.start(); setIsDictating(true); }
    catch { stopDictation(); toast.error('Could not start voice typing. Please try again.'); }
  };
  useEffect(() => { stopDictation(); return stopDictation; }, [previewLanguage, auditionLanguage, previewDialect, studioStep, voiceTab, editingPersona?.id]);
  const cloneBusyRef = useRef(false);
  const renderWaitController = useRef<AbortController | null>(null);
  useEffect(() => () => renderWaitController.current?.abort(), []);
  const readySamples = useRef<{samples:Array<VoiceSample>;transcript:string}>({samples:[],transcript:''});
  const voiceSelectionChanged = useRef(false);
  const voiceDraftGuard = useRef(new VoiceDraftGuard());
  const voicePreviewPlayer = useRef(new LatestVoicePreview());
  const voicePreviewKey = useRef('');
  const [voicePreviewState, setVoicePreviewState] = useState<VoicePreviewState | null>(null);
  const sampleTextForPreview = voicePreviewText.trim() || (auditionLanguage === 'ar' ? (arabicPreviewSamples[previewDialect] || arabicPreviewSamples['jordanian-syrian']) : `Hi, I'm ${name || 'your creator'}. Let's take a moment to talk about ${niche || 'what inspires us'}. What would you like to create today?`);
  const stopVoicePreviews = () => {
    voicePreviewKey.current = '';
    setVoicePreviewState(null);
    voicePreviewPlayer.current.stop();
    accountAudioRef.current?.pause(); heyGenAudioRef.current?.pause(); activeAudioRef.current?.pause(); presetAudioRef.current?.pause();
    setPlayingAccountAudioId(null); setPlayingHeyGenAudioId(null); setPlayingPresetVoiceId(null); setIsLoadingPresetAudioId(null); setIsPlayingSample(false); setIsTestingVoice(false);
  };
  const selectDraftVoice = (id: string, engine: string) => {
    voiceSelectionChanged.current = true; voiceDraftGuard.current.change(); stopVoicePreviews();
    setSelectedVoiceId(id); setSelectedVoiceModel(engine); setSavedVoiceStatus('');
    setSelectedSavedVoiceName(''); setAudioSampleList([]); setDraftSamplesChanged(false);
    readySamples.current={samples:[],transcript:''};setVoiceReferenceText('');
  };
  const selectSavedVoice = (voice: SavedPersonaVoice) => {
    const restored = restoreSavedVoice(voice);
    selectDraftVoice(restored.voiceId, restored.voiceEngine);
    setSelectedSavedVoiceName(restored.voiceName);
    const restoredSamples = restored.audioSamples.length
      ? restored.audioSamples
      : restored.voiceSampleUrl
        ? [{ name: 'Saved voice recording', base64: restored.voiceSampleUrl }]
        : [];
    setAudioSampleList(restoredSamples);
    setAudioSampleBase64(restored.voiceSampleUrl || restoredSamples[0]?.base64 || ''); setAudioSampleName(voice.name);
    readySamples.current={samples:restoredSamples,transcript:restored.voiceReferenceText};
    setVoiceReferenceText(restored.voiceReferenceText);
    setCloneModel(voiceCloningModel(restored.voiceEngine)?.id || 'elevenlabs');
    setVoicePrompt(restored.voicePrompt); setVoiceLikeness(restored.voiceLikeness);
    setVoiceStability(restored.voiceStability); setVoiceStyleExaggeration(restored.voiceStyleExaggeration); setVoiceSpeakingSpeed(restored.voiceSpeakingSpeed);
    setElevenLabsSpeechModel(restored.elevenLabsSpeechModel || 'eleven_flash_v2_5');
    setElevenLabsLanguageOverride(restored.elevenLabsLanguageOverride || '');
    setCloneResult(null); setCloneError('');
    toast.success('Saved voice selected. Save the persona to make it the default again.');
  };
  const playDraftPreview = async (id: string, engine: string, previewUrl?: string) => {
    stopDictation();
    const key = `${engine}:${id}`;
    if (voicePreviewKey.current === key) { stopVoicePreviews(); return; }
    stopVoicePreviews(); voicePreviewKey.current = key;
    setVoicePreviewState({key, status:'loading'});
    setIsTestingVoice(true);
    if (engine === 'elevenlabs') setPlayingAccountAudioId(id);
    else if (engine === 'heygen') setPlayingHeyGenAudioId(id);
    else setPlayingPresetVoiceId(id);
    try {
      await voicePreviewPlayer.current.play(async () => {
        if (previewUrl) return previewUrl;
        const settings = { stability: voiceStability / 100, similarity_boost: voiceLikeness / 100, style: voiceStyleExaggeration / 100, speed: voiceSpeakingSpeed };
        const result = engine === 'elevenlabs'
          ? await api.voice.previewVoice(id, sampleTextForPreview, settings, undefined, elevenLabsSpeechModel, elevenLabsLanguageOverride || undefined)
          : await api.voice.generateSpeech({ voiceId: id, engine, text: sampleTextForPreview, voiceSettings: settings, isPreview: true, voiceReference: readySamples.current.samples[0]?.base64 || audioSampleList[0]?.base64, voiceReferenceText: readySamples.current.samples.length ? readySamples.current.transcript : voiceReferenceText, voicePrompt });
        return result.audioUrl;
      }, url => {
        const audio = new Audio(url);
        activeAudioRef.current = audio;
        setIsPlayingSample(true); setIsTestingVoice(false);
        setVoicePreviewState({key, status:'playing'});
        audio.onended = () => { if (voicePreviewKey.current === key) stopVoicePreviews(); };
        const playbackFailed = () => { if (voicePreviewKey.current === key) { stopVoicePreviews(); setVoicePreviewState({key,status:'error',message:'Could not play this sample. Press Retry to listen again.'}); } };
        audio.onerror = playbackFailed;
        void audio.play().catch(playbackFailed);
        return audio;
      });
    } catch (error) {
      if (voicePreviewKey.current === key) { stopVoicePreviews(); const message = error instanceof Error ? error.message : 'Voice preview unavailable.'; setVoicePreviewState({key,status:'error',message}); toast.error(message); }
    }
  };
  useEffect(() => { stopVoicePreviews(); }, [voiceTab, studioStep, voicePreviewText, voicePrompt, auditionLanguage, previewDialect, voiceLikeness, voiceStability, voiceStyleExaggeration, voiceSpeakingSpeed, elevenLabsSpeechModel, elevenLabsLanguageOverride]);
  useEffect(() => () => { voiceDraftGuard.current.change(); voicePreviewPlayer.current.stop(); }, [editingPersona?.id]);
  const audioInputRef = useRef<HTMLInputElement>(null);

  // ElevenLabs Account Voices State
  const [accountVoices, setAccountVoices] = useState<Array<{
    voice_id: string;
    name: string;
    readiness?: 'available' | 'processing' | 'verification_required';
    category?: string;
    preview_url?: string;
    labels?: Record<string, string>;
    description?: string;
  }>>([]);
  const [isLoadingAccountVoices, setIsLoadingAccountVoices] = useState(false);
  const [playingAccountAudioId, setPlayingAccountAudioId] = useState<string | null>(null);
  const accountAudioRef = useRef<HTMLAudioElement | null>(null);

  // HeyGen private account voices (Starfish-compatible for audio previews and persona speech)
  const [heyGenVoices, setHeyGenVoices] = useState<Array<{
    voice_id: string;
    name: string;
    language: string;
    gender: string;
    support_pause: boolean;
    support_locale: boolean;
    preview_audio_url: string;
  }>>([]);
  const [isLoadingHeyGenVoices, setIsLoadingHeyGenVoices] = useState(false);
  const [playingHeyGenAudioId, setPlayingHeyGenAudioId] = useState<string | null>(null);
  const [heyGenLoadError, setHeyGenLoadError] = useState('');
  const [showHeyGenSignIn, setShowHeyGenSignIn] = useState(false);
  const [heyGenSignInEmail, setHeyGenSignInEmail] = useState('');
  const [heyGenSignInPassword, setHeyGenSignInPassword] = useState('');
  const [isHeyGenSigningIn, setIsHeyGenSigningIn] = useState(false);
  const [isHeyGenGoogleSigningIn, setIsHeyGenGoogleSigningIn] = useState(false);
  const heyGenAudioRef = useRef<HTMLAudioElement | null>(null);

  const fetchAccountVoices = async () => {
    setIsLoadingAccountVoices(true);
    try { const data = await api.voice.getVoices(); setAccountVoices(data.voices || []); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Could not load voices. Refresh to try again.'); }
    finally { setIsLoadingAccountVoices(false); }
  };

  useEffect(() => {
    if ((voiceTab === 'account' || voiceTab === 'preset') && accountVoices.length === 0) {
      fetchAccountVoices();
    }
  }, [voiceTab]);

  const handlePlayAccountVoicePreview = async (id: string, _name?: string, _url?: string) => { await playDraftPreview(id, 'elevenlabs', _url);
  };

  const fetchHeyGenVoices = async () => {
    setIsLoadingHeyGenVoices(true);
    setHeyGenLoadError('');
    try {
      const data = await api.voice.getHeyGenVoices();
      setHeyGenVoices(Array.isArray(data.voices) ? data.voices : []);
    } catch (err: any) {
      console.warn('[HeyGen Account Voices Error]:', err?.message || err);
      setHeyGenVoices([]);
      const message = err?.message || 'Could not load your HeyGen voices';
      setHeyGenLoadError(message);
      if (!message.toLowerCase().includes('sign-in')) {
        toast.error(message);
      }
    } finally {
      setIsLoadingHeyGenVoices(false);
    }
  };

  useEffect(() => {
    if (sessionStorage.getItem(HEYGEN_OAUTH_RETURN_KEY) !== 'true') return;

    sessionStorage.removeItem(HEYGEN_OAUTH_RETURN_KEY);
    let cancelled = false;

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;

      setStudioStep(3);
      setVoiceTab('heygen');
      setIsHeyGenGoogleSigningIn(false);

      if (data.session) {
        setShowHeyGenSignIn(false);
        toast.success('Google account connected');
      } else {
        setShowHeyGenSignIn(true);
        toast.error('Google sign-in did not finish. Please try again.');
      }
    }).catch(() => {
      if (!cancelled) {
        setStudioStep(3);
        setVoiceTab('heygen');
        setShowHeyGenSignIn(true);
        toast.error('Could not restore the Google session. Please try again.');
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleHeyGenCreatorSignIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!heyGenSignInEmail.trim() || !heyGenSignInPassword) {
      toast.error('Enter your creator email and password');
      return;
    }

    setIsHeyGenSigningIn(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: heyGenSignInEmail.trim(),
        password: heyGenSignInPassword,
      });
      if (error) throw error;
      if (!data?.session) throw new Error('Sign-in did not create a session');

      setHeyGenSignInPassword('');
      setShowHeyGenSignIn(false);
      toast.success('Creator account connected');
      await fetchHeyGenVoices();
    } catch (err: any) {
      toast.error(err?.message || 'Could not sign in to your creator account');
    } finally {
      setIsHeyGenSigningIn(false);
    }
  };

  const handleHeyGenGoogleSignIn = async () => {
    setIsHeyGenGoogleSigningIn(true);
    sessionStorage.setItem(HEYGEN_OAUTH_RETURN_KEY, 'true');
    try {
      const redirectUrl = new URL(window.location.href);
      redirectUrl.hash = '';
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl.toString(),
        },
      });
      if (error) throw error;
    } catch (err: any) {
      sessionStorage.removeItem(HEYGEN_OAUTH_RETURN_KEY);
      setIsHeyGenGoogleSigningIn(false);
      toast.error(err?.message || 'Could not continue with Google');
    }
  };

  useEffect(() => {
    if (voiceTab === 'heygen' && heyGenVoices.length === 0) {
      fetchHeyGenVoices();
    }
  }, [voiceTab]);

  const handlePlayHeyGenVoicePreview = async (id: string, _name: string, _url?: string) => { await playDraftPreview(id, 'heygen', _url);
  };

  const [playingPresetVoiceId, setPlayingPresetVoiceId] = useState<string | null>(null);
  const [isLoadingPresetAudioId, setIsLoadingPresetAudioId] = useState<string | null>(null);
  const presetAudioRef = useRef<HTMLAudioElement | null>(null);

  const handlePlayPresetSample = async (id: string, _name: string, _url?: string, e?: React.MouseEvent) => { e?.stopPropagation(); await playDraftPreview(id, 'preset');
  };

  // Modal & Influencer State
  const [isInfluencerModalOpen, setIsInfluencerModalOpen] = useState(false);
  const [influencerTab, setInfluencerTab] = useState<'tiktok' | 'instagram'>('tiktok');
  const [tiktokInfluencers, setTiktokInfluencers] = useState<any[]>([]);
  const [instagramInfluencers, setInstagramInfluencers] = useState<any[]>([]);
  const [isInfluencerLoading, setIsInfluencerLoading] = useState(false);

  // Save State
  const [isSaving, setIsSaving] = useState(false);

  // Voice Testing State
  const [isTestingVoice, setIsTestingVoice] = useState(false);
  const [isPlayingSample, setIsPlayingSample] = useState(false);
  const [audioSampleBase64, setAudioSampleBase64] = useState<string>('');
  const [audioSampleList, setAudioSampleList] = useState<Array<VoiceSample>>([]);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const samplePlayers = useRef(new Map<number, HTMLAudioElement>());

  useEffect(() => {
    const fetchAccountVoices = async () => {
      setIsLoadingAccountVoices(true);
      try {
        const res = await api.voice.getElevenLabsVoices();
        if (res && Array.isArray(res.voices)) {
          setAccountVoices(res.voices as any);
        }
      } catch (err) {
        console.warn('[Account Voices Fetch Note]:', err);
      } finally {
        setIsLoadingAccountVoices(false);
      }
    };
    fetchAccountVoices();
  }, []);

  // Dedicated Persona Generations Vault (Kept separate from training reference photos)
  const [generationsVault, setGenerationsVault] = useState<GeneratedImage[]>([]);

  const handleDeleteGeneration = async (genIdOrUrl: string) => {
    setGenerationsVault(prev => prev.filter(g => (g.id || g.url) !== genIdOrUrl));
    if (editingPersona) {
      const updatedPersona: Persona = {
        ...editingPersona,
        visualLibrary: (editingPersona.visualLibrary || []).filter(g => (g.id || g.url) !== genIdOrUrl)
      };
      setPersonas(personas.map(p => p.id === editingPersona.id ? updatedPersona : p));
      try {
        await api.images.delete(editingPersona.id, genIdOrUrl);
      } catch {}
    }
    toast.success('🗑️ Removed generation from vault');
  };

  const handlePromoteToRef = (genUrl: string) => {
    if (!referenceImages.includes(genUrl)) {
      setReferenceImages(prev => [...prev, genUrl]);
      toast.success('✨ Added generation to Reference Vault!');
    } else {
      toast('Image is already in Reference Vault', { icon: 'ℹ️' });
    }
  };

  const handleDownloadGeneration = (url: string, prompt?: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(name || 'persona').toLowerCase().replace(/\s+/g, '_')}_generation_${Date.now()}.png`;
    a.target = '_blank';
    a.click();
    toast.success('📥 Downloading generated image...');
  };

  // Pre-fill fields when editingPersona is passed
  useEffect(() => {
    if (editingPersona) {
      // A confirmed avatar-only write must not reset other fields or switch tabs.
      if (avatarRevision.current?.id === editingPersona.id &&
          avatarRevision.current.revision === editingPersona.voiceRevision) {
        avatarRevision.current = null;
        return;
      }
      setAvatarChoice(editingPersona.avatar || editingPersona.referenceImage || '');
      setPersonalitySettings(normalizePersonality(editingPersona));
      setName(editingPersona.name || '');
      setNiche(editingPersona.niche || '');
      setPlatform(editingPersona.platform || 'Instagram');
      setTone(editingPersona.tone || '');
      setVisualStyle(editingPersona.visualStyle || '');
      setBio(editingPersona.bio || '');
      setPersonalityTraits(
        Array.isArray(editingPersona.personalityTraits)
          ? editingPersona.personalityTraits.join(', ')
          : editingPersona.personalityTraits || ''
      );
      setCreatorVoiceRule(editingPersona.brandVoiceRules || '');
      setCompanionType(editingPersona.companionType || 'intimate');
      setAudienceType(editingPersona.audienceType || '');
      setContentGoals(editingPersona.contentGoals || '');
      setContentBoundaries(editingPersona.contentBoundaries || '');

      // 1. Reference Photos Vault: Strictly training and reference photos uploaded for this persona
      const refPhotos: string[] = [];
      if (editingPersona.referenceImage) refPhotos.push(editingPersona.referenceImage);
      else if (editingPersona.avatar && !editingPersona.identityReferences) refPhotos.push(editingPersona.avatar);
      if (Array.isArray(editingPersona.additionalReferenceImages)) {
        editingPersona.additionalReferenceImages.forEach(img => {
          if (img && !refPhotos.includes(img)) refPhotos.push(img);
        });
      }
      setReferenceImages(refPhotos);
      const savedIdentityDetails = Object.fromEntries(refPhotos.map((image,index)=>{
        const saved=editingPersona.identityReferences?.find(ref=>ref.image===image);
        return [image,{...(saved?.capture&&{capture:saved.capture}),view:saved?.view || (index===0?'front':'other'),approved:saved?.approved ?? (editingPersona.identityReferences===undefined && index===0)}];
      }));
      initialIdentityDraft.current = JSON.stringify([refPhotos, savedIdentityDetails]);
      setIdentityDetails(savedIdentityDetails);
      setIdentityReviews({});

      // 2. Persona Generations Vault: Dedicated folder ONLY for AI-generated images created in the app
      if (Array.isArray(editingPersona.visualLibrary)) {
        const trueGenerations = editingPersona.visualLibrary.filter((v: any) => {
          if (!v) return false;
          if (v.model === 'Uploaded Reference' || v.prompt === 'Reference Photo') return false;
          if (typeof v.id === 'string' && v.id.startsWith('ref-photo')) return false;
          const vUrl = typeof v === 'string' ? v : v.url;
          if (vUrl && refPhotos.includes(vUrl)) return false;
          return true;
        });
        setGenerationsVault(trueGenerations);
      } else {
        setGenerationsVault([]);
      }

      voiceSelectionChanged.current = false;
      setSelectedSavedVoiceName(editingPersona.voiceName || '');
      setSelectedVoiceId(editingPersona.voiceId || '');
      setCloneModel(voiceCloningModel(editingPersona.voiceEngine)?.id || 'elevenlabs');
      setClonePreset(editingPersona.voiceId || '');
      setVoiceReferenceText(editingPersona.voiceReferenceText || '');
      readySamples.current={samples:editingPersona.audioSamples?.length?editingPersona.audioSamples:editingPersona.voiceSampleUrl?[{name:'Saved recording',base64:editingPersona.voiceSampleUrl}]:[],transcript:editingPersona.voiceReferenceText || ''};
      setSelectedVoiceModel(editingPersona.voiceEngine || '');
      if (editingPersona.voiceEngine) {
        const hasSavedVoiceSamples = Boolean(
          editingPersona.voiceSampleUrl ||
          (Array.isArray(editingPersona.audioSamples) && editingPersona.audioSamples.length > 0)
        );
        if (editingPersona.voiceEngine === 'heygen') {
          setVoiceTab('heygen');
        } else if (editingPersona.voiceEngine === 'elevenlabs' && editingPersona.voiceId && !hasSavedVoiceSamples) {
          setVoiceTab('account');
        } else if (editingPersona.voiceEngine !== 'preset') {
          setVoiceTab('clone');
        }
      }
      if (editingPersona.personaNotes || (editingPersona as any).voicePrompt) {
        setVoicePrompt(editingPersona.voicePrompt || '');
      }
      setVoiceLikeness((editingPersona as any).voiceLikeness ?? 85);
      setVoiceStability((editingPersona as any).voiceStability ?? 75);
      setVoiceStyleExaggeration((editingPersona as any).voiceStyleExaggeration ?? 20);
      setVoiceSpeakingSpeed((editingPersona as any).voiceSpeakingSpeed ?? 1.0);

      if ((editingPersona as any).audioSamples && Array.isArray((editingPersona as any).audioSamples) && (editingPersona as any).audioSamples.length > 0) {
        setAudioSampleList((editingPersona as any).audioSamples);
      } else if ((editingPersona as any).voiceSampleUrl) {
        setAudioSampleList([{ name: 'voice_sample.wav', base64: (editingPersona as any).voiceSampleUrl }]);
      } else {
        setAudioSampleList([]);
      }
      const requested=voiceCloningModel(callClone);
      if(requested && (requested.kind==='reference'||requested.kind==='enrollment')){
        setStudioStep(3);
        setVoiceTab('clone');
        setCloneModel(requested.id);
      }else setStudioStep(0);
    } else {
      setAvatarChoice('');
      setName('');
      setNiche('');
      setPlatform('Instagram');
      setTone('');
      setVisualStyle('');
      setBio('');
      setPersonalityTraits('');
      setCompanionType('intimate');
      setCreatorVoiceRule('');
      setAudienceType('');
      setContentGoals('');
      setContentBoundaries('');
      setVoicePrompt('');
      setVoiceReferenceText('');
      setVoiceLikeness(85);
      setVoiceStability(75);
      setVoiceStyleExaggeration(20);
      setVoiceSpeakingSpeed(1.0);
      setReferenceImages([]);
      setIdentityDetails({});
      setIdentityReviews({});
      setGenerationsVault([]);
      setSelectedSavedVoiceName('');
      setSelectedVoiceId('');
      setSelectedVoiceModel('');
      setCloneModel('elevenlabs');
      setClonePreset('');
      readySamples.current={samples:[],transcript:''};
      setAudioSampleBase64('');
      setAudioSampleList([]);

      try {
        const savedDraft = accountLocalStorage.getItem('persona_form_draft');
        if (savedDraft) {
          const draft = JSON.parse(savedDraft);
          setName(draft.name || '');
          setNiche(draft.niche || '');
          setPlatform(draft.platform || 'Instagram');
          setTone(draft.tone || '');
          setVisualStyle(draft.visualStyle || '');
          setBio(draft.bio || '');
          setPersonalityTraits(draft.personalityTraits || '');
          setPersonalitySettings(draft.personalitySettings || {voiceEnabled:false});
          setCompanionType(draft.companionType || 'intimate');
          setCreatorVoiceRule(draft.creatorVoiceRule || '');
          setContentBoundaries(draft.contentBoundaries || '');
          setStudioStep(Math.min(Math.max(Number(draft.studioStep) || 0, 0), STUDIO_STEPS.length - 1));
        } else {
          setStudioStep(0);
        }
      } catch {
        accountLocalStorage.removeItem('persona_form_draft');
        setStudioStep(0);
      }
    }

    hasRestoredDraftRef.current = true;
  }, [editingPersona,callClone]);

  useEffect(() => {
    hasRestoredImageDraftRef.current = false;

    if (editingPersona) {
      hasRestoredImageDraftRef.current = true;
      return;
    }

    let cancelled = false;

    getPersonaDraftReferenceImages()
      .then(images => {
        if (!cancelled) setReferenceImages(images);
      })
      .catch(error => {
        console.warn('[Persona Image Draft Restore Note]:', error);
      })
      .finally(() => {
        if (!cancelled) hasRestoredImageDraftRef.current = true;
      });

    return () => {
      cancelled = true;
    };
  }, [editingPersona]);

  useEffect(() => {
    if (editingPersona || !hasRestoredImageDraftRef.current) return;

    const timeoutId = window.setTimeout(() => {
      savePersonaDraftReferenceImages(referenceImages).catch(error => {
        console.warn('[Persona Image Draft Save Note]:', error);
      });
    }, 300);

    return () => window.clearTimeout(timeoutId);
  }, [editingPersona, referenceImages]);

  useEffect(() => {
    if (editingPersona || !hasRestoredDraftRef.current) return;

    const timeoutId = window.setTimeout(() => {
      accountLocalStorage.setItem('persona_form_draft', JSON.stringify({
        name,
        niche,
        platform,
        tone,
        visualStyle,
        bio,
        personalityTraits,
        personalitySettings,
        companionType,
        creatorVoiceRule,
        contentBoundaries,
        studioStep,
      }));
    }, 500);

    return () => window.clearTimeout(timeoutId);
  }, [
    editingPersona,
    name,
    niche,
    platform,
    tone,
    visualStyle,
    bio,
    personalityTraits,
    personalitySettings,
    companionType,
    creatorVoiceRule,
    contentBoundaries,
    studioStep,
  ]);

  const [isGeneratingAiAvatar, setIsGeneratingAiAvatar] = useState(false);

  const handleGenerateAiAvatar = async () => {
    if (!aiImagePrompt.trim()) {
      toast.error('Please enter a description for your persona appearance');
      return;
    }

    const generateWithCascade = async (prompt:string) => {
      const result=await studioImageJob(undefined,{prompt,modelId:automatic('image',readMode(),false)});
      const image=Array.isArray(result)?result[0]:result;
      if(!image?.imageUrl)throw Error('No portrait was returned.');
      return image.imageUrl;
    };

    setIsGeneratingAiAvatar(true);
    try {
      const generatedUrl = await generateWithCascade(`A high quality realistic 8k portrait of an AI creator persona: ${aiImagePrompt}`);
      setReferenceImages(prev => [generatedUrl, ...prev]);
      setImageTab('upload');
      toast.success('✨ Generated & added AI persona reference photo!');
    } catch (err: any) {
      console.error(err);
      toast.error('Error generating AI avatar photo');
    } finally {
      setIsGeneratingAiAvatar(false);
    }
  };

  const handleGenerateWizardPersona = async () => {
    const generateWithCascade = async (prompt:string) => {
      const result=await studioImageJob(undefined,{prompt,modelId:automatic('image',readMode(),false)});
      const image=Array.isArray(result)?result[0]:result;
      if(!image?.imageUrl)throw Error('No portrait was returned.');
      return image.imageUrl;
    };

    setIsGeneratingAiAvatar(true);
    try {
      const prompt = constructWizardPrompt();
      const generatedUrl = await generateWithCascade(prompt);
      setReferenceImages(prev => [generatedUrl, ...prev]);

      // Auto populate persona form dynamically from selected traits
      const selectedWardrobe = wizardSelections.wardrobeStyle || 'Casual Lifestyle';
      const selectedEthnicity = wizardSelections.ethnicity || 'Global';
      const selectedHair = wizardSelections.hairStyle || 'Natural';

      if (!name) setName('Aria Vance');
      if (!niche) setNiche(selectedWardrobe);
      if (!tone) setTone('Authentic, Confident, Engaging');
      if (!visualStyle) setVisualStyle(`${selectedWardrobe}, warm soft lighting`);
      if (!bio) setBio(`AI creator persona with ${selectedEthnicity} features and ${selectedHair} hair.`);

      setImageTab('upload');
      toast.success('✨ Wizard completed! Generated & attached reference photo!');
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to generate wizard persona');
    } finally {
      setIsGeneratingAiAvatar(false);
    }
  };

  const [isGeneratingConcept, setIsGeneratingConcept] = useState(false);

  const applyPreset = (preset: typeof QUICK_PRESETS[0]) => {
    setName(name || preset.title.replace('Fashion & Beauty', 'Aria Vance').replace('Tech & AI', 'Kai Chen').replace('Fitness & Health', 'Max Rivera').replace('Travel & Vlogs', 'Elena Voss').replace('Adult & Seductive', 'Sophia Noir'));
    setNiche(preset.niche);
    setTone(preset.tone);
    setVisualStyle(preset.visualStyle);
    setBio(preset.bio);
    setPersonalityTraits(preset.traits);
    if (preset.image) {
      setReferenceImages(prev => prev.length === 0 ? [preset.image] : prev);
    }
    toast.success(`✨ Applied ${preset.title} idea & photo!`);
  };

  const handleGeneratePersonaConcept = () => {
    setIsGeneratingConcept(true);
    const getRandomItem = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];
    const defaultNiches = ['Fashion & Beauty', 'Tech & AI', 'Fitness & Athletics', 'Travel & Lifestyle', 'Adult content'];

    const activeNiche = niche.trim() || getRandomItem(defaultNiches);

    const names = ['Aria Vance', 'Sophia Reed', 'Elena Vance', 'Kai Rivera', 'Maya Lin', 'Sophia Noir'];
    const tones = ['Authentic, Sophisticated, Confident', 'Seductive, Playful, Devoted', 'Analytical, Visionary, Bold'];
    const visualStyles = ['Warm golden hour tones, minimalist luxury aesthetic', 'Sleek dark studio aesthetic', 'High-contrast fashion editorial'];
    const bios = [
      'Digital creator & style icon sharing visual aesthetics and authentic stories.',
      'Fitness creator sharing daily workout routines and biohacking tips.',
      'Exclusive digital creator sharing personal connections and creative content.'
    ];

    setName(getRandomItem(names));
    if (!niche.trim()) setNiche(activeNiche);
    setTone(getRandomItem(tones));
    setVisualStyle(getRandomItem(visualStyles));
    setBio(getRandomItem(bios));
    setPersonalityTraits('Authentic, Confident, Visionary');
    setAudienceType('Gen Z & Millennials (Ages 18-35)');
    setContentGoals('Build an engaged community and share daily visual content.');
    setContentBoundaries('Maintain high visual quality and authentic brand values.');

    setTimeout(() => {
      setIsGeneratingConcept(false);
      toast.success(`✨ Generated details for "${activeNiche}"!`, { icon: '⚡' });
    }, 150);
  };

  const addVoiceSamples = async (files: File[], recording = false) => {
    if (!files.length || cloneBusyRef.current || isSaving || isCloning) return false;
    const draft = voiceDraftGuard.current.begin();
    setIsCloning(true); stopVoicePreviews();
    try {
      const maxFiles = voiceSamplePolicy(cloneChoice).files;
      if (!maxFiles) throw new Error('Select a voice cloning model to use a recording.');
      const append = recording && maxFiles > 1;
      if (files.length + (append ? audioSampleList.length : 0) > maxFiles) throw new Error(`Choose up to ${maxFiles} recording(s).`);
      const samples: VoiceSample[] = await Promise.all(files.map(async file => {
        const [sample, thumbnail] = await Promise.all([readCloneSampleFile(file), !recording && isCloneVideoFile(file) ? videoThumbnail(file) : Promise.resolve(undefined)]);
        return { ...sample, ...(thumbnail ? { thumbnail } : {}) };
      }));
      if (!voiceDraftGuard.current.isCurrent(draft)) return false;
      if (append) samples.push(...audioSampleList);
      setAudioSampleList(samples); setAudioSampleBase64(samples[0].base64); setAudioSampleName(samples.map(s => s.name).join(', '));
      setDraftSamplesChanged(true); setCloneResult(null); setCloneError(''); setSpeakerAuthorized(false);
      setVoiceReferenceText('');
      toast.success('Samples added. Confirm speaker authorization, then create the clone.');
      return true;
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not read audio.'); return false; }
    finally { setIsCloning(false); if (audioInputRef.current) audioInputRef.current.value = ''; }
  };

  const originalVoiceSamples = useRef(new Map<string, { name: string; base64: string }>());
  const voiceSampleCaps = useRef(new Map<string, number>());
  const cloneReadinessInput = { model:cloneChoice, sampleCount:audioSampleList.length, authorized:speakerAuthorized, transcript:voiceReferenceText, saving:isSaving, rendering:isCloning, result:cloneResult };
  const elevenSpeed = cloneChoice.id === 'elevenlabs';
  const v3Pace = elevenSpeed && elevenLabsSpeechModel === 'eleven_v3';
  const displaySpeed = elevenSpeed ? Math.max(0.7, Math.min(1.2, voiceSpeakingSpeed)) : voiceSpeakingSpeed;
  const retryClone = cloneResult?.status === 'failed';
  const renderRequirements = cloneRequirements({...cloneReadinessInput, retryRejected: retryClone});
  const voiceRequirements = voiceActionRequirements({ saving:isSaving, rendering:isCloning, hasVoice:Boolean(selectedVoiceId || readySamples.current.samples.length), draftChanged:draftSamplesChanged, name });
  const focusVoiceRequirement = (requirement: VoiceRequirement) => {
    if (requirement.target === 'identity') { setStudioStep(0); requestAnimationFrame(() => document.getElementById('persona-name')?.focus()); }
    else if (requirement.target === 'recording') document.getElementById('voice-files-heading')?.scrollIntoView({ block: 'center' });
    else if (requirement.target) document.getElementById(`voice-${requirement.target}`)?.focus();
  };
  const previewSelectedVoice = () => {
    if (voiceRequirements.preview.length) { toast.error(voiceRequirements.preview[0].message); return; }
    void playDraftPreview(selectedVoiceId, selectedVoiceModel);
  };
  const saveDefaultVoice = () => {
    if (voiceRequirements.save.length) { toast.error(voiceRequirements.save[0].message); return; }
    void handleSave();
  };
  const runClone = async (checkOnly = false, retryRejected = false) => {
    stopDictation();
    if (cloneBusyRef.current) return;
    const unmet = checkOnly ? (isSaving ? [{message:'Wait for the persona to finish saving.'}] : []) : cloneRequirements({...cloneReadinessInput, retryRejected});
    if (unmet.length) { toast.error(unmet[0].message); return; }
    if (checkOnly && !cloneResult) return;
    const controller = new AbortController();
    renderWaitController.current = controller;
    cloneBusyRef.current = true; setIsCloning(true); setCloneError('');
    const draft = voiceDraftGuard.current.begin();
    try {
      const policy = voiceSamplePolicy(cloneChoice);
      let preparedSamples = audioSampleList;
      if (!checkOnly && policy.files) {
        const selected = audioSampleList.slice(0, policy.files);
        const cap = policy.seconds / (cloneChoice.id === 'elevenlabs' ? selected.length : 1);
        const prepared = await Promise.all(selected.map(sample => cropVoiceReference(voiceSampleCaps.current.get(sample.base64) === cap ? sample : originalVoiceSamples.current.get(sample.base64) || sample, cap).then(prepared => ({ ...prepared, thumbnail: sample.thumbnail }))));
        if (!voiceDraftGuard.current.isCurrent(draft)) return;
        if (cloneChoice.id === 'wiro-voice:resemble-ai/chatterbox-turbo' && prepared[0]?.duration <= 5) throw new Error('Use more than 5 seconds of speech for Chatterbox Turbo.');
        if (isMiniMaxClone(cloneChoice.id) && prepared[0]?.duration < 10) throw new Error('MiniMax needs at least 10 seconds of reference audio.');
        prepared.forEach((sample, index) => originalVoiceSamples.current.set(sample.base64, originalVoiceSamples.current.get(selected[index].base64) || selected[index]));
        prepared.forEach(sample => voiceSampleCaps.current.set(sample.base64, cap));
        preparedSamples = prepared;
        setAudioSampleList(prepared);
        if (prepared.some(sample => sample.cropped)) {
          toast.success(`Reference trimmed to ${policy.seconds} seconds${policy.files > 1 ? ' total' : ''}.`);
          if (voiceReferenceText.trim()) {
            setAudioSampleList(prepared);
            setVoiceReferenceText('');
            throw new Error('Reference trimmed. Listen to the updated thumbnail and enter its matching transcript before rendering again.');
          }
        }
      }
      let result:CloneResult;
      if(checkOnly && cloneResult && cloneResult.engine==='grok-tts')result=await api.voice.grokCloneStatus(cloneResult.id);
      else if(checkOnly && cloneResult)result=cloneResult.engine && cloneResult.engine!=='elevenlabs'?await api.voice.modelCloneStatus(cloneResult.id):await api.voice.cloneStatus(cloneResult.id);
      else if(cloneChoice.id==='elevenlabs')result=await api.voice.cloneVoice(name || 'New Persona','Persona voice',preparedSamples.map(s=>s.base64),speakerAuthorized,retryRejected);
      else if(cloneChoice.id==='grok-tts')result=await api.voice.createGrokClone((name || 'Persona voice').slice(0,80),preparedSamples[0].base64,speakerAuthorized,retryRejected);
      else if(cloneChoice.kind==='enrollment'||cloneChoice.kind==='singing')result=await api.voice.cloneWithModel({engine:cloneChoice.id,name:selectedSavedVoiceName||name||'My voice',reference:preparedSamples[0]?.base64,text:sampleTextForPreview,speakerAuthorized,retryRejected});
      else {
        const generated=await api.voice.generateSpeech({engine:cloneChoice.id,text:sampleTextForPreview,voiceId:cloneChoice.kind==='preset'?(clonePreset||cloneChoice.voices?.[0]):undefined,voiceReference:cloneChoice.kind==='reference'?preparedSamples[0]?.base64:undefined,voiceReferenceText,voicePrompt,isPreview:true,voiceSettings:{stability:voiceStability/100,similarity_boost:voiceLikeness/100,style:voiceStyleExaggeration/100,speed:voiceSpeakingSpeed}}, {signal:controller.signal});
        if(!generated.audioUrl)throw new Error('The selected model did not return an audio preview.');
        result={id:`preview:${crypto.randomUUID()}`,status:'ready',engine:cloneChoice.id,name:selectedSavedVoiceName||name||cloneChoice.name,voiceId:cloneChoice.kind==='preset'?(clonePreset||cloneChoice.voices?.[0]):'',audioUrl:generated.audioUrl,message:'Voice preview generated. Save the persona to use this voice.'};
      }
      if (!voiceDraftGuard.current.isCurrent(draft)) return;
      setCloneResult(result);
      if (result.status === 'ready' && result.assetKind !== 'singing') {
        setSelectedSavedVoiceName(result.name);
        voiceSelectionChanged.current = true; setSelectedVoiceId(result.voiceId || ''); setSelectedVoiceModel(result.engine || 'elevenlabs'); setDraftSamplesChanged(false);
        const discardSamples = cloneChoice.kind==='preset' || cloneChoice.id==='grok-tts';
        readySamples.current={samples:discardSamples?[]:[...preparedSamples],transcript:voiceReferenceText};
        if(discardSamples)setAudioSampleList([]);
        else setAudioSampleList(preparedSamples);
        stopVoicePreviews(); toast.success('Clone ready. Audition it, then save your persona to apply it.');
      }
    } catch (error) {
      if (voiceDraftGuard.current.isCurrent(draft)) setCloneError(error instanceof Error ? error.message : 'Clone request failed. Check status before retrying.');
    } finally {
      if (renderWaitController.current === controller) {
        renderWaitController.current = null;
        cloneBusyRef.current = false; setIsCloning(false);
      }
    }
  };

  const stopRenderWait = () => {
    renderWaitController.current?.abort();
    renderWaitController.current = null;
    voiceDraftGuard.current.change();
    cloneBusyRef.current = false;
    setIsCloning(false);
    setCloneError('Stopped waiting. You can choose another model. The provider may still finish the previous job.');
  };

  const handleResetVoiceSamples = () => {
    setAudioSampleList([]); setDraftSamplesChanged(true); setSpeakerAuthorized(false);
    setAudioSampleBase64('');
    setAudioSampleName('');
    voiceDraftGuard.current.change(); setCloneResult(null);
    if (audioInputRef.current) audioInputRef.current.value = '';
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    setIsPlayingSample(false);
    toast.success('🗑️ Reset & removed all uploaded voice samples!');
  };

  const setPrimaryAudioSample = (idxToMakePrimary: number) => {
    if (idxToMakePrimary === 0 || idxToMakePrimary >= audioSampleList.length) return;
    const selected = audioSampleList[idxToMakePrimary];
    const rest = audioSampleList.filter((_, i) => i !== idxToMakePrimary);
    const updated = [selected, ...rest];
    setAudioSampleList(updated);
    setDraftSamplesChanged(true);
    setAudioSampleBase64(selected.base64);
    setAudioSampleName(updated.map(s => s.name).join(', '));
    voiceDraftGuard.current.change(); setCloneResult(null);
    toast.success(`⭐ Set "${selected.name}" as Primary Voice Reference!`);
  };

  const removeAudioSample = (idxToRemove: number) => {
    voiceDraftGuard.current.change(); setCloneResult(null);
    setDraftSamplesChanged(true);
    const updated = audioSampleList.filter((_, i) => i !== idxToRemove);
    setAudioSampleList(updated);
    setAudioSampleName(updated.map(s => s.name).join(', '));
    if (updated.length > 0) {
      setAudioSampleBase64(updated[0].base64);
    } else {
      setAudioSampleBase64('');
    }
    toast.success('Removed voice sample');
  };

  const handleSave = async () => {
    if(videoImport.current)return;
    stopDictation();
    if (!name.trim()) {
      toast.error('Please enter a persona name');
      return;
    }

    const preserveIdentity = !!editingPersona && initialIdentityDraft.current === JSON.stringify([referenceImages, identityDetails]);
    if (!preserveIdentity && referenceImages[0] && !identityDetails[referenceImages[0]]?.approved) {toast.error('Approve your primary identity photo in Appearance before saving.');setStudioStep(1);return;}
    if (Object.values(identityReviews).some(review=>review.checking)) {toast.error('Wait for the identity photo check to finish.');return;}
    if (isCloning) { toast.error('Wait for the current voice operation before saving.'); return; }
    setIsSaving(true);
    const saveToastId = toast.loading('Saving persona securely...');
    try {
      const personaId = editingPersona?.id || `user-${Date.now()}`;
      const persistedReferenceImages = preserveIdentity ? referenceImages : await persistPersonaReferenceImages(referenceImages, personaId);
      const primaryImg = persistedReferenceImages[0] || '';
      const avatar = persistedReferenceImages[referenceImages.indexOf(mainAvatar)] ||
        (avatarChoice ? editingPersona?.avatar || avatarChoice : primaryImg);
      const additionalImgs = persistedReferenceImages.slice(1);
      const identityReferences = persistedReferenceImages.map((image,index)=>({image,...(identityDetails[referenceImages[index]]?.capture&&{capture:identityDetails[referenceImages[index]].capture}),view:identityDetails[referenceImages[index]]?.view || (index===0?'front' as const:'other' as const),approved:identityDetails[referenceImages[index]]?.approved===true}));

      const defaultVoiceRule = `Deeply loyal, devoted, and open with her creator. Loves teasing, talking dirty, and fulfilling all romantic, adult, and creative desires in text and voice. ${tone}`.trim();
      const voiceRuleToSave = creatorVoiceRule.trim() || (editingPersona?.brandVoiceRules || defaultVoiceRule);
      const defaultNotes = `Fully uncensored. Adores her creator as her master partner and indulges every request willingly.`;
      const voiceEngineToSave = editingPersona && !voiceSelectionChanged.current ? editingPersona.voiceEngine : selectedVoiceModel;
      const savedSamples = draftSamplesChanged ? readySamples.current.samples : audioSampleList;
      const savedSampleUrl = savedSamples[0]?.base64 || '';
      const draftSettings = { voicePrompt, voiceReferenceText:draftSamplesChanged?readySamples.current.transcript:voiceReferenceText, voiceLikeness, voiceStability, voiceStyleExaggeration, voiceSpeakingSpeed, ...(voiceEngineToSave === 'elevenlabs' ? {elevenLabsSpeechModel, elevenLabsLanguageOverride} : {}) };
      const defaults = { voicePrompt: '', voiceLikeness: 85, voiceStability: 75, voiceStyleExaggeration: 20, voiceSpeakingSpeed: 1 };
      const voiceSettingsToSave = Object.fromEntries(Object.entries(draftSettings).filter(([key, value]) => !editingPersona || editingPersona[key as keyof Persona] !== undefined || value !== defaults[key as keyof typeof defaults]));

      if (editingPersona) {
        const updatedPersona: Persona = {
          ...editingPersona,
          name,
          niche,
          platform,
          tone,
          visualStyle,
          bio,
          brandVoiceRules: voiceRuleToSave,
          personalityTraits: personalityTraits.split(',').map(t => t.trim()).filter(Boolean),
          personalitySettings: normalizePersonality({personalityTraits:personalityTraits.split(','),personalitySettings}),
          audienceType,
          contentGoals,
          contentBoundaries,
          ...(!preserveIdentity && { referenceImage: primaryImg, avatar, additionalReferenceImages: additionalImgs, identityReferences }),
          visualLibrary: generationsVault,
          voiceId: selectedVoiceId,
          voiceName: selectedVoiceName,
          voiceEngine: voiceEngineToSave,
          companionType: companionType || 'intimate',
          voiceSampleUrl: savedSampleUrl,
          audioSamples: savedSamples.map(s => ({ name: s.name, base64: s.base64, ...(s.thumbnail ? { thumbnail: s.thumbnail } : {}) })),
          ...voiceSettingsToSave,
          personaNotes: voicePrompt ? `${voicePrompt}. ${defaultNotes}` : (editingPersona.personaNotes || defaultNotes),
        } as Persona;

        const savedPersona = await withTimeout(api.personas.update(updatedPersona, { preserveIdentity }), 30000);
        const confirmedPersona = { ...updatedPersona, ...savedPersona } as Persona;
        window.dispatchEvent(new CustomEvent('persona-updated', { detail: confirmedPersona }));
        onSelectPersona(confirmedPersona.id);
        toast.success(`✅ Saved ${confirmedPersona.name}!`, { id: saveToastId });

      } else {
        const newPersona: Persona = {
          id: personaId,
          name,
          niche,
          platform,
          tone,
          visualStyle,
          bio,
          status: 'Active',
          brandVoiceRules: voiceRuleToSave,
          personalityTraits: personalityTraits.split(',').map(t => t.trim()).filter(Boolean),
          personalitySettings: normalizePersonality({personalityTraits:personalityTraits.split(','),personalitySettings}),
          audienceType,
          contentGoals,
          contentBoundaries,
          referenceImage: primaryImg,
          avatar,
          additionalReferenceImages: additionalImgs,
          identityReferences,
          visualLibrary: generationsVault,
          voiceId: selectedVoiceId,
          voiceName: selectedVoiceName,
          voiceEngine: voiceEngineToSave,
          companionType: companionType || 'intimate',
          voiceSampleUrl: savedSampleUrl,
          audioSamples: savedSamples.map(s => ({ name: s.name, base64: s.base64, ...(s.thumbnail ? { thumbnail: s.thumbnail } : {}) })),
          ...voiceSettingsToSave,
          personaNotes: voicePrompt ? `${voicePrompt}. ${defaultNotes}` : defaultNotes,
          createdAt: new Date().toISOString()
        } as Persona;

        const savedPersona = await withTimeout(api.personas.create(newPersona), 30000);
        const confirmedPersona = { ...newPersona, ...savedPersona } as Persona;
        setPersonas([...personas, confirmedPersona]);
        onSelectPersona(confirmedPersona.id);
        toast.success(`✨ Created ${confirmedPersona.name}!`, { id: saveToastId });
      }

      accountLocalStorage.removeItem('persona_form_draft');
      await clearPersonaDraftReferenceImages().catch(error => {
        console.warn('[Persona Image Draft Clear Note]:', error);
      });
      if (editingPersona && callClone) nav.pop();
      else nav.replace({ view: 'personas' });
    } catch (error) {
      console.error('[Save Persona Error]:', error);
      const message = error instanceof Error ? error.message : 'Failed to save persona';
      toast.error(message, { id: saveToastId });
    } finally {
      setIsSaving(false);
    }
  };

  const currentWizardStep = WIZARD_STEPS[wizardStepIdx];
  const selectedVoiceName = selectedSavedVoiceName || accountVoices.find(voice => voice.voice_id === selectedVoiceId)?.name
    || heyGenVoices.find(voice => voice.voice_id === selectedVoiceId)?.name
    || PRESET_VOICES.find(voice => voice.id === selectedVoiceId)?.name
    || (cloneResult?.status === 'ready' && cloneResult.voiceId === selectedVoiceId ? cloneResult.name : '')
    || (editingPersona?.voiceId === selectedVoiceId ? 'Saved persona voice' : selectedVoiceId ? 'Selected voice' : 'No voice selected');
  const completedStudioSteps = [
    Boolean(name.trim()),
    referenceImages.length > 0,
    Boolean(companionType && (personalityTraits.trim() || tone.trim() || bio.trim())),
    Boolean(selectedVoiceId || audioSampleList.length > 0),
    false,
  ];

  const goToStudioStep = (nextStep: number) => {
    if (!editingPersona && nextStep > studioStep && studioStep === 0 && !name.trim()) {
      toast.error('Add a persona name before continuing');
      return;
    }

    setStudioStep(Math.min(Math.max(nextStep, 0), STUDIO_STEPS.length - 1));
    window.requestAnimationFrame(() => {
      studioTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <div ref={studioTopRef} className="relative min-w-0 text-[#F5F1E8] p-4 sm:p-6 lg:p-10 pb-[calc(96px+env(safe-area-inset-bottom))] sm:pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-10">
      {angleReference&&<ReferenceAngleDialog source={angleReference.image} view={angleReference.view} onClose={()=>setAngleReference(null)}
        onApprove={addRenderedReference}
        render={async request=>{
          const [source]=await persistPersonaReferenceImages([request.imageBase64],editingPersona?.id || 'identity-draft');
          return generateAngleImage({...request,imageBase64:source});
        }}/>}
      <div className="relative z-10 max-w-[1300px] mx-auto space-y-8">

        {/* ── HEADER BAR ── */}
        {!editingPersona && <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 sm:gap-6 luxury-card p-4 sm:p-6 md:p-8">
          <div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-serif text-[#F5F1E8] tracking-tight flex items-center gap-3">
              Create a persona

            </h1>
            <p className="text-xs md:text-sm text-[#8C909A] mt-1 font-sans">
              Choose a look, add a name, and shape your character’s voice and personality.
            </p>
          </div>

          {studioStep === 0 && (
            <div className="flex w-full sm:w-auto sm:justify-end">
              <button
                onClick={handleGeneratePersonaConcept}
                disabled={isGeneratingConcept}
                className="btn-gold-secondary w-full sm:w-auto px-3 sm:px-4 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {isGeneratingConcept ? <Loader2 size={15} className="animate-spin text-[#F2D58D]" /> : <Wand2 size={15} className="text-[#D9BA72]" />}
                <span>Auto-Fill Idea</span>
              </button>
            </div>
          )}
        </div>}

        {editingPersona ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <h1 className="sr-only">Edit {editingPersona.name}</h1>
            <div role="tablist" aria-label="Persona settings" className="flex min-w-0 flex-1 overflow-x-auto border-b border-[var(--border-default)]">
              {STUDIO_STEPS.map((step, index) => (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  id={`persona-edit-tab-${step.id}`}
                  aria-selected={studioStep === index}
                  aria-controls="persona-edit-panel"
                  tabIndex={studioStep === index ? 0 : -1}
                  onClick={() => goToStudioStep(index)}
                  onKeyDown={(event) => {
                    const next = event.key === 'ArrowRight' ? (index + 1) % STUDIO_STEPS.length
                      : event.key === 'ArrowLeft' ? (index + STUDIO_STEPS.length - 1) % STUDIO_STEPS.length
                      : event.key === 'Home' ? 0 : event.key === 'End' ? STUDIO_STEPS.length - 1 : null;
                    if (next === null) return;
                    event.preventDefault();
                    goToStudioStep(next);
                    document.getElementById(`persona-edit-tab-${STUDIO_STEPS[next].id}`)?.focus();
                  }}
                  className={cn('shrink-0 border-b-2 px-4 py-3 text-sm font-semibold transition-colors', studioStep === index
                    ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                    : 'border-transparent text-[var(--text-tertiary)] hover:text-[var(--text-primary)]')}
                >{step.title}</button>
              ))}
            </div>
            <button type="button" onClick={handleSave} disabled={isSaving} className="btn-gold-primary flex shrink-0 items-center justify-center gap-2 px-5 py-2.5 text-sm disabled:opacity-50">
              {isSaving && <Loader2 size={16} className="animate-spin" />}
              {isSaving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        ) : (
        <div className="luxury-card p-3 sm:p-4">
          <label className="block text-sm text-slate-300 md:hidden">Step {studioStep + 1} of {STUDIO_STEPS.length}
            <select aria-label="Persona creation step" value={studioStep} onChange={event => goToStudioStep(Number(event.target.value))} className="luxury-input mt-2 min-h-11 w-full min-w-0 px-3 text-sm">{STUDIO_STEPS.map((step,index) => <option key={step.id} value={index}>{index + 1}. {step.title}</option>)}</select>
          </label>
          <div className="hidden md:block">
            <div className="grid grid-cols-5 gap-2" aria-label="Persona creation progress">
              {STUDIO_STEPS.map((step, index) => {
                const isActive = studioStep === index;
                const isComplete = completedStudioSteps[index] || studioStep > index;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => goToStudioStep(index)}
                    aria-current={isActive ? 'step' : undefined}
                    className={cn(
                      'group flex min-w-0 items-center gap-3 rounded-xl border px-3 py-3 text-left transition-all',
                      isActive
                        ? 'border-[#E7C477] bg-[#E7C477]/10 shadow-[0_0_24px_rgba(231,196,119,0.08)]'
                        : 'border-white/10 bg-[#0E0E10] hover:border-white/20 hover:bg-[#141416]'
                    )}
                  >
                    <span className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold',
                      isComplete
                        ? 'border-[#70C98B]/40 bg-[#70C98B]/15 text-[#70C98B]'
                        : isActive
                          ? 'border-[#E7C477] bg-[#E7C477] text-[#161108]'
                          : 'border-white/15 bg-white/5 text-slate-400'
                    )}>
                      {isComplete ? <Check size={14} strokeWidth={3} /> : index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className={cn('block text-xs font-bold', isActive ? 'text-[#F2D58D]' : 'text-white')}>
                        {step.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[10px] text-slate-500">
                        {step.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        )}

        <div id={editingPersona ? 'persona-edit-panel' : undefined} role={editingPersona ? 'tabpanel' : undefined} aria-labelledby={editingPersona ? `persona-edit-tab-${STUDIO_STEPS[studioStep].id}` : undefined} className="space-y-8">
        {studioStep === 1 && (
          <>
        {/* ── QUICK PRESETS WITH REALISTIC PORTRAIT VISUALS ── */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Zap size={13} className="text-cyan-400" />
              Quick Niche Ideas (Click to Apply Details & Reference Photo)
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {QUICK_PRESETS.map((preset, idx) => (
              <motion.div
                key={idx}
                onClick={() => applyPreset(preset)}
                whileHover={{ y: -4, scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                className="group relative aspect-[3/4] min-h-[230px] sm:min-h-[250px] lg:min-h-[270px] rounded-2xl overflow-hidden border border-white/10 hover:border-[#E7C477] cursor-pointer transition-all shadow-2xl bg-[#161618] flex flex-col justify-between p-3.5"
              >
                {/* Background Image - Bright, Crisp, High Contrast */}
                <img
                  src={preset.image}
                  alt={preset.title}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 brightness-110 contrast-105 opacity-100"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=800&auto=format&fit=crop';
                  }}
                />

                {/* Light Gradient Overlay (Bottom text container only for crystal clarity) */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent group-hover:from-black/90 transition-colors" />

                {/* Card Top Row */}
                <div className="relative z-10 flex items-center justify-between">
                  <span className="w-8 h-8 rounded-full bg-black/75 backdrop-blur-md border border-white/20 flex items-center justify-center text-sm shadow-md">
                    {preset.icon}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[#E7C477] text-[#161618] text-[9.5px] font-bold uppercase tracking-wider shadow-lg group-hover:scale-105 transition-transform">
                    Use Idea
                  </span>
                </div>

                {/* Card Bottom Info - Inset Blurred Capsule */}
                <div className="relative z-10 space-y-1 bg-black/50 backdrop-blur-md p-2.5 rounded-xl border border-white/15">
                  <h4 className="text-xs sm:text-sm font-bold text-white group-hover:text-[#F2D58D] transition-colors leading-tight drop-shadow-md">
                    {preset.title}
                  </h4>
                  <p className="text-[10px] text-slate-200/90 truncate font-medium">
                    {preset.niche}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* ── STEP 1: PERSONA PHOTOS ── */}
        <div className="luxury-card p-4 sm:p-7 space-y-6">
          <div className="flex flex-col 2xl:flex-row items-start 2xl:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <ImageIcon className="text-[#D9BA72]" size={20} />
                1. Identity Reference Set ({referenceImages.length} Reference Photos)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {editingPersona ? 'Your default avatar saves immediately.' : 'Choose a default avatar for your profile.'} The primary face guides AI generation. Approve it before checking other angles.
              </p>
            </div>

            <div className="flex w-full sm:w-auto max-w-full min-w-0 items-center gap-1 bg-[#18181B] p-1 rounded-xl border border-white/10 flex-nowrap overflow-x-auto">
              <button
                type="button"
                onClick={() => {
                  setImageTab('upload');
                  fileInputRef.current?.click();
                }}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap",
                  imageTab === 'upload' ? "bg-[#E7C477] text-[#161618] font-bold shadow-sm" : "text-slate-400 hover:text-white"
                )}
              >
                <Upload size={13} /> Upload Photos
              </button>
              <button type="button" onClick={()=>setImageTab('video')} disabled={isSaving}
                className={cn("px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap",
                  imageTab==='video'?"bg-[#E7C477] text-[#161618]":"text-slate-400 hover:text-white")}>
                <Film size={13}/> Upload Video
              </button>
              <button
                type="button"
                onClick={() => setImageTab('ai')}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap",
                  imageTab === 'ai' ? "bg-[#E7C477] text-[#161618] font-bold shadow-sm" : "text-slate-400 hover:text-white"
                )}
              >
                <Wand2 size={13} /> Describe with AI
              </button>
              <button
                type="button"
                onClick={() => setImageTab('wizard')}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap",
                  imageTab === 'wizard' ? "bg-[#E7C477] text-[#161618] font-bold shadow-sm" : "text-slate-400 hover:text-white"
                )}
              >
                <Wand size={13} /> Interactive Wizard
              </button>
            </div>
          </div>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleImageUpload}
            accept="image/*"
            multiple
            className="hidden"
            aria-label="Upload reference photos"
          />

          {imageTab==='video' && <>
            {liveMotion && <p className="text-sm text-slate-400">Keeping movement from a new video will replace this persona’s saved movement.</p>}
            <VideoPortraits key={editingPersona?.id||'new'} remaining={30-referenceImages.length} disabled={isSaving} onAdd={addVideoPortraits}/>
          </>}

          {imageTab === 'ai' && (
            /* AI Text Prompt Generator */
            <div className="space-y-4 bg-[#0E0E10] p-5 rounded-2xl border border-white/10">
              <label className="block text-xs font-bold text-slate-300">
                Describe Persona Appearance & Style in Text:
              </label>
              <textarea
                value={aiImagePrompt}
                onChange={e => setAiImagePrompt(e.target.value)}
                placeholder="e.g. A 22-year-old Scandinavian fitness creator with long wavy blonde hair, warm brown eyes, natural tan skin, wearing modern athletic workout clothing in natural sunlight."
                rows={3}
                className="luxury-input w-full p-3.5 text-xs placeholder-slate-500"
              />

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-slate-400">
                  Generates an 8K realistic portrait using ByteDance Seedream 5.0 Pro
                </span>

                <button
                  type="button"
                  onClick={handleGenerateAiAvatar}
                  disabled={isGeneratingAiAvatar}
                  className="btn-gold-primary px-6 py-2.5 text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer shrink-0"
                >
                  {isGeneratingAiAvatar ? <Loader2 size={15} className="animate-spin text-[#161108]" /> : <Wand2 size={15} />}
                  <span>{isGeneratingAiAvatar ? 'Generating Avatar Photo...' : '✨ Generate Avatar Photo with AI'}</span>
                </button>
              </div>
            </div>
          )}

          {imageTab === 'wizard' && (
            /* INTERACTIVE STEP-BY-STEP WIZARD */
            <div className="space-y-6 bg-[#0E0E10] p-6 rounded-2xl border border-white/10">
              {/* Wizard Step Progress Header */}
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="text-xs font-bold text-[#F2D58D] uppercase tracking-wider">
                  Step {wizardStepIdx + 1} of {WIZARD_STEPS.length}: {currentWizardStep.title}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWizardStepIdx(prev => Math.max(0, prev - 1))}
                    disabled={wizardStepIdx === 0}
                    className="p-1.5 rounded-lg bg-[#1C1C20] hover:bg-[#242428] text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setWizardStepIdx(prev => Math.min(WIZARD_STEPS.length - 1, prev + 1))}
                    disabled={wizardStepIdx === WIZARD_STEPS.length - 1}
                    className="p-1.5 rounded-lg bg-[#1C1C20] hover:bg-[#242428] text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              {/* Wizard Visual Option Cards Grid - Single Row Layout */}
              <div className="flex flex-row items-stretch gap-2.5 sm:gap-3 w-full overflow-x-auto pb-1 no-scrollbar">
                {currentWizardStep.options.map((opt: any, idx: number) => {
                  const isSelected = wizardSelections[currentWizardStep.id] === opt.value;
                  return (
                    <motion.div
                      key={idx}
                      onClick={() => handleWizardOptionSelect(currentWizardStep.id, opt.value)}
                      whileHover={{ y: -3, scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className={cn(
                        "relative flex-1 min-w-0 aspect-[3/4] h-[190px] sm:h-[220px] rounded-2xl border cursor-pointer transition-all flex flex-col justify-between overflow-hidden p-3 sm:p-3.5 group shadow-xl",
                        isSelected ? "border-[#E7C477] ring-2 ring-[#E7C477]/40 bg-[#242428]" : "border-white/10 bg-[#161618] hover:border-white/20"
                      )}
                    >
                      {/* Background Thumbnail Image - Bright & Crisp */}
                      {opt.image && (
                        <>
                          <img
                            src={opt.image}
                            alt={opt.label}
                            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-110 opacity-100 brightness-105 contrast-105"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=600&auto=format&fit=crop';
                            }}
                          />
                          {/* Subtle Bottom-Only Gradient Overlay for Brightness */}
                          <div className="absolute inset-0 bg-gradient-to-t from-[#121214] via-[#121214]/40 to-transparent" />
                        </>
                      )}

                      {/* Top Badge */}
                      <div className="relative z-10 flex items-center justify-between">
                        <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-black/80 backdrop-blur-md border border-white/20 flex items-center justify-center text-xs sm:text-sm shadow-md shrink-0">
                          {opt.icon}
                        </span>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-[#E7C477] text-[#161618] flex items-center justify-center shadow-md shrink-0">
                            <Check size={12} className="font-bold" />
                          </span>
                        )}
                      </div>

                      {/* Bottom Info */}
                      <div className="relative z-10 space-y-0.5 bg-black/60 backdrop-blur-md p-2 rounded-xl border border-white/10">
                        <h5 className="text-[11px] sm:text-xs font-bold text-white leading-tight drop-shadow-md group-hover:text-[#F2D58D] transition-colors truncate">
                          {opt.label}
                        </h5>
                        <p className="text-[9px] sm:text-[10px] text-slate-200/90 font-medium truncate">
                          {opt.description}
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Wizard Real-Time Synthesized Prompt Preview & Action Bar */}
              <div className="pt-3 border-t border-white/10 space-y-4">
                <div className="p-3.5 rounded-xl bg-[#08080A] border border-white/10 text-[11px] font-mono text-[#F2D58D]/90 leading-relaxed">
                  <span className="text-slate-500 font-bold block mb-1">Synthesized Persona Prompt:</span>
                  {constructWizardPrompt()}
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {wizardStepIdx < WIZARD_STEPS.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => setWizardStepIdx(prev => prev + 1)}
                        className="px-5 py-2.5 rounded-xl bg-[#1C1C20] hover:bg-[#242428] text-slate-200 text-xs font-bold flex items-center gap-2 cursor-pointer"
                      >
                        <span>Next Step ({wizardStepIdx + 2}/{WIZARD_STEPS.length})</span>
                        <ChevronRight size={14} />
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400 font-semibold">✨ All steps completed! Ready to generate.</span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerateWizardPersona}
                    disabled={isGeneratingAiAvatar}
                    className="btn-gold-primary px-6 py-2.5 text-xs font-bold flex items-center gap-2 shadow-lg cursor-pointer shrink-0"
                  >
                    {isGeneratingAiAvatar ? <Loader2 size={16} className="animate-spin text-[#161108]" /> : <Wand size={16} />}
                    <span>{isGeneratingAiAvatar ? 'Generating Wizard Persona...' : '🧙 Generate Persona with Wizard'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {liveMotion && <div className="rounded-xl border border-white/10 p-4 space-y-2 text-sm">
            <div className="flex flex-wrap justify-between gap-2"><strong>Reference {referenceImages.indexOf(liveMotion)+1} · Movement and expressions</strong>
              <button type="button" className="text-[#e7c477]" disabled={isSaving} onClick={()=>removeMotion(liveMotion)}>Remove movement</button>
            </div>
            {identityDetails[liveMotion].capture?.motion?.clip && <video src={identityDetails[liveMotion].capture?.motion?.clip} className="w-full max-h-52 rounded-lg" muted playsInline controls/>}
            <p className="text-xs text-slate-400">{!identityDetails[liveMotion].approved?'Approve this photo to use its motion.':
              identityDetails[liveMotion].capture?.motion?.clip?'After saving, open Copy a movement and choose Persona clip to reuse this performance.':'Future videos can use these recorded gesture cues.'}</p>
          </div>}

          {/* Photo Gallery Grid */}
          {referenceImages.length > 0 && (
            <div className="persona-reference-grid">
              {referenceImages.map((imgUrl, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "persona-reference-card group relative rounded-xl overflow-hidden border bg-black/40",
                    imgUrl === mainAvatar ? "border-[#E7C477] ring-2 ring-[#E7C477]/20" : "border-white/10"
                  )}
                >
                  <img
                    src={imgUrl}
                    alt={`Identity reference ${idx+1}`}
                    className="w-full h-40 object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).alt = 'Reference photo unavailable — upload it again';
                    }}
                  />

                  {avatarButton(imgUrl)}
                  <div className="absolute top-2 right-2 z-10">
                    <button
                      type="button"
                      aria-label={`Remove reference ${idx+1}`}
                      disabled={isSaving}
                      onClick={(e) => { e.stopPropagation(); removeImage(idx); }}
                      className="p-1.5 rounded-full bg-black/80 text-white hover:text-rose-400 transition-all opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  {idx === 0 ? (
                    <p className="py-2 text-center text-xs text-amber-200">Primary face for generation</p>
                  ) : (
                    <button type="button" className="min-h-11 w-full text-xs text-slate-300 hover:text-white"
                      disabled={isSaving || !identityDetails[imgUrl]?.approved}
                      title={identityDetails[imgUrl]?.approved ? 'Use as primary face' : 'Approve this reference first'} onClick={() => setPrimaryImage(idx)}>
                      {identityDetails[imgUrl]?.approved ? 'Use as primary face' : 'Approve to use as primary face'}
                    </button>
                  )}
                  <div className="persona-reference-controls">
                    <select disabled={isSaving} aria-label={`Reference ${idx+1} photo view`} value={identityDetails[imgUrl]?.view || (idx===0?'front':'other')} onChange={e=>setIdentityDetails(prev=>({...prev,[imgUrl]:{...prev[imgUrl],view:e.target.value as IdentityView,approved:prev[imgUrl]?.approved===true}}))}>
                      {IDENTITY_VIEWS.map(view=><option key={view} value={view}>{({'front':'Front face','three-quarter':'Three-quarter','profile':'Side profile','full-body':'Full body','expression':'Expression','other':'Other view'})[view]}</option>)}
                    </select>
                    <button type="button" className="persona-reference-render" disabled={isSaving || identityReviews[imgUrl]?.checking}
                      aria-label={`Render angle from reference ${idx+1}`} title="Render an angle preview"
                      onClick={()=>setAngleReference({image:imgUrl,view:identityDetails[imgUrl]?.view || (idx===0?'front':'other')})}>
                      <Wand2 size={15} aria-hidden="true" />
                    </button>
                    <button type="button" aria-label={`${identityDetails[imgUrl]?.approved?'Remove approval from':'Check and approve'} reference ${idx+1}`} aria-pressed={identityDetails[imgUrl]?.approved===true} disabled={identityReviews[imgUrl]?.checking || isSaving} onClick={()=>approveIdentityReference(imgUrl,idx)} className="persona-reference-approve" title={identityDetails[imgUrl]?.approved?'Remove approval':idx===0?'Check photo quality and approve as the primary reference':'Check photo quality and identity match'}>
                      {identityReviews[imgUrl]?.checking ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
                      <span>{identityReviews[imgUrl]?.checking?'Checking':identityDetails[imgUrl]?.approved?'Approved':'Approve'}</span>
                    </button>
                  </div>
                  <span className="sr-only" role="status">{identityReviews[imgUrl]?.message}</span>
                  {identityReviews[imgUrl]?.message && !identityReviews[imgUrl]?.checking && !identityDetails[imgUrl]?.approved && (
                    <details className="persona-reference-feedback">
                      <summary>Check needs attention</summary>
                      <p>{identityReviews[imgUrl].message}</p>
                    </details>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
          </>
        )}

        {studioStep === 3 && (
        <div className="luxury-card p-4 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Mic className="text-[#D9BA72]" size={20} />
                Persona Voice
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Choose a built-in voice, record your voice or upload clips.
              </p>
            </div>

            <div className="flex w-full sm:w-auto max-w-full min-w-0 items-center gap-1.5 bg-[#18181B] p-1 rounded-xl border border-white/10 overflow-x-auto">
              <button
                type="button"
                onClick={() => setVoiceTab('preset')}
                className={cn("px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer", voiceTab === 'preset' ? "bg-[#E7C477] text-[#161618]" : "text-slate-400 hover:text-white")}
              >
                Available voices
              </button>
              <button type="button" onClick={() => setVoiceTab('saved')} className={cn("px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer", voiceTab === 'saved' ? "bg-[#E7C477] text-[#161618]" : "text-slate-400 hover:text-white")}>
                Saved voices ({editingPersona?.savedVoices?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setVoiceTab('clone')}
                className={cn("px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer", voiceTab === 'clone' ? "bg-[#E7C477] text-[#161618]" : "text-slate-400 hover:text-white")}
              >
                Clone My Voice
              </button>
              <button
                type="button"
                onClick={() => setVoiceTab('account')}
                className={cn("px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5", voiceTab === 'account' ? "bg-[#E7C477] text-[#161618]" : "text-slate-400 hover:text-white")}
              >
                <span>My ElevenLabs Voices</span>
                <span className={cn("text-[9px] px-1.5 py-0.5 rounded font-bold tracking-wider uppercase", voiceTab === 'account' ? "bg-[#161618]/30 text-[#161618]" : "bg-amber-500/20 text-amber-300 border border-amber-500/40")}>LIVE</span>
              </button>
              <button
                type="button"
                onClick={() => setVoiceTab('heygen')}
                className={cn("px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5", voiceTab === 'heygen' ? "bg-[#E7C477] text-[#161618]" : "text-slate-400 hover:text-white")}
              >
                <span>My HeyGen Voices</span>
                <span className={cn("text-[9px] px-1.5 py-0.5 rounded font-bold tracking-wider uppercase", voiceTab === 'heygen' ? "bg-[#161618]/30 text-[#161618]" : "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30")}>LIVE</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 text-xs text-slate-400">
            <p role="status">{savedVoiceStatus}</p>
            <p>Selected voice: {selectedVoiceName}. Changes apply on the next voice turn after saving.</p>
            <label className="block">Voice name<input value={selectedSavedVoiceName} onChange={e => setSelectedSavedVoiceName(e.target.value)} maxLength={120} placeholder={selectedVoiceName} className="mt-1 w-full rounded-xl border border-white/10 bg-[#0E0E10] px-3 py-2 text-white" /></label>
            <p>Auditions use the selected voice provider. Live calls use the provider chosen in the call dialog.</p>

          </div>



          {voiceTab === 'saved' && <SavedPersonaVoices
            voices={editingPersona?.savedVoices || []}
            current={{ voiceId: selectedVoiceId, voiceEngine: selectedVoiceModel, voiceSampleUrl: audioSampleList[0]?.base64, audioSamples: audioSampleList }}
            onSelect={selectSavedVoice}
            onRemove={async voice => {
              if (!editingPersona) return;
              setIsSaving(true); stopVoicePreviews(); voiceDraftGuard.current.change();
              try {
                const updated = await api.personas.removeSavedVoice(editingPersona.id, voice.id);
                setPersonas(personas.map(p => p.id === updated.id ? updated : p));
                setSavedVoiceStatus(''); setCloneResult(null); setCloneError('');
                toast.success('Voice removed from this persona.');
              } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not remove voice.'); }
              finally { setIsSaving(false); }
            }}
            disabled={isSaving || isCloning}
          />}

          {voiceTab === 'preset' && <AvailableVoices
            voices={accountVoices.filter(v=>v.category==='premade').map(v=>({id:v.voice_id,name:v.name,engine:'elevenlabs',provider:'ElevenLabs',sampleUrl:v.preview_url,gender:v.labels?.gender||'Not specified',accent:v.labels?.accent||'Not specified',tone:v.labels?.descriptive||v.labels?.description||'Not specified'}))}
            selectedId={selectedVoiceId} selectedEngine={selectedVoiceModel} disabled={isCloning||isSaving}
            onSelect={v=>{selectDraftVoice(v.id,v.engine);setSelectedSavedVoiceName(v.name);}}
            onListen={v=>void playDraftPreview(v.id,v.engine,v.sampleUrl)} preview={voicePreviewState}
          />}

          {voiceTab === 'clone' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] gap-4">
                <section className="rounded-2xl border border-white/10 bg-[#0E0E10] p-4 space-y-3" aria-labelledby="voice-files-heading">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 id="voice-files-heading" className="text-sm font-bold text-white">1. Record or upload your voice</h4>
                      <p className="text-xs text-slate-400 mt-1">Speak naturally in a quiet room. {voiceSamplePolicy(cloneChoice).label}</p>
                    </div>

                  </div>
                  <CloneRecorder
                    key={(editingPersona?.id || 'new') + cloneChoice.id}
                    limit={voiceSamplePolicy(cloneChoice).seconds}
                    disabled={isSaving || isCloning || !voiceSamplePolicy(cloneChoice).files}
                    onStart={stopVoicePreviews}
                    onUse={file => addVoiceSamples([file], true)}
                  />
                  <input
                    type="file"
                    ref={audioInputRef}
                    onChange={e => void addVoiceSamples(Array.from(e.target.files || []))}
                    accept="audio/*,video/*,.aac,.flac,.m4a,.mp3,.ogg,.wav,.webm,.3gp,.avi,.m4v,.mkv,.mov,.mp4"
                    multiple={voiceSamplePolicy(cloneChoice).files > 1}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    disabled={isCloning || isSaving || !voiceSamplePolicy(cloneChoice).files}
                    className="w-full rounded-xl border border-[#E7C477]/40 bg-[#E7C477]/12 px-4 py-3 text-xs font-bold text-[#F2D58D] transition-colors hover:bg-[#E7C477]/20 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isCloning ? 'Reading files…' : voiceSamplePolicy(cloneChoice).files > 1 ? 'Choose audio or video files' : 'Choose audio or video file'}
                  </button>
                  {audioSampleList.length > 0 && <div aria-label="Uploaded voice files" className="flex flex-wrap justify-center items-start gap-2">
                    {audioSampleList.map((sample, idx) => <article key={`${idx}:${sample.name}`} className={cn("relative min-w-0 w-[calc(50%-0.5rem)] min-[420px]:w-[calc(33.333%-0.5rem)] max-w-48 rounded-xl border p-2", idx === 0 ? "border-[#E7C477]" : "border-white/10")}>
                      <button type="button" aria-label={`Play recording: ${sample.name}`} disabled={isCloning || isSaving} onClick={() => {
                        const audio = samplePlayers.current.get(idx);
                        if (!audio) return;
                        if (!audio.paused) { audio.pause(); return; }
                        stopVoicePreviews(); activeAudioRef.current = audio;
                        void audio.play().catch(() => toast.error('Could not play this recording.'));
                      }} className="group relative block w-full overflow-hidden rounded-lg bg-[#242428] text-[#E7C477]">
                        <img src={sample.thumbnail || '/audio-reference.svg'} alt={sample.thumbnail ? `Video frame: ${sample.name}` : 'Audio recording'} className="block h-auto w-full" />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/10 group-hover:bg-black/25"><span className="rounded-full bg-black/60 p-2"><Play size={22} /></span></span>
                      </button>
                      <audio ref={element => { if (element) samplePlayers.current.set(idx, element); else samplePlayers.current.delete(idx); }} src={sample.base64} preload="none" />
                      <p title={sample.name} className="mt-2 truncate text-[11px] text-slate-300">{sample.name}</p>
                      <button type="button" aria-pressed={idx === 0} disabled={isCloning || isSaving} onClick={() => { stopVoicePreviews(); setPrimaryAudioSample(idx); }} className="mt-1 w-full py-1 text-[11px] text-[#E7C477]">{idx === 0 ? '✓ Reference' : 'Use as reference'}</button>
                      <button type="button" aria-label={`Remove sample: ${sample.name}`} disabled={isCloning || isSaving} onClick={() => { stopVoicePreviews(); removeAudioSample(idx); }} className="absolute right-1 top-1 rounded-full bg-black/80 p-1.5 text-white"><X size={13} /></button>
                    </article>)}
                  </div>}
                  {audioSampleList.length > 0 && <button type="button" onClick={handleResetVoiceSamples} disabled={isCloning || isSaving} className="w-full rounded-xl border border-white/10 bg-[#18181B] px-4 py-2 text-xs font-semibold text-slate-400 transition-colors hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-40">Clear voice samples</button>}
                  <p className="text-[11px] text-slate-500">Up to 10 files. The first file is the primary reference.</p>
                </section>

                <section className="rounded-2xl border border-white/10 bg-[#0E0E10] p-4 space-y-3" aria-labelledby="voice-model-heading">
                  <div>
                    <h4 id="voice-model-heading" className="text-sm font-bold text-white">2. Choose a model</h4>

                  </div>
                  <VoiceModelPicker selected={cloneChoice} disabled={isCloning || isSaving} onSelect={model => {
                    voiceDraftGuard.current.change(); stopVoicePreviews(); setCloneModel(model.id); setClonePreset(model.voices?.[0] || ''); setCloneResult(null); setCloneError('');
                  }} />
                  <p className="text-xs leading-relaxed text-slate-400">{cloneChoice.description}</p>
                  {cloneChoice.id==='grok-tts' && <GrokLibrary key={cloneResult?.voiceId} disabled={isCloning || isSaving}
                    selected={selectedVoiceModel === 'grok-tts' ? selectedVoiceId : ''}
                    onReady={({id,name}) => {
                      selectDraftVoice(id, 'grok-tts');
                      readySamples.current = {samples: [], transcript: ''};
                      setSelectedSavedVoiceName(name);
                      setCloneError('');
                      setCloneResult({id, status:'ready', name, voiceId:id, engine:'grok-tts', message:'Saved Grok voice selected.'});
                    }}/>}
                  {voiceSamplePolicy(cloneChoice).files > 0 && <p className="text-xs text-slate-400">Auto-trim on render: up to {voiceSamplePolicy(cloneChoice).seconds} sec{cloneChoice.id === 'elevenlabs' ? ' total, shared across files' : ' from your selected reference'} (app sampling limit).</p>}
                </section>
              </div>

              <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0E0E10] p-4 text-sm text-slate-300">
                {cloneChoice.voices && <label className="block text-xs">Preset voice<select aria-label="Model preset voice" value={clonePreset||cloneChoice.voices[0]} onChange={e=>{setClonePreset(e.target.value);setCloneResult(null);}} disabled={isCloning || isSaving} className="luxury-input block mt-1 p-2.5 text-sm">{cloneChoice.voices.map(voice=><option key={voice} value={voice}>{voice}</option>)}</select></label>}
                {cloneChoice.kind!=='preset' && cloneChoice.kind!=='unavailable' && <label className="flex min-h-11 items-start gap-2 text-xs leading-relaxed"><input id="voice-permission" type="checkbox" checked={speakerAuthorized} disabled={isCloning || isSaving} onChange={e => setSpeakerAuthorized(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[#E7C477]" />I am the speaker or have the speaker’s permission to clone and use this voice.</label>}
                {cloneChoice.kind==='reference' && <label className="block text-xs">Reference recording transcript {cloneChoice.transcriptRequired?'(required)':'(optional)'}<textarea id="voice-transcript" aria-label="Reference recording transcript" value={voiceReferenceText} onChange={e=>{setVoiceReferenceText(e.target.value);setDraftSamplesChanged(true);setCloneResult(null);}} disabled={isCloning || isSaving} maxLength={5000} rows={2} className="luxury-input block w-full mt-1 p-2.5 text-sm" placeholder="The exact words spoken in your primary recording"/></label>}
              </div>

              {/* Advanced Voice Fine-Tuning & Voice Description Panel */}
              {Object.values(voiceTuning(cloneChoice.id)).some(Boolean) && <div className="space-y-4 bg-[#0E0E10] p-5 rounded-2xl border border-white/10 mt-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <span className="text-xs font-bold text-[#F2D58D] uppercase tracking-wider flex items-center gap-1.5">
                    <Sliders size={14} className="text-[#D9BA72]" />
                    Voice controls
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">Available controls depend on the selected model</span>
                </div>

                {/* Voice Description Prompt */}
                {voiceTuning(cloneChoice.id).prompt && <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-300">
                    Voice Description & Tone Prompt (Guided Vocal Style):
                  </label>
                  <p id="voice-prompt-support" className="text-xs leading-relaxed text-[#F2D58D]">
                    Written delivery prompts: ByteDance Seed Speech 2.0 (WaveSpeed).
                  </p>
                  <p className="text-xs text-slate-400">
                    {cloneChoice.id === 'wavespeed:seed-speech'
                      ? 'This model applies these directions when generating speech. Render with it, then preview below.'
                      : `${cloneChoice.name} does not apply this written prompt in voice previews. Use its supported tuning controls instead.`}
                  </p>
                  <textarea
                    aria-label="Voice description and tone prompt"
                    aria-describedby="voice-prompt-support"
                    value={voicePrompt}
                    onChange={e => setVoicePrompt(e.target.value)}
                    placeholder="e.g. A warm, seductive female voice with a soft Middle Eastern accent, low breathy cadence, and energetic conversational tone."
                    rows={2}
                    className="luxury-input w-full p-3 text-xs font-medium"
                  />
                </div>}

                {/* Sliders Grid: Likeness / Similarity, Stability, Style Exaggeration, Speaking Speed */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                  {/* 1. Voice Likeness / Similarity Boost */}
                  {voiceTuning(cloneChoice.id).similarity && <div className="space-y-1.5 bg-[#08080A] p-3 rounded-xl border border-white/10">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-300">Voice Likeness / Similarity</span>
                      <span className="text-[#D9BA72]">{voiceLikeness}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={voiceLikeness}
                      onChange={e => setVoiceLikeness(Number(e.target.value))}
                      className="w-full accent-[#E7C477] cursor-pointer h-1.5 bg-[#1C1C20] rounded-lg"
                    />
                    <p className="text-[10px] text-slate-500">Closeness to uploaded audio sample</p>
                  </div>}

                  {/* 2. Voice Stability / Consistency */}
                  {voiceTuning(cloneChoice.id).stability && <div className="space-y-1.5 bg-[#08080A] p-3 rounded-xl border border-white/10">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-300">Stability & Monotone</span>
                      <span className="text-[#D9BA72]">{voiceStability}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={voiceStability}
                      onChange={e => setVoiceStability(Number(e.target.value))}
                      className="w-full accent-[#E7C477] cursor-pointer h-1.5 bg-[#1C1C20] rounded-lg"
                    />
                    <p className="text-[10px] text-slate-500">Higher = steady; Lower = expressive</p>
                  </div>}

                  {/* 3. Style Exaggeration / Emotion */}
                  {voiceTuning(cloneChoice.id).style && <div className="space-y-1.5 bg-[#08080A] p-3 rounded-xl border border-white/10">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-300">Style & Emotion Level</span>
                      <span className="text-[#D9BA72]">{voiceStyleExaggeration}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={voiceStyleExaggeration}
                      onChange={e => setVoiceStyleExaggeration(Number(e.target.value))}
                      className="w-full accent-[#E7C477] cursor-pointer h-1.5 bg-[#1C1C20] rounded-lg"
                    />
                    <p className="text-[10px] text-slate-500">Amplifies emotion & vocal energy</p>
                  </div>}

                  {/* 4. Speaking Speed / Pace */}
                  {voiceTuning(cloneChoice.id).speed && <div className="space-y-1.5 bg-[#08080A] p-3 rounded-xl border border-white/10">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-300">Speaking Speed</span>
                      <span className="text-[#D9BA72]">{v3Pace ? (displaySpeed < 0.97 ? 'Slow' : displaySpeed > 1.03 ? 'Fast' : 'Natural') : displaySpeed.toFixed(2) + '×'}</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Speaking speed"
                      min={v3Pace ? 0 : elevenSpeed ? 0.7 : 0.5}
                      max={v3Pace ? 2 : elevenSpeed ? 1.2 : 1.5}
                      step={v3Pace ? 1 : 0.05}
                      value={v3Pace ? (displaySpeed < 0.97 ? 0 : displaySpeed > 1.03 ? 2 : 1) : displaySpeed}
                      onChange={e => setVoiceSpeakingSpeed(v3Pace ? [0.9, 1, 1.1][Number(e.target.value)] : Number(e.target.value))}
                      className="w-full accent-[#E7C477] cursor-pointer h-1.5 bg-[#1C1C20] rounded-lg"
                    />
                    <p className="text-[10px] text-slate-500">{v3Pace ? 'Eleven v3 uses spoken pacing directions.' : 'Pace during TTS speech generation'}</p>
                  </div>}
                </div>
              </div>}
            </div>
          )}

          {/^(elevenlabs|eleven_)/.test(selectedVoiceModel) && <VoiceRemix voiceId={selectedVoiceId} voiceName={selectedVoiceName} disabled={isSaving || isCloning} onApply={async voice=>{selectDraftVoice(voice.voiceId,'elevenlabs');setSelectedSavedVoiceName(voice.name);toast.success('Remixed voice selected. Save the persona to apply it.');}}/>}

          {voiceTab === 'account' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Sparkles className="text-amber-400" size={16} />
                    My ElevenLabs Account Voices ({accountVoices.length})
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Select any custom voice clone, trained voice, or saved voice directly from your ElevenLabs account.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fetchAccountVoices}
                  disabled={isLoadingAccountVoices}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1C1C20] hover:bg-[#242428] border border-white/10 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                >
                  {isLoadingAccountVoices ? <Loader2 size={13} className="animate-spin text-[#D9BA72]" /> : <Sparkles size={13} className="text-amber-400" />}
                  <span>Refresh Account Voices</span>
                </button>
              </div>

              <input aria-label="Search ElevenLabs voices" value={voiceSearch} onChange={e => setVoiceSearch(e.target.value)} placeholder="Search name, language, accent…" className="w-full rounded-xl border border-white/10 bg-[#0E0E10] px-3 py-2 text-sm text-white" />
              {isLoadingAccountVoices ? (
                <div className="flex flex-col items-center justify-center py-12 space-y-3 bg-[#0E0E10] rounded-xl border border-white/10">
                  <Loader2 className="animate-spin text-[#D9BA72]" size={28} />
                  <p className="text-xs text-slate-400 font-medium">Connecting to ElevenLabs & fetching your account voices...</p>
                </div>
              ) : accountVoices.length === 0 ? (
                <div className="text-center py-10 bg-[#0E0E10] rounded-xl border border-white/10 space-y-2">
                  <Mic size={32} className="mx-auto text-slate-600" />
                  <p className="text-xs text-slate-300 font-bold">No custom voices found on your ElevenLabs account</p>
                  <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                    Upload audio clips in the "Clone My Voice" tab to create your first voice clone, or add custom voices in your ElevenLabs dashboard.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
                  {accountVoices.filter(v => `${v.name} ${v.description || ''} ${Object.values(v.labels || {}).join(' ')}`.toLowerCase().includes(voiceSearch.toLowerCase())).map((v) => {
                    const isSelected = selectedVoiceId === v.voice_id;
                    const isPlaying = playingAccountAudioId === v.voice_id;
                    return (
                      <div
                        key={v.voice_id}
                        onClick={() => {
                          if (v.readiness && v.readiness !== 'available') { toast.error('Finish voice processing or verification in ElevenLabs first.'); return; }
                          selectDraftVoice(v.voice_id, 'elevenlabs');
                          toast.success(`Selected "${v.name}" from your ElevenLabs account!`);
                        }}
                        className={cn(
                          "p-4 rounded-xl border cursor-pointer transition-all flex flex-col justify-between space-y-3 relative group",
                          isSelected
                            ? "border-[#E7C477] ring-1 ring-[#E7C477]/40 bg-[#242428] shadow-lg"
                            : "border-white/10 bg-[#0E0E10] hover:border-white/20"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            {v.readiness && v.readiness !== 'available' && <p className="text-xs text-amber-300">{v.readiness === 'verification_required' ? 'Speaker verification required' : 'Still processing'}</p>}
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-white">{v.name}</span>
                              <span className={cn(
                                "text-[9px] px-1.5 py-0.5 rounded font-bold tracking-wider uppercase",
                                v.category === 'cloned' ? "bg-amber-500/20 text-amber-300 border border-amber-500/40" :
                                (v.category === 'generated' ? "bg-purple-500/20 text-purple-300 border border-purple-500/40" : "bg-[#141416] text-slate-400")
                              )}>
                                {v.category || 'Custom'}
                              </span>
                            </div>
                            {v.labels && Object.keys(v.labels).length > 0 && (
                              <p className="text-[10px] text-slate-400 capitalize">
                                {Object.entries(v.labels).slice(0, 3).map(([_k, val]) => `${val}`).join(' • ')}
                              </p>
                            )}
                          </div>

                          {isSelected && (
                            <span className="p-1 bg-[#E7C477] text-[#161618] rounded-full shadow-md">
                              <Check size={12} strokeWidth={3} />
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between border-t border-white/10 pt-2.5 mt-auto">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePlayAccountVoicePreview(v.voice_id, v.name, v.preview_url);
                            }}
                            className={cn(
                              "px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer",
                              isPlaying ? "bg-[#E7C477] text-[#161618] animate-pulse" : "bg-[#1C1C20] hover:bg-[#242428] text-slate-300 border border-white/10"
                            )}
                          >
                            {isPlaying ? <VolumeX size={12} /> : <Volume2 size={12} className="text-[#D9BA72]" />}
                            <span>{isPlaying ? 'Stop' : 'Listen Preview'}</span>
                          </button>

                          <span className={cn(
                            "text-[10px] font-bold tracking-wide uppercase px-2 py-0.5 rounded",
                            isSelected ? "text-[#F2D58D] bg-[#E7C477]/10" : "text-slate-500 group-hover:text-slate-300"
                          )}>
                            {isSelected ? '⭐ Active Voice' : 'Select Voice'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {voiceTab === 'heygen' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Sparkles className="text-cyan-300" size={16} />
                    My HeyGen Voices ({heyGenVoices.length})
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Private voices from your HeyGen account that support audio previews and persona speech.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fetchHeyGenVoices}
                  disabled={isLoadingHeyGenVoices}
                  className="w-full sm:w-auto px-3.5 py-1.5 rounded-lg bg-[#1C1C20] hover:bg-[#242428] border border-white/10 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm"
                >
                  {isLoadingHeyGenVoices ? <Loader2 size={13} className="animate-spin text-cyan-300" /> : <Sparkles size={13} className="text-cyan-300" />}
                  <span>Refresh HeyGen Voices</span>
                </button>
              </div>

              {isLoadingHeyGenVoices ? (
                <div className="flex flex-col items-center justify-center py-12 space-y-3 bg-[#0E0E10] rounded-xl border border-white/10">
                  <Loader2 className="animate-spin text-cyan-300" size={28} />
                  <p className="text-xs text-slate-400 font-medium">Loading your private HeyGen voices...</p>
                </div>
              ) : heyGenVoices.length === 0 ? (
                <div className="text-center py-10 bg-[#0E0E10] rounded-xl border border-white/10 space-y-2">
                  {heyGenLoadError.toLowerCase().includes('sign-in') ? (
                    <>
                      <Shield size={32} className="mx-auto text-cyan-300" />
                      <p className="text-sm text-slate-200 font-bold">Connect your creator account</p>
                      <p className="text-[11px] text-slate-500 max-w-md mx-auto px-4">
                        This preview opened without your Supabase session. Sign in here to securely load the private voices connected to your HeyGen account.
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowHeyGenSignIn(true)}
                        className="mt-3 inline-flex items-center justify-center gap-2 rounded-lg bg-[#E7C477] px-4 py-2 text-xs font-bold text-[#161618] transition-all hover:bg-[#F2D58D] cursor-pointer"
                      >
                        <Shield size={14} />
                        Sign In to Load HeyGen Voices
                      </button>
                    </>
                  ) : (
                    <>
                      <Mic size={32} className="mx-auto text-slate-600" />
                      <p className="text-xs text-slate-300 font-bold">No compatible private HeyGen voices found</p>
                      <p className="text-[11px] text-slate-500 max-w-md mx-auto px-4">
                        Make sure your private voice is available to HeyGen&apos;s Starfish speech engine, then refresh the library.
                      </p>
                    </>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
                  {heyGenVoices.map((voice) => {
                    const isSelected = selectedVoiceId === voice.voice_id && selectedVoiceModel === 'heygen';
                    const isPlaying = playingHeyGenAudioId === voice.voice_id;
                    return (
                      <div
                        key={voice.voice_id}
                        onClick={() => {
                          selectDraftVoice(voice.voice_id, 'heygen');
                          toast.success(`Selected "${voice.name}" from your HeyGen account!`);
                        }}
                        className={cn(
                          "p-4 rounded-xl border cursor-pointer transition-all flex flex-col justify-between space-y-3 relative group min-h-[130px]",
                          isSelected
                            ? "border-[#E7C477] ring-1 ring-[#E7C477]/40 bg-[#242428] shadow-lg"
                            : "border-white/10 bg-[#0E0E10] hover:border-cyan-300/30"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-white">{voice.name}</span>
                              <span className="text-[9px] px-1.5 py-0.5 rounded font-bold tracking-wider uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                                HeyGen
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-400 capitalize">
                              {[voice.gender, voice.language].filter(Boolean).join(' • ')}
                            </p>
                          </div>
                          {isSelected && (
                            <span className="p-1 bg-[#E7C477] text-[#161618] rounded-full shadow-md">
                              <Check size={12} strokeWidth={3} />
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5 mt-auto">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              handlePlayHeyGenVoicePreview(voice.voice_id, voice.name, voice.preview_audio_url);
                            }}
                            className={cn(
                              "px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer",
                              isPlaying ? "bg-[#E7C477] text-[#161618] animate-pulse" : "bg-[#1C1C20] hover:bg-[#242428] text-slate-300 border border-white/10"
                            )}
                          >
                            {isPlaying ? <VolumeX size={12} /> : <Volume2 size={12} className="text-cyan-300" />}
                            <span>{isPlaying ? 'Stop' : 'Listen Preview'}</span>
                          </button>
                          <span className={cn(
                            "text-[10px] font-bold tracking-wide uppercase px-2 py-0.5 rounded",
                            isSelected ? "text-[#F2D58D] bg-[#E7C477]/10" : "text-slate-500 group-hover:text-slate-300"
                          )}>
                            {isSelected ? 'Active Voice' : 'Select Voice'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {voiceTab === 'clone' && (
              <div className="rounded-2xl border border-[#E7C477]/25 bg-[#E7C477]/[0.04] p-4 space-y-3">
                <VoiceReadiness id="voice-render-requirements" requirements={renderRequirements} onResolve={focusVoiceRequirement}/>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-white">{cloneResult?.status === 'ready' ? 'Voice ready' : 'Render voice'}</h4>

                  </div>
                  {cloneResult?.status === 'ready' ? <button type="button" disabled={isSaving} onClick={() => { if(cloneChoice.kind==='preset')document.getElementById('voice-model')?.focus();else audioInputRef.current?.click(); }} className="min-h-11 rounded-xl border border-white/20 px-4 py-2.5 text-sm text-white disabled:opacity-40">Create another · choose {cloneChoice.kind==='preset'?'model':'recording'}</button> : <button type="button" aria-describedby="voice-render-requirements" onClick={() => runClone(false, retryClone)} disabled={renderRequirements.length > 0} className="btn-gold-primary min-h-11 shrink-0 px-4 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-40">{isCloning ? 'Rendering… checking progress' : retryClone ? 'Retry with same samples' : 'Render voice'}</button>}
                  {isCloning && renderWaitController.current && <button type="button" onClick={stopRenderWait} className="rounded-xl border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10">Stop waiting</button>}
                </div>
                {isCloning && <p className="text-xs leading-relaxed text-slate-400">Stop waiting closes this wait only. Provider work may still finish and use credits.</p>}
                {(cloneResult || cloneError) && <div role="status" aria-live="polite" className="space-y-2 rounded-xl border border-white/10 bg-[#0E0E10] p-3 text-xs">
                  <p className="font-semibold text-slate-200">{cloneError || cloneResult?.message || cloneResult?.status}</p>
                  {cloneResult && !retryClone && cloneResult.status !== 'ready' && <button type="button" disabled={isCloning} onClick={() => runClone(true)} className="underline">Check clone status</button>}
                  {retryClone && cloneResult?.message?.includes('voice slots') && <a href="https://elevenlabs.io/app/voices" target="_blank" rel="noopener noreferrer" className="block min-h-11 py-3 underline">Manage voices in ElevenLabs</a>}
                  {cloneResult?.status === 'verification_required' && <a href="https://elevenlabs.io/app/voices" target="_blank" rel="noreferrer" className="block underline">Open ElevenLabs to verify the speaker</a>}
                  {cloneResult?.audioUrl && <audio controls src={cloneResult.audioUrl} onPlay={event=>{if(activeAudioRef.current!==event.currentTarget)stopVoicePreviews();activeAudioRef.current=event.currentTarget;}} className="w-full" aria-label="Prepared voice preview"/>}
                  {cloneResult?.assetKind==='singing' && cloneResult.voiceId && <p>Mureka vocal ID: <code className="select-all">{cloneResult.voiceId}</code>. Saved to this account; your speaking voice remains selected.</p>}
                </div>}


              </div>
          )}

          <section aria-label="Voice preview" className="space-y-3 rounded-2xl border border-[#E7C477]/25 bg-[#0E0E10] p-5">
            <h4 className="text-sm font-bold text-white">Preview your voice</h4>
            {selectedVoiceModel === 'elevenlabs' && <div className="flex flex-wrap gap-3">
              <label className="text-xs text-slate-300">Speech model
                <CompanyModelSelect aria-label="ElevenLabs speech model" value={elevenLabsSpeechModel} disabled={isCloning || isSaving} onChange={e=>setElevenLabsSpeechModel(e.target.value)} className="luxury-input mt-1 block rounded-xl px-3 py-2.5">
                  <option value="eleven_flash_v2_5">Flash 2.5</option><option value="eleven_turbo_v2_5">Turbo 2.5</option><option value="eleven_multilingual_v2">Multilingual v2</option><option value="eleven_v3">Eleven v3</option>
                </CompanyModelSelect>
              </label>
              <label className="text-xs text-slate-300">Language override
                <select aria-label="ElevenLabs language override" value={elevenLabsLanguageOverride} disabled={isCloning || isSaving} onChange={e=>setElevenLabsLanguageOverride(e.target.value as 'ar' | 'en' | '')} className="luxury-input mt-1 block rounded-xl px-3 py-2.5">
                  <option value="">Automatic</option><option value="ar">Arabic</option><option value="en">English</option>
                </select>
              </label>
              <p className="w-full text-xs text-slate-400">These settings control previews and saved persona speech. They keep the same cloned voice. For calls, choose Use persona’s saved voice.</p>
            </div>}
            <p className="text-xs leading-relaxed text-slate-400">Audition the selected voice with this text. Generating a new audition may use provider credits.</p>

            <div>
              <label htmlFor="voice-audition-text" className="block text-sm text-slate-300">Audition text</label>
              <div className="mt-1 flex items-center gap-2">
                <input id="voice-audition-text" dir="auto" value={voicePreviewText} onChange={e => setVoicePreviewText(e.target.value)} maxLength={500} placeholder={sampleTextForPreview} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0E0E10] px-3 py-2 text-white" />
                <button type="button" onClick={toggleDictation} disabled={isSaving || isCloning} aria-label={isDictating ? 'Stop voice typing' : 'Dictate audition text'} aria-pressed={isDictating} title={isDictating ? 'Stop voice typing' : 'Dictate audition text'} className={cn('shrink-0 rounded-xl border p-3 disabled:opacity-40', isDictating ? 'border-rose-400 bg-rose-500/20 text-rose-300' : 'border-white/10 text-[#E7C477] hover:bg-white/5')}><Mic size={18} /></button>
              </div>
              {isDictating && <p role="status" className="mt-1 text-xs text-rose-300">Listening… Tap the microphone to stop.</p>}
            </div>
            <label className="flex flex-wrap items-center gap-2 text-xs text-slate-300">Preview language
              <select aria-label="Preview language" disabled={isCloning || isSaving} value={previewLanguage} onChange={e => { stopVoicePreviews(); setPreviewLanguage(e.target.value as 'persona' | 'en' | ArabicDialect); setVoicePreviewText(''); }} className="luxury-input rounded-xl px-3 py-2.5">
                <option value="persona">Persona language</option>
                <optgroup label="Arabic dialects">{Object.entries(ARABIC_DIALECTS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</optgroup>
                <option value="en">English</option>
              </select>
            </label>
            <VoiceReadiness id="voice-preview-requirements" requirements={voiceRequirements.preview} onResolve={focusVoiceRequirement}/>
            <VoiceReadiness id="voice-save-requirements" requirements={voiceRequirements.save.filter(requirement=>!voiceRequirements.preview.includes(requirement))} onResolve={focusVoiceRequirement}/>
            {voicePreviewState?.status==='error' && <p role="alert" className="text-xs text-amber-200">{voicePreviewState.message} Use Preview voice to try again.</p>}
            {draftSamplesChanged && voiceRequirements.preview.length===0 && <p className="text-xs text-slate-400">Preview plays your previously selected voice until the new recording is rendered.</p>}
            {draftSamplesChanged && !isCloning && !isSaving && <button type="button" onClick={() => {
              stopVoicePreviews(); voiceDraftGuard.current.change();
              const previous = readySamples.current;
              setAudioSampleList([...previous.samples]); setVoiceReferenceText(previous.transcript);
              setAudioSampleBase64(previous.samples[0]?.base64 || ''); setAudioSampleName(previous.samples.map(sample=>sample.name).join(', '));
              setDraftSamplesChanged(false); setCloneResult(null); setCloneError('');
            }} className="min-h-11 text-xs text-[#E7C477] underline">Keep selected voice · discard changed recording</button>}
            <div className="flex flex-wrap justify-center gap-2">
            <button type="button" aria-describedby="voice-preview-requirements" onClick={previewSelectedVoice} disabled={voiceRequirements.preview.length > 0} className="btn-gold-primary min-h-11 px-4 py-2.5 text-sm disabled:opacity-40">
              {isTestingVoice ? 'Cancel preview' : isPlayingSample ? 'Stop preview' : 'Preview voice'}
            </button>
            <button type="button" aria-describedby="voice-preview-requirements voice-save-requirements" onClick={saveDefaultVoice} disabled={voiceRequirements.save.length > 0} className="btn-gold-primary min-h-11 px-4 py-2.5 text-sm disabled:opacity-40">{isSaving ? 'Saving…' : cloneResult?.status==='ready'&&cloneResult.assetKind!=='singing' ? 'Use this voice · save persona' : 'Save as default'}</button>
            </div>

          </section>

        </div>
        )}

        {studioStep === 4 && (
          <>
        {/* ── REVIEW SUMMARY ── */}
        <div className="luxury-card overflow-hidden">
          <div className="border-b border-white/10 bg-gradient-to-r from-[#E7C477]/10 to-transparent p-5 sm:p-7">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#D9BA72]">Ready to publish</p>
                <h2 className="mt-1 text-2xl font-serif text-white">Review your persona</h2>
                <p className="mt-1 text-xs text-slate-400">Check the essentials below. You can jump back to any step without losing your work.</p>
              </div>
              <span className="rounded-full border border-[#70C98B]/30 bg-[#70C98B]/10 px-3 py-1.5 text-xs font-semibold text-[#70C98B]">
                {editingPersona ? 'Ready to save' : 'Ready to publish'}
              </span>
            </div>
          </div>

          <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[220px_1fr]">
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0E0E10]">
              {mainAvatar ? (
                <img src={mainAvatar} alt={name || 'Persona preview'} className="aspect-[3/4] h-full w-full object-cover" />
              ) : (
                <div className="flex aspect-[3/4] items-center justify-center text-slate-600">
                  <User size={42} />
                </div>
              )}
            </div>

            <div className="space-y-5">
              <div>
                <h3 className="text-2xl font-bold text-white">{name || 'Unnamed persona'}</h3>
                <p className="mt-1 text-sm text-slate-400">{niche || 'No niche selected'} · {platform}</p>
                {bio && <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">{bio}</p>}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button type="button" onClick={() => goToStudioStep(1)} className="rounded-xl border border-white/10 bg-[#0E0E10] p-3 text-left hover:border-[#E7C477]/40">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">Appearance</span>
                  <span className="mt-1 block text-xs font-semibold text-white">{referenceImages.length} reference photo{referenceImages.length === 1 ? '' : 's'}</span>
                </button>
                <button type="button" onClick={() => goToStudioStep(2)} className="rounded-xl border border-white/10 bg-[#0E0E10] p-3 text-left hover:border-[#E7C477]/40">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">Personality</span>
                  <span className="mt-1 block text-xs font-semibold text-white">{COMPANION_TYPES.find(type => type.id === companionType)?.title || 'Not selected'}</span>
                </button>
                <button type="button" onClick={() => goToStudioStep(3)} className="rounded-xl border border-white/10 bg-[#0E0E10] p-3 text-left hover:border-[#E7C477]/40">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">Voice</span>
                  <span className="mt-1 block text-xs font-semibold text-white">{selectedVoiceName}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {personalityTraits.split(',').map(trait => trait.trim()).filter(Boolean).slice(0, 8).map(trait => (
                  <span key={trait} className="rounded-full border border-[#E7C477]/20 bg-[#E7C477]/10 px-2.5 py-1 text-[11px] font-semibold text-[#F2D58D]">
                    {trait}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ── PERSONA GENERATIONS VAULT ── */}
        <div className="luxury-card p-7 space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <FolderHeart className="text-[#D9BA72]" size={20} />
                3. Persona Generations Vault
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                AI Generated images, studio shoots, and scenes created for {name || 'this persona'}. Kept separate from training reference photos.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-[#E7C477]/10 text-[#F2D58D] border border-[#E7C477]/30 text-xs font-bold">
                {generationsVault.length} Generated {generationsVault.length === 1 ? 'Asset' : 'Assets'}
              </span>
            </div>
          </div>

          {generationsVault.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#0E0E10] border border-white/10 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-[#E7C477]/10 border border-[#E7C477]/30 flex items-center justify-center mx-auto text-[#D9BA72]">
                <FolderHeart size={24} />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-white">Generations Vault is Empty</h4>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Images and videos you generate in Image Studio, Persona Chat, or Super Agent for {name || 'this persona'} will be securely saved here in their own dedicated folder.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {generationsVault.map((gen, idx) => (
                <div
                  key={gen.id || idx}
                  className="min-w-0 rounded-xl overflow-hidden border border-white/10 bg-black/40 hover:border-[#E7C477]/50 transition-all"
                >
                  <div className="group relative h-48 overflow-hidden">
                    <img
                      src={gen.url}
                      alt={gen.prompt || 'Generated Asset'}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?q=80&w=600&auto=format&fit=crop';
                      }}
                    />

                    {/* Hover Overlay with Action Buttons */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/60 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity p-2.5 flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-md text-[9px] font-bold text-[#F2D58D] border border-white/10 uppercase">
                          {gen.model || 'Generated'}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDownloadGeneration(gen.url, gen.prompt);
                            }}
                            className="p-1.5 rounded-full bg-black/80 text-white hover:text-[#E7C477] transition-all cursor-pointer"
                            title="Download Image"
                          >
                            <Download size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteGeneration(gen.id || gen.url);
                            }}
                            className="p-1.5 rounded-full bg-black/80 text-white hover:text-rose-400 transition-all cursor-pointer"
                            title="Delete from Vault"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-[10px] text-white font-medium line-clamp-1">
                          {gen.prompt || 'AI Generation'}
                        </p>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePromoteToRef(gen.url);
                            }}
                            className="flex-1 py-1 rounded bg-[#1C1C20]/90 hover:bg-[#242428] text-[9px] font-bold text-slate-200 border border-white/10 flex items-center justify-center gap-1 transition-all cursor-pointer"
                            title="Copy into Identity Reference Photos"
                          >
                            <Plus size={10} />
                            <span>To Ref</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                  {gen.url && (!gen.mediaType || gen.mediaType === 'image') && avatarButton(gen.url)}
                </div>
              ))}
            </div>
          )}
        </div>
          </>
        )}

        {(studioStep === 0 || studioStep === 2) && (
        <div className="luxury-card p-7 space-y-6">
          <h3 className="text-lg font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-4">
            {studioStep === 0 ? <User className="text-[#D9BA72]" size={20} /> : <Heart className="text-[#D9BA72]" size={20} />}
            {studioStep === 0 ? 'Tell us who this persona is' : 'Shape their personality and behavior'}
          </h3>

          {/* 4 Persona Companion Type Options */}
          <div className={cn('space-y-3 border-b border-slate-800 pb-5', studioStep !== 2 && 'hidden')}>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <Heart size={15} className="text-rose-400" />
              What Kind of Companion is Your Persona? (4 Companion Modes)
            </label>
            <p className="text-xs text-slate-400">
              Select your persona's primary relationship & companion role. This shapes how they converse, flirt, and bond during AI chat & live voice calls.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {COMPANION_TYPES.map((type) => {
                const isSelected = companionType === type.id;
                return (
                  <div
                    key={type.id}
                    onClick={() => setCompanionType(type.id)}
                    className={cn(
                      "p-4 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between space-y-2 group shadow-lg",
                      isSelected
                        ? "bg-[#242428] border-[#E7C477] ring-1 ring-[#E7C477]/40"
                        : "bg-[#0E0E10] border-white/10 hover:border-white/20"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#F5F1E8] flex items-center gap-2">
                        <span className="text-base">{type.icon}</span>
                        {type.title}
                      </span>
                      <span className={cn(
                        "px-2 py-0.5 rounded text-[9px] font-bold uppercase border",
                        isSelected
                          ? "bg-[#E7C477]/20 text-[#F2D58D] border-[#E7C477]/40"
                          : "bg-white/5 text-[#A1A1AA] border-white/10"
                      )}>
                        {type.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#A1A1AA] leading-relaxed font-medium">
                      {type.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className={cn(studioStep !== 0 && 'hidden')}>
              <label className="block text-xs font-bold text-[#A1A1AA] uppercase tracking-wider mb-2">Name *</label>
              <input
                id="persona-name"
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. Rawan Hasan"
                className="luxury-input w-full px-4 py-2.5 text-xs font-bold"
              />
            </div>

            <div className={cn(studioStep !== 0 && 'hidden')}>
              <label className="block text-xs font-bold text-[#A1A1AA] uppercase tracking-wider mb-2">Niche / Category</label>
              <input
                type="text"
                value={niche}
                onChange={e => setNiche(e.target.value)}
                placeholder="e.g. Fashion & Beauty or Adult content"
                className="luxury-input w-full px-4 py-2.5 text-xs font-bold"
              />
            </div>

            <div className={cn(studioStep !== 0 && 'hidden')}>
              <label className="block text-xs font-bold text-[#A1A1AA] uppercase tracking-wider mb-2">Social Platform</label>
              <select
                value={platform}
                onChange={e => setPlatform(e.target.value)}
                className="luxury-input w-full px-4 py-2.5 text-xs font-bold cursor-pointer"
              >
                <option value="Instagram" className="bg-[#141416] text-[#F5F1E8]">Instagram</option>
                <option value="TikTok" className="bg-[#141416] text-[#F5F1E8]">TikTok</option>
                <option value="YouTube" className="bg-[#141416] text-[#F5F1E8]">YouTube</option>
                <option value="Twitter" className="bg-[#141416] text-[#F5F1E8]">Twitter / X</option>
              </select>
            </div>

            <div className={cn(studioStep !== 2 && 'hidden')}>
              <label htmlFor="persona-tone" className="block text-xs font-bold text-[#A1A1AA] uppercase tracking-wider mb-2">Tone of Voice</label>
              <input
                id="persona-tone"
                type="text"
                value={tone}
                maxLength={800}
                onChange={e => setTone(e.target.value)}
                placeholder="e.g. Seductive, Authentic, Confident"
                className="luxury-input w-full px-4 py-2.5 text-xs"
              />
              <p className="mt-2 text-xs text-[#A1A1AA]">Guides wording and delivery in conversations and calls. Save your changes and start a new call to apply them.</p>
            </div>

            <div className={cn('md:col-span-2', studioStep !== 0 && 'hidden')}>
              <label className="block text-xs font-bold text-[#A1A1AA] uppercase tracking-wider mb-2">Bio & Story</label>
              <textarea
                value={bio}
                onChange={e => setBio(e.target.value)}
                placeholder="Describe your persona's story and personality..."
                rows={3}
                className="luxury-input w-full p-3.5 text-xs"
              />
            </div>

            {/* Interactive Personality Trait Badges Selector */}
            <div className={cn('md:col-span-2 space-y-3 border-t border-white/10 pt-4', studioStep !== 2 && 'hidden')}>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-[#F5F1E8] uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles size={14} className="text-[#D9BA72]" />
                  Select Personality Archetypes & Traits (Click to Toggle)
                </label>
                <span className="text-[11px] text-[#D9BA72] font-semibold">
                  {personalityTraits ? personalityTraits.split(',').filter(Boolean).length : 0} traits selected
                </span>
              </div>

              <div className="flex flex-wrap gap-2 p-3 bg-[#0E0E10] rounded-xl border border-white/10">
                {POPULAR_PERSONALITY_TRAITS.map((trait) => {
                  const currentTraits = personalityTraits.split(',').map(t => t.trim()).filter(Boolean);
                  const isSelected = currentTraits.includes(trait);
                  return (
                    <button
                      key={trait}
                      type="button"
                      onClick={() => togglePersonalityTrait(trait)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer",
                        isSelected
                          ? "bg-[#E7C477] text-[#161618] font-bold shadow-md scale-105"
                          : "bg-[#1C1C20] hover:bg-[#242428] text-[#D4D4D8] border border-white/10"
                      )}
                    >
                      {isSelected ? <Check size={12} className="stroke-[3]" /> : <Plus size={12} />}
                      <span>{trait}</span>
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#A1A1AA] uppercase tracking-wider mb-1.5">Active Personality Traits (Comma-Separated)</label>
                <input
                  type="text"
                  value={personalityTraits}
                  onChange={e => setPersonalityTraits(e.target.value)}
                  placeholder="e.g. Seductive, Playful, Devoted, Authentic, Confident"
                  className="luxury-input w-full px-4 py-2.5 text-xs font-bold"
                />
              </div>
            </div>

            {studioStep === 2 && <div className="md:col-span-2">
              <PersonalityControls
                persona={{id:editingPersona?.id,name,tone,bio,personalityTraits:personalityTraits.split(',').map(t=>t.trim()).filter(Boolean),personalitySettings,brandVoiceRules:creatorVoiceRule,contentBoundaries,voiceId:selectedVoiceId,voiceEngine:selectedVoiceModel,voicePrompt,voiceLikeness,voiceStability,voiceStyleExaggeration,voiceSpeakingSpeed,voiceSampleUrl:audioSampleList[0]?.base64 || editingPersona?.voiceSampleUrl}}
                onChange={setPersonalitySettings}
              />
            </div>}

            {/* Brand Voice Rules & Companion Behavioral Directives */}
            <div className={cn('md:col-span-2 space-y-2 border-t border-white/10 pt-4', studioStep !== 2 && 'hidden')}>
              <label className="block text-xs font-bold text-[#F5F1E8] uppercase tracking-wider flex items-center gap-1.5">
                <Flame size={14} className="text-[#D9BA72]" />
                Brand Voice Rules & Companion Directives (Chat & Live Phone Call Behavior)
              </label>
              <p className="text-[11px] text-[#A1A1AA]">
                Describe how your persona talks and makes decisions. Paste short dialogue examples, label inferred traits, and mark invented backstory as fictional. Use Test personality above to try the draft before saving.
              </p>
              <textarea
                value={creatorVoiceRule}
                onChange={e => setCreatorVoiceRule(e.target.value)}
                aria-label="Speaking rules and dialogue examples"
                placeholder={'Supplied example: “Let’s test one small idea first.” Inferred style: curious and concise. Fictional backstory: an observatory guide. Boundaries: keep practical answers direct.'}
                rows={3}
                className="luxury-input w-full p-3.5 text-xs"
              />
            </div>

            {/* Content Boundaries */}
            <div className={cn('md:col-span-2 space-y-2', studioStep !== 2 && 'hidden')}>
              <label className="block text-xs font-bold text-[#A1A1AA] uppercase tracking-wider">Content Boundaries & Guidelines</label>
              <input
                type="text"
                value={contentBoundaries}
                onChange={e => setContentBoundaries(e.target.value)}
                placeholder="e.g. Uncensored 18+ adult roleplay allowed, stay in character at all times"
                className="luxury-input w-full px-4 py-2.5 text-xs"
              />
            </div>
          </div>
        </div>
        )}

        </div>

        {/* ── GUIDED FLOW NAVIGATION ── */}
        {!editingPersona && <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#0B0B0E] p-3 shadow-xl sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#D9BA72]">
              Step {studioStep + 1} of {STUDIO_STEPS.length}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-400">{STUDIO_STEPS[studioStep].description}</p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <button
              type="button"
              onClick={() => goToStudioStep(studioStep - 1)}
              disabled={studioStep === 0}
              className="btn-gold-secondary px-5 py-2.5 text-xs font-bold flex items-center justify-center gap-2 disabled:pointer-events-none disabled:opacity-0"
            >
              <ChevronLeft size={15} />
              Back
            </button>

            {studioStep < STUDIO_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => goToStudioStep(studioStep + 1)}
                className="btn-gold-primary px-6 py-2.5 text-xs font-bold flex items-center justify-center gap-2 shadow-lg"
              >
                Continue
                <ArrowRight size={15} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="btn-gold-primary px-6 py-2.5 text-xs font-bold flex items-center justify-center gap-2 shadow-lg"
              >
                {isSaving ? <Loader2 size={16} className="animate-spin text-[#161108]" /> : <Check size={16} />}
                <span>{editingPersona ? 'Save Changes' : 'Publish Persona'}</span>
              </button>
            )}
          </div>
        </div>}
      </div>

      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {showHeyGenSignIn && (
          <motion.div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              type="button"
              aria-label="Close creator sign-in"
              onClick={() => !isHeyGenSigningIn && !isHeyGenGoogleSigningIn && setShowHeyGenSignIn(false)}
              className="absolute inset-0 bg-black/75 backdrop-blur-sm cursor-default"
            />
            <motion.form
              onSubmit={handleHeyGenCreatorSignIn}
              role="dialog"
              aria-modal="true"
              aria-labelledby="heygen-sign-in-title"
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-[#161618] p-5 sm:p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-400/10 text-cyan-300">
                    <Shield size={20} />
                  </div>
                  <h3 id="heygen-sign-in-title" className="text-lg font-bold text-white">Creator sign-in</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    Sign in to your AI Influencer Studio creator account. Your HeyGen key remains protected on the server.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  disabled={isHeyGenSigningIn || isHeyGenGoogleSigningIn}
                  onClick={() => setShowHeyGenSignIn(false)}
                  className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-50 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <button
                type="button"
                onClick={handleHeyGenGoogleSignIn}
                disabled={isHeyGenSigningIn || isHeyGenGoogleSigningIn}
                className="mt-5 inline-flex w-full items-center justify-center gap-3 rounded-lg border border-white/15 bg-white px-4 py-3 text-sm font-bold text-[#171717] transition-all hover:bg-slate-100 disabled:cursor-wait disabled:opacity-70 cursor-pointer"
              >
                {isHeyGenGoogleSigningIn ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px]">
                    <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.07H12v3.92h5.38a4.6 4.6 0 0 1-2 3.02v2.54h3.24c1.9-1.75 2.98-4.32 2.98-7.41Z" />
                    <path fill="#34A853" d="M12 22c2.7 0 4.98-.9 6.63-2.43l-3.24-2.54c-.9.6-2.05.96-3.39.96-2.61 0-4.82-1.76-5.61-4.13H3.04v2.62A10 10 0 0 0 12 22Z" />
                    <path fill="#FBBC05" d="M6.39 13.87A6.01 6.01 0 0 1 6.07 12c0-.65.11-1.28.32-1.87V7.51H3.04A10 10 0 0 0 2 12c0 1.61.39 3.14 1.04 4.49l3.35-2.62Z" />
                    <path fill="#EA4335" d="M12 6.01c1.47 0 2.79.51 3.83 1.5l2.87-2.88A9.64 9.64 0 0 0 12 2a10 10 0 0 0-8.96 5.51l3.35 2.62C7.18 7.77 9.39 6.01 12 6.01Z" />
                  </svg>
                )}
                {isHeyGenGoogleSigningIn ? 'Opening Google...' : 'Continue with Google'}
              </button>

              <div className="my-5 flex items-center gap-3" aria-hidden="true">
                <span className="h-px flex-1 bg-white/10" />
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">or continue with email</span>
                <span className="h-px flex-1 bg-white/10" />
              </div>

              <div className="space-y-4">
                <label className="block">
                  <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400">Creator email</span>
                  <input
                    type="email"
                    value={heyGenSignInEmail}
                    onChange={(event) => setHeyGenSignInEmail(event.target.value)}
                    autoComplete="email"
                    required
                    placeholder="you@example.com"
                    className="luxury-input w-full px-4 py-3 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400">Password</span>
                  <input
                    type="password"
                    value={heyGenSignInPassword}
                    onChange={(event) => setHeyGenSignInPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                    className="luxury-input w-full px-4 py-3 text-sm"
                  />
                </label>
              </div>

              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={isHeyGenSigningIn || isHeyGenGoogleSigningIn}
                  onClick={() => setShowHeyGenSignIn(false)}
                  className="rounded-lg border border-white/10 px-4 py-2.5 text-xs font-bold text-slate-300 transition-colors hover:bg-white/5 disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isHeyGenSigningIn || isHeyGenGoogleSigningIn}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#E7C477] px-4 py-2.5 text-xs font-bold text-[#161618] transition-all hover:bg-[#F2D58D] disabled:cursor-wait disabled:opacity-70 cursor-pointer"
                >
                  {isHeyGenSigningIn ? <Loader2 size={14} className="animate-spin" /> : <Shield size={14} />}
                  {isHeyGenSigningIn ? 'Signing In...' : 'Sign In & Load Voices'}
                </button>
              </div>
            </motion.form>
          </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
