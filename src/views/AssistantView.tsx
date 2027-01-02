import { useCallVideo } from '../components/call-avatar/useCallVideo';
import { connectReply, interruptVideoReply, prepareReplyPlayer } from '../utils/avatarPlayback';
import { VideoCallPhoto } from '../components/call-avatar/VideoCallPhoto';
import { CallAvatar } from '../components/call-avatar/CallAvatar';
import { CallReelBar } from '../components/CallReelBar';
import type { ReelCapture } from '../utils/reelCapture';
import { callPortrait } from '../../shared/callPortrait';
import { CallCloneOptions } from '../components/CallCloneOptions';
import { callLanguageCode } from '../../shared/voiceCallPreferences';
const studioCloneKey=(id:string)=>'studio-eleven-clone_'+id;
const studioClone=(id:string)=>accountLocalStorage.getItem(studioCloneKey(id)) || '';
import {ActiveCallButton, type ChatCall} from '../components/ActiveCallButton';
import { VeniceSpeech } from '../components/VeniceSpeech';
import { parseVeniceSelection } from '../../shared/veniceSpeech';
import {checkedImage,personaPlan} from '../services/portraitCheck';
import {useMode,readMode} from '../components/StudioRouting';
import {automatic} from '../../shared/studioRouting';
import {WalletCalls,CallPrice} from '../components/WalletCallContext';
import { cloneOnlyKey } from '../utils/cloneOnly';
import { createSpokenImageDraft, SpokenImageCallHelp, type SpokenImageDraft } from '../components/SpokenImageCallHelp';
import { inferVoiceEmotion, type VoiceEmotion } from '../../shared/voiceDelivery';
import { imageJobIssue, spokenImageQueued, spokenImageFinished, spokenImageClarification, SPOKEN_IMAGE_FALLBACK_STATUS } from '../utils/spokenImageStatus';
import { spokenImageCommand, type SpokenImagePrice } from '../../shared/spokenImageCommand';
import CompanyModelSelect from '../components/CompanyModelSelect';
import { enforceGreetingLanguage } from '../../shared/personaGreeting';
import { PersonaReviewControls, reviewSelection } from '../components/PersonaReviewControls';
import type { VisualReviewModel } from '../../shared/visualReviewModels';
import { PersonaControls, ControlSelect, CallLanguageControls, SpeechAccuracySetting } from '../components/PersonaControls';
import { DialectTeaching } from '../components/DialectTeaching';
import VoiceRemix from '../components/VoiceRemix';
import { normalizeCallPreferences, withCallPreferences, type CallPreferences } from '../../shared/voiceCallPreferences';
import { requestedCallLanguage } from '../../shared/callLanguageSwitch';
import { VoiceRecheck, audioRecheckEnabled } from '../utils/voiceRecheck';
import { VoiceAudioBuffer, wavDataUrl } from '../utils/voiceAudioCapture';
import { PronunciationSettings } from '../components/PronunciationSettings';
import { pronunciationApi } from '../services/pronunciation';
import { isPronunciationRequest } from '../../shared/pronunciation';
import { NativeVoiceCall } from '../components/NativeVoiceCall';
import { createStreamingSpeech } from '../utils/streamingSpeech';
import { CallAudioPlayback, needsReusableCallAudio } from '../utils/callAudioPlayback';
import { StudioGrokVoice, savedStudioGrokVoice } from '../components/StudioGrokVoice';
import { videoSpeechOpening } from '../components/call-avatar/videoSpeech';
import { setStudioTempo, studioTempo, bindStudioVoice, finalStudioText, studioSpeechRequest, usesWholeReply, type StudioVoice } from '../utils/studioCallSpeech';
import { getSavedPersonaVoice } from '../utils/personaVoiceEngine';
import { SpeechEnginePilot } from '../components/SpeechEnginePilot';
import { recognitionLanguage } from '../../shared/personaLanguage';
import { createPortal } from 'react-dom';
import { uniqueModels } from '../../shared/modelRouting';
import { buildPersonalityInstructions } from '../../shared/personality';
import { useContext, useState, useEffect, useRef, useCallback } from 'react';
import { Send, Bot, ChevronDown, ImageIcon, Video, Loader2, AlertCircle, Camera, MessageSquareQuote, Copy, Bookmark, Check, Phone, PhoneOff, Volume2, VolumeX, Mic, MicOff, RotateCcw, Trash2, Plus, Upload, Music, Film, X, Play, Sparkles, Paperclip, FileText, SlidersHorizontal, Settings, Hand, Maximize2, Download, Shirt, Heart, Pencil, BookOpen, ShieldCheck, Brain, Pin, Search, ArrowUpCircle, Wand2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Persona, NavActions, RelationshipState } from '../types';
import { ModelInfo, authFetch, fetchAllModelTypes, textToSpeech } from '../services/imageService';
import { requestPersonaMediaJob, quoteSpokenImage, SpokenImageDeclined, startSpokenPersonaImage, talkingAvatarJob, waitForMediaJob, type MediaJob } from '../services/mediaJobService';
import { cn } from '../utils/cn';
import { api } from '../services/apiService';
import toast from 'react-hot-toast';
import ImageLightboxModal, {
  type AnimateImageInput,
  type ImageStudioMode,
  type ImageStudioVersionResult,
  type MediaStudioResult,
  type TalkingAvatarInput,
} from '../components/ImageLightboxModal';
import PersonaReferenceModal from '../components/PersonaReferenceModal';
import VoiceNoteBubble from '../components/VoiceNoteBubble';
import PersonaAvatar from '../components/PersonaAvatar';
import MediaJobCenter from '../components/MediaJobCenter';
import { getCreatorProfile } from '../utils/creatorProfile';
import { readVoiceSetting, saveVoiceSetting, temporaryVoiceNotice, tryBrowserWrite } from '../utils/browserPreferences';
import { accountLocalStorage, getActiveStorageUserId } from '../utils/accountStorage';
import {
  archiveConversationRecords as persistArchive,
  clearConversationHistory,
  deleteConversationRecord,
  loadConversationArchive,
  loadConversationContext,
  loadRecentConversation,
  mergeConversationUiRecords,
  mergeUniqueConversationRecords,
  migrateRecentConversationToArchive,
  saveRecentConversation,
  searchConversationMemories,
  selectGroundedVoiceRecall,
  type ConversationRecord,
} from '../utils/conversationContinuity';
import {
  addPersonaMemoryNote,
  capturePersonaMemoryWriteScope,
  isPersonaMemoryWriteScopeCurrent,
  type PersonaMemoryWriteScope,
  buildRecentConversationSummary,
  deletePersonaMemoryNote,
  loadPersonaMemoryNotes,
  togglePersonaMemoryPinned,
  updatePersonaMemoryNote,
  isDurablePersonaMemoryText,
  type PersonaMemoryNote,
} from '../utils/personaMemory';
import { resolveMediaModelFromPrompt } from '../utils/mediaModelResolver';
import {
  isConversationalMediaMention,
  resolveImageRevisionContext,
  type GeneratedImageMessage,
} from '../utils/mediaRevisionContext';
import {
  VOICE_IDENTITY_ONBOARDING_STORAGE_KEY,
  VOICE_IDENTITY_STORAGE_KEY,
  createVoiceIdentityProfile,
  extractVoiceFeatureVector,
  isEnrolledSpeaker,
  parseVoiceIdentityProfile,
  scoreVoiceIdentity,
  shouldOfferVoiceIdentitySetup,
  type VoiceIdentityProfile,
} from '../utils/voiceIdentity';
import {
  VOICE_ACCURACY_STORAGE_KEY,
  addVoiceTerms,
  applyVoiceCorrections,
  buildVoiceKeyterms,
  deriveCalibrationCorrections,
  isDuplicateVoiceTranscript,
  needsVoiceConfirmation,
  parseVoiceAccuracyProfile,
  saveVoiceCorrection,
  type VoiceAccuracyProfile,
} from '../utils/voiceAccuracy';
import {
  drainSseData,
  getRealtimeTranscriptionRecoveryAction,
  getVoiceTurnCommitDelay,
  isLikelyPersonaEcho,
  mergeVoiceTranscriptSegments,
  shouldInterruptPersonaSpeech,
  summarizeVoiceLatency,
  type VoiceLatencySnapshot,
  type VoiceTurnTiming,
} from '../utils/voiceStability';
import { voiceMediaReply } from '../../shared/voiceMediaReply';
import { resolveVoiceMediaDraft } from '../../shared/voiceMediaDraft';
import { buildVoiceConversationHistory } from '../../shared/voiceConversationContext';
import {
  detectExplicitMediaCreationRequest,
  detectIncompleteMediaCreationRequest,
  resolveExecutableMediaCreationRequest,
} from '../../shared/personaMediaIntent';
import {
  DEFAULT_PERSONA_LLM_ID,
  PERSONA_LLM_OPTIONS,
  normalizePersonaLlmId,
} from '../../shared/personaLlm';
import { useProMode } from '../utils/useProMode';
import {
  DEFAULT_IMAGE_MODEL_ID,
  DEFAULT_IMAGE_MODEL_NAME,
  DEFAULT_VIDEO_MODEL_ID,
  DEFAULT_VIDEO_MODEL_NAME,
  pickDefaultImageModel,
  pickDefaultVideoModel,
} from '../../shared/mediaDefaults';
import { CommitStrategy, RealtimeEvents, Scribe, type RealtimeConnection } from '@elevenlabs/client';
import {
  AUTO_PERSONA_VOICE_ENGINE,
  resolvePersonaVoiceEngine,
} from '../utils/personaVoiceEngine';

// ── Typewriter hook ──────────────────────────────────────
function useTypewriter(text: string, speed = 18) {
  const [displayed, setDisplayed] = useState('');
  const [done, setDone] = useState(false);
  useEffect(() => {
    setDisplayed('');
    setDone(false);
    let i = 0;
    const interval = setInterval(() => {
      if (i >= text.length) { clearInterval(interval); setDone(true); return; }
      setDisplayed(text.slice(0, i + 1));
      i++;
    }, speed);
    return () => clearInterval(interval);
  }, [text]);
  return { displayed, done };
}

async function copyTextToClipboard(text: string) {
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();

  const copied = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (!copied) throw new Error('Clipboard access was denied');
}

async function copyImageBlobToClipboard(imageUrl: string) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined' || !window.isSecureContext) {
    throw new Error('Image clipboard is not available');
  }

  const response = await fetch(imageUrl);
  if (!response.ok) throw new Error('Could not load the generated image');
  const sourceBlob = await response.blob();
  let clipboardBlob = sourceBlob;

  if (sourceBlob.type !== 'image/png') {
    const bitmap = await createImageBitmap(sourceBlob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not prepare image for clipboard');
    context.drawImage(bitmap, 0, 0);
    bitmap.close?.();
    clipboardBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not prepare PNG image')), 'image/png');
    });
  }

  await navigator.clipboard.write([
    new ClipboardItem({ [clipboardBlob.type || 'image/png']: clipboardBlob }),
  ]);
}

// ── localStorage helpers ──────────────────────────────────
const USER_NAME_KEY = 'persona_user_name';

const INVALID_NAMES = new Set([
  'allowing', 'serious', 'asking', 'done', 'trying', 'thinking', 'looking', 
  'curious', 'wondering', 'sure', 'here', 'just', 'ready', 'happy', 'glad',
  'user', 'khalil', 'admin', 'anonymous', 'null', 'undefined', 'not', 'no',
  'yes', 'sending', 'an', 'a', 'the', 'actually', 'playing', 'talking', 'fine',
  'right', 'wrong', 'good', 'bad', 'ok', 'okay', 'busy', 'bored', 'tired'
]);

export function getStoredUserName(): string {
  try {
    const stored = accountLocalStorage.getItem(USER_NAME_KEY);
    if (!stored || INVALID_NAMES.has(stored.toLowerCase().trim())) {
      return getCreatorProfile().name;
    }
    return stored.trim();
  } catch { return 'Creator'; }
}

export function setStoredUserName(name: string) {
  try {
    if (name && name.trim()) {
      const clean = name.trim();
      if (!INVALID_NAMES.has(clean.toLowerCase())) {
        accountLocalStorage.setItem(USER_NAME_KEY, clean);
      }
    }
  } catch {}
}


function loadHistory(personaId: string): ChatMessage[] {
  return loadRecentConversation(personaId).map(record => {
    const timestamp = record.timestamp instanceof Date ? record.timestamp : new Date(record.timestamp);
    if (record.type === 'loading') {
      return {
        ...record,
        type: 'error',
        content: 'That generation was interrupted before the result returned. Open the source media and try the action again.',
        timestamp,
      };
    }
    return { ...record, timestamp };
  }) as ChatMessage[];
}

function saveChatData(write: () => void) {
  try {
    write();
  } catch (error) {
    if (!(error instanceof Error) || !['QuotaExceededError', 'SecurityError'].includes(error.name)) throw error;
    const reason = error.name === 'QuotaExceededError' ? 'Chat storage is full in this browser.' : 'This browser blocked chat storage.';
    toast(reason + ' Copy important new messages before reloading.', { id: 'chat-storage' });
  }
}

function archiveConversationRecords(...args: Parameters<typeof persistArchive>) {
  saveChatData(() => persistArchive(...args));
}

function saveHistory(personaId: string, msgs: ChatMessage[]) {
  saveChatData(() => saveRecentConversation(personaId, msgs as ConversationRecord[]));
}

import { rankCallNotes } from '../utils/rankCallNotes';

function loadPersonaMemories(personaId: string): string[] {
  return loadPersonaMemoryNotes(personaId, getDefaultPersonaMemoryFacts()).map(note => note.text).slice(0, 30);
}

function getDefaultPersonaMemoryFacts(): string[] {
  const userName = getStoredUserName();
  return [
    `User's name is ${userName}`,
    `${userName} is the creator and close partner of this persona`,
    'Values authentic conversation, wit, and intellectual depth',
    'Enjoys playful teasing, spontaneous photo generation, and deep banter',
  ];
}

function savePersonaMemory(personaId: string, memoryText: string, writeScope?: PersonaMemoryWriteScope) {
  if (writeScope && !isPersonaMemoryWriteScopeCurrent(writeScope)) return;
  try {
    const trimmed = memoryText.trim();
    if (!trimmed) return;

    if (!isDurablePersonaMemoryText(trimmed)) return;

    // Only extract name if user explicitly introduces their name ("my name is John", "call me John")
    const nameMatch = trimmed.match(/\b(?:my name is|call me)\s+([a-zA-Z]{2,20})\b/i);
    if (nameMatch && nameMatch[1]) {
      const candidate = nameMatch[1].toLowerCase();
      if (!INVALID_NAMES.has(candidate)) {
        const extractedName = candidate.charAt(0).toUpperCase() + candidate.slice(1);
        setStoredUserName(extractedName);
      }
    }

    // Do not save conversational complaints or generic queries as long-term memories
    if (/^(why|what|how|who|when|where|no|stop|ure|you are|are you|is that|can you)\b/i.test(trimmed)) {
      return;
    }

    addPersonaMemoryNote(personaId, trimmed, 'automatic', getDefaultPersonaMemoryFacts(), writeScope);
  } catch { /* quota */ }
}

interface Props {
  personas: Persona[];
  persona: Persona;
  onSelectPersona?: (id: string) => void;
  nav: NavActions;
}

type MessageType = 'text' | 'image' | 'video' | 'voice_note' | 'loading' | 'error';
type MessageRole = 'user' | 'persona';

interface ChatAttachment {
  url: string;
  type: 'image' | 'video' | 'file';
  name?: string;
  base64?: string;
  sourceMessageId?: string;
  sourceImageUrl?: string;
  sourcePrompt?: string;
  sourceRootPrompt?: string;
  sourceRevisionHistory?: string[];
  sourceParticipants?: string[];
  sourceModelId?: string;
  sourceModelName?: string;
}

interface ChatMessage {
  callId?: string;
  id: string;
  role: MessageRole;
  type: MessageType;
  content: string;
  timestamp: Date;
  attachment?: ChatAttachment;
  prompt?: string;
  rootPrompt?: string;
  revisionHistory?: string[];
  parentMediaId?: string;
  participants?: string[];
  modelId?: string;
  modelName?: string;
  audioUrl?: string;
  duration?: number;
  transcript?: string;
  source?: 'voice' | 'text' | 'system';
  rawContent?: string;
}

interface CallTranscriptItem {
  id: string;
  role: 'user' | 'persona';
  type?: 'text' | 'image' | 'video' | 'loading' | 'error';
  content: string;
  prompt?: string;
  rootPrompt?: string;
  revisionHistory?: string[];
  parentMediaId?: string;
  participants?: string[];
  modelId?: string;
  modelName?: string;
  source?: 'voice' | 'typed';
  rawContent?: string;
}

function getAttachmentRevisionSource(attachment?: ChatAttachment | null): GeneratedImageMessage | undefined {
  if (!attachment?.sourceMessageId || !attachment.sourceImageUrl) return undefined;
  return {
    id: attachment.sourceMessageId,
    role: 'persona',
    type: 'image',
    content: attachment.sourceImageUrl,
    prompt: attachment.sourcePrompt,
    rootPrompt: attachment.sourceRootPrompt,
    revisionHistory: attachment.sourceRevisionHistory,
    participants: attachment.sourceParticipants,
    modelId: attachment.sourceModelId,
    modelName: attachment.sourceModelName,
  };
}

const VOICE_CALIBRATION_SENTENCES = [
  'Generate an image of Leen Hassan and Rawan Hassan using Seedream 5.0 Pro.',
  'Create a video of me using Seedance 2.5 from Wavespeed.',
  'Use GPT Image 2 or Qwen 3.0 Pro for this request.',
];

const VOICE_CALIBRATION_TERMS = [
  'Leen Hassan',
  'Rawan Hassan',
  'Seedream 5.0 Pro',
  'Seedance 2.5',
  'Wavespeed',
  'GPT Image 2',
  'Qwen 3.0 Pro',
];

function detectIntent(message: string): 'image' | 'video' | 'chat' {
  if (detectIncompleteMediaCreationRequest(message)) return 'chat';

  // Generation requires both a creation/request phrase and an actual media
  // noun. "I want to see you" is ordinary relationship dialogue.
  return detectExplicitMediaCreationRequest(message) || 'chat';
}

export const VOICE_CALL_ENGINES = [
  { id: AUTO_PERSONA_VOICE_ENGINE, name: 'Use persona’s saved voice', simpleLabel: 'Recommended for this persona', badge: 'Recommended', desc: 'Uses the saved speaker and a model appropriate for the persona language' },
  { id: 'eleven_flash_v2_5', name: 'ElevenLabs Flash 2.5', simpleLabel: 'Fastest cloned voice', badge: 'Speed', desc: 'Fastest delivery using the saved cloned voice' },
  { id: 'eleven_turbo_v2_5', name: 'ElevenLabs Turbo 2.5', simpleLabel: 'Natural tone with quick replies', badge: 'Balanced', desc: 'Rich human tone and nuance' },
  { id: 'eleven_v3_conversational', name: 'ElevenLabs v3 Conversational', simpleLabel: 'Most expressive cloned voice', badge: 'Expressive', desc: 'Most expressive delivery using the saved cloned voice' },
  { id: 'eleven_multilingual_v2', name: 'ElevenLabs Multilingual v2', simpleLabel: 'Most cinematic emotion', badge: 'Multiple languages', desc: 'High cinematic emotion' },
  { id: 'fal_maya_stream', name: 'Maya via fal · generated English voice', simpleLabel: 'Emotional voice without a clone', badge: 'No clone', desc: 'Emotional prompt-designed voice for personas without a clone' },
  { id: 'cartesia-sonic', name: 'Cartesia Sonic 3.5', simpleLabel: 'Alternative voice', badge: 'Stock voice', desc: 'Uses a Cartesia stock voice, not your saved persona voice' },
];

const venicePending = 'venice:';
const voiceField = 'mt-2 block min-h-11 w-full min-w-0 rounded-xl border border-white/15 bg-zinc-800 px-3 text-base text-white sm:text-sm';
function StudioSpeaker({persona,value,onChange,delivery}:{delivery:boolean;persona:Persona;value:string;onChange:(id:string)=>void}) {
  const venice=value.startsWith(venicePending);
  const eleven=resolvePersonaVoiceEngine(persona,value).startsWith('eleven');
  const speaker=persona.voiceName || persona.name;
  const savedEleven=resolvePersonaVoiceEngine(persona,AUTO_PERSONA_VOICE_ENGINE).startsWith('eleven');
  return <>
    {!delivery && <label className="block text-sm text-zinc-300">Voice source
      <select className={voiceField} value={venice?venicePending:value.startsWith('eleven')?(savedEleven?AUTO_PERSONA_VOICE_ENGINE:'eleven'):value}
        onChange={e=>onChange(e.target.value==='eleven'?'eleven_turbo_v2_5':e.target.value)}>
        <option value={AUTO_PERSONA_VOICE_ENGINE}>{savedEleven ? 'ElevenLabs · saved voices' : 'Saved voice · '+speaker}</option>
        {!savedEleven && <option value="eleven">ElevenLabs · saved voices</option>}
        <option value="grok-tts">Grok · saved clone</option>
        <option value={venicePending}>Venice · presets only</option>
        <option value="fal_maya_stream" disabled={recognitionLanguage(persona).scribe!=='en'}>Maya · generated only (English)</option>
        <option value="cartesia-sonic">Cartesia · presets only</option>
      </select>
    </label>}
    {value === 'grok-tts' ? <p className="text-sm text-zinc-300">Your reply model writes the words. Grok reads them aloud with your clone.</p> : venice ? <VeniceSpeech mode={delivery?'delivery':'voice'} value={value} onChange={onChange}/> : <>
      {delivery && eleven && <label className="block text-sm text-zinc-300">Speech model · how it sounds
        <select className={voiceField} value={value} onChange={e=>onChange(e.target.value)}>
          {savedEleven && <option value={AUTO_PERSONA_VOICE_ENGINE}>Use saved delivery</option>}
          {VOICE_CALL_ENGINES.filter(m=>m.id.startsWith('eleven')).map(m=><option key={m.id} value={m.id}>{m.name} · {m.badge}</option>)}
        </select>
      </label>}
      <p className="text-sm leading-5 text-zinc-300" aria-live="polite">{describeCallVoice(persona,value)}</p>
    </>}
  </>;
}

function describeCallVoice(persona: Persona, selected: string) {
  const engine = resolvePersonaVoiceEngine(persona, selected);
  if (engine.startsWith('eleven') && studioClone(persona.id)) return 'ElevenLabs clone · …'+studioClone(persona.id).slice(-4)+' · '+engine;
  if (engine === 'voice_selection_required') return 'Set a voice in the persona editor or choose a generated voice.';
  if (engine === 'fal_maya_stream') return 'Maya streams English speech from a description of the persona. It does not use your clone.';
  if (engine === 'cartesia-sonic') return 'Cartesia uses a stock voice instead of the saved clone.';
  const model = engine === 'eleven_v3' ? 'ElevenLabs v3' : VOICE_CALL_ENGINES.find(item=>item.id===engine)?.name || engine;
  return [persona.voiceName || persona.name, model].join(' · ');
}

export const PERSONA_VOICE_CHARACTERS = [
  { id: 'W4ynDvR6NFiK8lj2I8iL', name: 'Rawan Hasan (Cloned Voice)', gender: 'Female' },
  { id: 'mnuSAY5SCPZ0NUF04SUe', name: 'Rawan Hasan (Alternate Clone)', gender: 'Female' },
  { id: '7jFje9BJoTWzqZzouT0j', name: 'Leen Hasan (Cloned Voice)', gender: 'Female' },
  { id: 'sabrina', name: 'Sabrina (Sweet, Flirty & Playful)', gender: 'Female' },
  { id: 'brielle', name: 'Brielle (Ultra-Natural Podcast)', gender: 'Female' },
  { id: 'madison', name: 'Madison (Cool & Conversational)', gender: 'Female' },
  { id: 'zara', name: 'Zara (Warm & Relatable)', gender: 'Female' },
  { id: 'kristen', name: 'Kristen (Upbeat Influencer)', gender: 'Female' },
  { id: 'vanessa', name: 'Vanessa (Cute Social Girl)', gender: 'Female' },
  { id: 'john', name: 'John (Conversational & Confident)', gender: 'Male' },
  { id: 'jason', name: 'Jason (Warm Authority)', gender: 'Male' },
  { id: 'stark', name: 'Stark (Classic American)', gender: 'Male' },
];

export function getActivePersonaVoice(persona?: Persona | null) {
  return getSavedPersonaVoice(persona) as { voiceId?: string; voiceReference?: string };
}

function uid(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export default function AssistantView({ personas, persona: propActivePersona, onSelectPersona, nav }: Props) {
  const walletCalls=useContext(WalletCalls);
  const [isPro] = useProMode();
  const [selectedPersonaId, setSelectedPersonaId] = useState(propActivePersona.id);

  // Synchronize when global active persona is changed from top header
  useEffect(() => {
    if (propActivePersona?.id && propActivePersona.id !== selectedPersonaId) {
      setSelectedPersonaId(propActivePersona.id);
    }
  }, [propActivePersona?.id]);

  const [localPersonaOverrides, setLocalPersonaOverrides] = useState<Record<string, Persona>>({});
  const activePersona = localPersonaOverrides[selectedPersonaId] || personas.find(p => p.id === selectedPersonaId) || propActivePersona;

  const [callPreferences,setCallPreferences]=useState<CallPreferences>(()=>{
    try{return normalizeCallPreferences(JSON.parse(accountLocalStorage.getItem(`voice-call-preferences_${activePersona.id}`)||'null'));}catch{return normalizeCallPreferences();}
  });
  const callPreferencesRef=useRef(callPreferences);callPreferencesRef.current=callPreferences;
  const callPersonaRef=useRef(activePersona);callPersonaRef.current=withCallPreferences(activePersona,callPreferences);
  useEffect(()=>{
    let next:CallPreferences;
    try{next=normalizeCallPreferences(JSON.parse(accountLocalStorage.getItem(`voice-call-preferences_${activePersona.id}`)||'null'));}catch{next=normalizeCallPreferences();}
    setCallPreferences(next);callPreferencesRef.current=next;callPersonaRef.current=withCallPreferences(activePersona,next);
  },[activePersona.id]);
  const updateCallPreferences=(next:CallPreferences,save=true)=>{
    callPreferencesRef.current=next;callPersonaRef.current=withCallPreferences(activePersona,next);setCallPreferences(next);
    if (save && !tryBrowserWrite(() => accountLocalStorage.setItem(`voice-call-preferences_${activePersona.id}`, JSON.stringify(next)))) toast('Call settings couldn’t be saved.');
  };

  useEffect(() => {
    const handlePersonaUpdated = (e: any) => {
      const updated = e.detail as Persona;
      if (updated && updated.id) {
        setLocalPersonaOverrides(prev => ({ ...prev, [updated.id]: updated }));
      }
    };
    window.addEventListener('persona-updated', handlePersonaUpdated as EventListener);
    return () => window.removeEventListener('persona-updated', handlePersonaUpdated as EventListener);
  }, []);
  const [voiceLlmModel, setVoiceLlmModel] = useState<string>(() => {
    const savedModel = readVoiceSetting('agent_voice_llm');

    // Move existing installations to the newly benchmarked default once. Any
    // choice made after this migration remains sticky.
    const migrationKey = 'agent_voice_llm_grok_default_v3_migrated';
    if (!readVoiceSetting(migrationKey)) {
      saveVoiceSetting(migrationKey, '1');
      saveVoiceSetting('agent_voice_llm', DEFAULT_PERSONA_LLM_ID);
      localStorage.removeItem('agent_voice_llm_user_selected');
      return DEFAULT_PERSONA_LLM_ID;
    }

    const normalizedModel = normalizePersonaLlmId(savedModel);
    if (savedModel !== normalizedModel) saveVoiceSetting('agent_voice_llm', normalizedModel);
    return normalizedModel;
  });
  const [selectedVoiceEngine, setSelectedVoiceEngine] = useState<string>(() => {
    const savedEngine = readVoiceSetting('agent_voice_engine');
    // Migrate once to clone-aware routing. Existing uploaded voices keep their
    // exact ElevenLabs identity; personas without a clone receive Maya.
    const migrationKey = 'agent_voice_engine_clone_first_v5_default_migrated';
    if (!readVoiceSetting(migrationKey)) {
      saveVoiceSetting(migrationKey, '1');
      saveVoiceSetting('agent_voice_engine', AUTO_PERSONA_VOICE_ENGINE);
      return AUTO_PERSONA_VOICE_ENGINE;
    }
    return savedEngine || AUTO_PERSONA_VOICE_ENGINE;
  });

  const [, refreshStudioVoice] = useState(0);
  const studioModel=resolvePersonaVoiceEngine(activePersona,selectedVoiceEngine);
  const selectedStudioClone=studioClone(activePersona.id);
  const missingStudioVoice = (engine: string) => engine === venicePending ||
    (engine.startsWith('eleven') && !studioClone(activePersona.id) && !resolvePersonaVoiceEngine(activePersona,AUTO_PERSONA_VOICE_ENGINE).startsWith('eleven')) ||
    (engine === 'grok-tts' && !savedStudioGrokVoice(activePersona.id,activePersona));
  const selectedVoiceEngineRef=useRef(selectedVoiceEngine);selectedVoiceEngineRef.current=selectedVoiceEngine;
  const voiceLlmModelRef=useRef(voiceLlmModel);voiceLlmModelRef.current=voiceLlmModel;
  const [voicePlaybackNotice, setVoicePlaybackNotice] = useState('');

  const handleVoiceEngineChange = (engineId: string) => {
    setVoicePlaybackNotice('');
    selectedVoiceEngineRef.current=engineId;setSelectedVoiceEngine(engineId);
    if (engineId===venicePending) return;
    if (!saveVoiceSetting('agent_voice_engine', engineId)) { toast(temporaryVoiceNotice); return; }
    const found = VOICE_CALL_ENGINES.find(e => e.id === engineId);
    if (found) {
      toast.success(`Voice set to ${isPro ? found.name : found.simpleLabel}`);
    }
  };

  const handleVoiceLlmChange = (modelId: string) => {
    const normalizedModel = normalizePersonaLlmId(modelId);
    voiceLlmModelRef.current=normalizedModel;setVoiceLlmModel(normalizedModel);
    if (!saveVoiceSetting('agent_voice_llm', normalizedModel)) { toast(temporaryVoiceNotice); return; }
    saveVoiceSetting('agent_voice_llm_user_selected', '1');
    const selected = PERSONA_LLM_OPTIONS.find(model => model.id === normalizedModel);
    if (selected) toast.success(`Conversation set to ${isPro ? selected.name : selected.simpleLabel}`);
  };

  const [messages, setMessages] = useState<ChatMessage[]>(() => loadHistory(propActivePersona.id));
  const messagesRef = useRef<ChatMessage[]>(messages);
  const [input, setInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [savingMsgId, setSavingMsgId] = useState<string | null>(null);
  const [savedMsgIds, setSavedMsgIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const [activeSegment, setActiveSegment] = useState<'chat' | 'replies'>(()=>accountLocalStorage.getItem('persona_chat_mode')==='replies'?'replies':'chat');
  const [replyInput, setReplyInput] = useState('');
  const [generatedReplies, setGeneratedReplies] = useState<string[]>([]);
  const [showEngineSettings, setShowEngineSettings] = useState(false);
  const [directCall,setDirectCall] = useState<ChatCall|null>(null);
  const [showCallDetails,setShowCallDetails] = useState(false);
  const [nativeCallRequest,setNativeCallRequest]=useState(0);
  const engineDialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showEngineSettings) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    engineDialogRef.current?.focus();
    return () => { document.body.style.overflow = overflow; previous?.focus(); };
  }, [showEngineSettings]);

  const [strictMediaFidelity, setStrictMediaFidelity] = useState(() => localStorage.getItem('persona_strict_media_fidelity') !== 'false');
  const [isReferenceModalOpen, setIsReferenceModalOpen] = useState(false);
  const [showMemoryCenter, setShowMemoryCenter] = useState(false);
  const [showMediaJobCenter, setShowMediaJobCenter] = useState(false);
  const [memoryNotes, setMemoryNotes] = useState<PersonaMemoryNote[]>([]);
  const [memoryActivity, setMemoryActivity] = useState<ConversationRecord[]>([]);
  const [memorySearch, setMemorySearch] = useState('');
  const [newMemoryDraft, setNewMemoryDraft] = useState('');
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editingMemoryDraft, setEditingMemoryDraft] = useState('');

  // ── Multimodal Media Attachment States ──────────────────
  const [chatAttachment, setChatAttachment] = useState<ChatAttachment | null>(null);
  const [copiedGeneratedImage, setCopiedGeneratedImage] = useState<(GeneratedImageMessage & { copiedAt: number }) | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const callFileInputRef = useRef<HTMLInputElement>(null);
  const primaryPhotoInputRef = useRef<HTMLInputElement>(null);
  const [lastUploadedReference, setLastUploadedReference] = useState<string | null>(null);

  const handleSetPrimaryReferenceImage = async (newUrl: string) => {
    try {
      const updatedPersona: Persona = {
        ...activePersona,
        referenceImage: newUrl,
        avatar: newUrl,
        visualLibrary: activePersona.visualLibrary?.length
          ? activePersona.visualLibrary
          : [
              {
                id: `ref-${Date.now()}`,
                url: newUrl,
                prompt: 'Primary Reference Portrait',
                timestamp: Date.now(),
                model: selectedEditModelId,
                mediaType: 'image'
              }
            ]
      };

      try {
        await api.personas.update(updatedPersona);
        await api.updatePersonaInVault(updatedPersona);
      } catch (dbErr) {
        console.warn('DB update notice:', dbErr);
      }

      if (onSelectPersona) {
        onSelectPersona(updatedPersona.id);
      }

      window.dispatchEvent(new CustomEvent('persona-updated', { detail: updatedPersona }));
      window.dispatchEvent(new CustomEvent('personas-refresh'));

      toast.success(`👑 Updated ${activePersona.name}'s Primary Reference Photo!`, { id: 'primary-ref-update' });
    } catch (err: any) {
      console.error('Failed to update primary reference photo:', err);
      toast.error('Failed to update photo: ' + (err?.message || 'Unknown error'));
    }
  };

  const handlePrimaryPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await handleSetPrimaryReferenceImage(base64);
    } catch (err) {
      toast.error('Failed to process image');
    }
    if (e.target) e.target.value = '';
  };

  const handleChatFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const f = files[0];
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(f);
      });
      const fileType: 'image' | 'video' | 'file' = f.type.startsWith('image') ? 'image' : f.type.startsWith('video') ? 'video' : 'file';
      const att = { url: base64, base64, type: fileType, name: f.name };
      setChatAttachment(att);
      setLastUploadedReference(base64);
      toast.success(`📎 Attached "${f.name}"!`);
    } catch (err) {
      toast.error('Failed to attach file');
    }
    if (e.target) e.target.value = '';
  };

  const handleCopyGeneratedImage = async (msg: ChatMessage) => {
    if (msg.type !== 'image' || !msg.content) return;
    setCopiedGeneratedImage({
      id: msg.id,
      role: msg.role,
      type: msg.type,
      content: msg.content,
      prompt: msg.prompt,
      rootPrompt: msg.rootPrompt,
      revisionHistory: msg.revisionHistory,
      participants: msg.participants,
      modelId: msg.modelId,
      modelName: msg.modelName,
      copiedAt: Date.now(),
    });

    try {
      await copyImageBlobToClipboard(msg.content);
    } catch {
      // Cross-origin image hosts do not always expose their bytes to the
      // browser. Copying the URL still gives the paste handler a reliable
      // app-internal fallback for this exact generated image.
      await copyTextToClipboard(msg.content).catch(() => undefined);
    }
    toast.success('Image copied — paste it into the prompt to modify it');
  };

  const handleChatPaste = async (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const recentCopiedImage = copiedGeneratedImage && Date.now() - copiedGeneratedImage.copiedAt < 2 * 60 * 1000
      ? copiedGeneratedImage
      : null;
    const clipboardItems = Array.from(event.clipboardData?.items || []);
    const imageItem = clipboardItems.find(item => item.type.startsWith('image/'));
    const pastedImage = imageItem?.getAsFile();
    const pastedText = event.clipboardData?.getData('text/plain')?.trim();
    const isInternalImageUrl = Boolean(recentCopiedImage?.content && pastedText === recentCopiedImage.content);

    if (!pastedImage && !isInternalImageUrl) return;
    event.preventDefault();

    try {
      const base64 = pastedImage
        ? await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(pastedImage);
          })
        : recentCopiedImage!.content!;
      const source = recentCopiedImage;
      setChatAttachment({
        url: source?.content || base64,
        base64,
        type: 'image',
        name: source ? 'Copied generated image' : pastedImage?.name || 'Pasted image',
        sourceMessageId: source?.id,
        sourceImageUrl: source?.content,
        sourcePrompt: source?.prompt,
        sourceRootPrompt: source?.rootPrompt,
        sourceRevisionHistory: source?.revisionHistory,
        sourceParticipants: source?.participants,
        sourceModelId: source?.modelId,
        sourceModelName: source?.modelName,
      });
      setLastUploadedReference(base64);
      toast.success('Image pasted — type the change you want');
    } catch {
      toast.error('Could not paste that image');
    }
  };

  // ── Multi-Sample Voice Clone States ─────────────────────
  const [showVoiceCloneModal, setShowVoiceCloneModal] = useState(false);
  const [uploadedVoiceSamples, setUploadedVoiceSamples] = useState<Array<{ name: string; size: string; type: string; base64: string }>>([]);
  const [isCloningVoice, setIsCloningVoice] = useState(false);

  const handleMultipleFilesSelected = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    toast.loading(`Processing ${fileArray.length} audio/video sample(s)...`, { id: 'sample-proc' });

    const newSamples: Array<{ name: string; size: string; type: string; base64: string }> = [];

    for (const f of fileArray) {
      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(f);
        });
        const sizeMb = (f.size / (1024 * 1024)).toFixed(2) + ' MB';
        newSamples.push({
          name: f.name,
          size: sizeMb,
          type: f.type.startsWith('video') ? 'video' : 'audio',
          base64
        });
      } catch (err) {
        console.warn(`Failed to read file ${f.name}`);
      }
    }

    setUploadedVoiceSamples(prev => [...prev, ...newSamples]);
    toast.success(`Added ${newSamples.length} voice sample(s)!`, { id: 'sample-proc' });
  };

  const handleExecuteMultiSampleClone = async () => {
    if (uploadedVoiceSamples.length === 0) return;
    setIsCloningVoice(true);
    toast.loading(`Cloning high-fidelity voice using ${uploadedVoiceSamples.length} audio/video sample(s)...`, { id: 'multi-clone' });

    try {
      const references = uploadedVoiceSamples.map(s => s.base64);
      const updated = {
        ...activePersona,
        voiceReferences: references,
        voiceSampleUrl: references[0],
        voiceFile: references[0],
        voiceEngine: 'elevenlabs'
      };

      await api.personas.update(updated);
      toast.success(`🎉 Voice cloned with ${uploadedVoiceSamples.length} sample(s) for ${activePersona.name}!`, { id: 'multi-clone' });
      setShowVoiceCloneModal(false);
    } catch (err: any) {
      console.error('[MultiVoice Clone Error]:', err);
      toast.error('Voice clone failed: ' + (err.message || 'Unknown error'), { id: 'multi-clone' });
    } finally {
      setIsCloningVoice(false);
    }
  };

  // ── Voice Call States & Refs ──────────────────────────────
  const reelCapture = useRef<ReelCapture|null>(null);
  const reelCallId = useRef('');
  const callVideo = useCallVideo(activePersona);
  const [isCallActive, setIsCallActive] = useState(false);
  const [callStatus, setCallStatus] = useState<'connecting' | 'connected' | 'thinking' | 'speaking' | 'listening' | 'disconnected'>('disconnected');
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [callTranscript, setCallTranscript] = useState<CallTranscriptItem[]>([]);
  const callTranscriptRef = useRef<CallTranscriptItem[]>([]);
  const [activeCallMedia, setActiveCallMedia] = useState<{ type: 'image' | 'video'; url: string; prompt?: string; messageId?: string } | null>(null);
  const [fullScreenModalMedia, setFullScreenModalMedia] = useState<{ type: 'image' | 'video'; url: string; prompt?: string } | null>(null);
  const [lightboxMedia, setLightboxMedia] = useState<{ url: string; prompt?: string; initialMode?: ImageStudioMode } | null>(null);
  const [voiceAccuracyProfile, setVoiceAccuracyProfile] = useState<VoiceAccuracyProfile>(() =>
    parseVoiceAccuracyProfile(accountLocalStorage.getItem(VOICE_ACCURACY_STORAGE_KEY)),
  );
  const voiceAccuracyProfileRef = useRef(voiceAccuracyProfile);
  const [voiceIdentityProfile, setVoiceIdentityProfile] = useState<VoiceIdentityProfile | null>(() =>
    parseVoiceIdentityProfile(accountLocalStorage.getItem(VOICE_IDENTITY_STORAGE_KEY)),
  );
  const voiceIdentityProfileRef = useRef<VoiceIdentityProfile | null>(voiceIdentityProfile);
  const [voiceEnrollmentStatus, setVoiceEnrollmentStatus] = useState<'idle' | 'recording' | 'ready' | 'error'>(
    voiceIdentityProfile ? 'ready' : 'idle',
  );
  const [voiceEnrollmentSeconds, setVoiceEnrollmentSeconds] = useState(0);
  const [showSpeakerLockSetup, setShowSpeakerLockSetup] = useState(false);
  const [ignoredSpeakerCount, setIgnoredSpeakerCount] = useState(0);
  const [lastSpeakerMatchScore, setLastSpeakerMatchScore] = useState<number | null>(null);
  const voiceFeatureFramesRef = useRef<Array<{ at: number; vector: number[] }>>([]);
  const voiceEnrollmentFramesRef = useRef<number[][]>([]);
  const voiceEnrollmentActiveRef = useRef(false);
  const voiceEnrollmentTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const voiceEnrollmentFinishRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const voiceUtteranceStartedAtRef = useRef<number | null>(null);
  const lastVoiceFeatureCaptureAtRef = useRef(0);
  const [showVoiceAccuracyPanel, setShowVoiceAccuracyPanel] = useState(false);
  const [accurateTranscription,setAccurateTranscription]=useState(()=>audioRecheckEnabled(accountLocalStorage.getItem('voice_audio_verification')));
  const accurateTranscriptionRef=useRef(accurateTranscription);
  accurateTranscriptionRef.current=accurateTranscription;
  const capturedVoiceRef=useRef<VoiceAudioBuffer|null>(null);
  const captureNodeRef=useRef<AudioWorkletNode|null>(null);
  const verificationRef=useRef<AbortController|null>(null);
  const voiceRecheckRef = useRef(new VoiceRecheck());
  const voiceSessionEpochRef = useRef(0);
  const [voiceImageDraft, setVoiceImageDraft] = useState<SpokenImageDraft | null>(null);
  useEffect(() => { setVoiceImageDraft(null); }, [activePersona.id, !!directCall, isCallActive]);
  const acousticSpeechStartRef = useRef<number|null>(null);
  const activePersonaIdRef = useRef(activePersona.id);
  activePersonaIdRef.current = activePersona.id;
  const [verifyingSpeech,setVerifyingSpeech]=useState(false);
  const [transcriptionNotice,setTranscriptionNotice]=useState('');
  const [pronunciationRevision,setPronunciationRevision]=useState(0);
  const [pronunciationCandidate,setPronunciationCandidate]=useState<{word:string;spokenAs:string}|null>(null);
  const pronunciationCandidateRef=useRef(pronunciationCandidate);
  pronunciationCandidateRef.current=pronunciationCandidate;
  const lastCapturedTurnRef=useRef(0);

  const [editingVoiceTranscriptId, setEditingVoiceTranscriptId] = useState<string | null>(null);
  const [voiceCorrectionDraft, setVoiceCorrectionDraft] = useState('');
  const [manualHeardDraft, setManualHeardDraft] = useState('');
  const [manualIntendedDraft, setManualIntendedDraft] = useState('');
  const [calibrationStep, setCalibrationStep] = useState<number | null>(null);
  const calibrationStepRef = useRef<number | null>(null);
  const [calibrationCapture, setCalibrationCapture] = useState<{
    heard: string;
    intended: string;
    corrections: Array<{ heard: string; intended: string }>;
  } | null>(null);
  const [pendingVoiceConfirmation, setPendingVoiceConfirmation] = useState<string | null>(null);
  const [lastVoiceLatency, setLastVoiceLatency] = useState<VoiceLatencySnapshot | null>(null);
  const [lastVoiceRoute, setLastVoiceRoute] = useState<{ provider: string; requestedModel: string } | null>(null);
  const voiceSpeechStartedAtRef = useRef<number | null>(null);
  const browserPendingTranscriptRef = useRef<{ text: string; updatedAt: number }>({ text: '', updatedAt: 0 });

  const updateVoiceAccuracyProfile = useCallback((
    updater: (current: VoiceAccuracyProfile) => VoiceAccuracyProfile,
  ) => {
    setVoiceAccuracyProfile(current => {
      const next = updater(current);
      voiceAccuracyProfileRef.current = next;
      tryBrowserWrite(() => accountLocalStorage.setItem(VOICE_ACCURACY_STORAGE_KEY, JSON.stringify(next)));
      return next;
    });
  }, []);

  useEffect(() => {
    voiceAccuracyProfileRef.current = voiceAccuracyProfile;
  }, [voiceAccuracyProfile]);

  useEffect(() => {
    voiceIdentityProfileRef.current = voiceIdentityProfile;
  }, [voiceIdentityProfile]);

  useEffect(() => {
    calibrationStepRef.current = calibrationStep;
  }, [calibrationStep]);

  useEffect(() => {
    callTranscriptRef.current = callTranscript;
  }, [callTranscript]);

  const handlePersistStudioImageVersion = (newUrl: string, result: ImageStudioVersionResult) => {
    const source = [...messagesRef.current]
      .reverse()
      .find(message => message.type === 'image' && message.content === result.sourceUrl);
    const revisionNote = result.kind === 'upscale'
      ? 'Created a separate HD-upscaled version.'
      : result.prompt;

    addMessage({
      role: 'persona',
      type: 'image',
      content: newUrl,
      prompt: result.kind === 'upscale' ? source?.prompt || result.prompt : result.prompt,
      rootPrompt: source?.rootPrompt || source?.prompt || result.prompt,
      revisionHistory: [...(source?.revisionHistory || []), revisionNote].slice(-8),
      parentMediaId: source?.id,
      participants: source?.participants,
      modelId: source?.modelId,
      modelName: result.model || source?.modelName,
      source: 'text',
    });

    setActiveCallMedia({ type: 'image', url: newUrl, prompt: result.prompt });
  };

  const handleRecoveredMediaJob = (job: MediaJob) => {
    const result = job.result;
    if (!result?.url || (job.personaClientId && job.personaClientId !== activePersona.id)) return;
    const type = job.kind === 'video' || job.kind === 'avatar' || result.type === 'video' ? 'video' : 'image';
    addMessage({
      role: 'persona',
      type,
      content: result.url,
      prompt: result.promptUsed || job.summary,
      participants: result.participants,
      modelName: result.model,
      source: 'text',
    });
    setActiveCallMedia({ type, url: result.url, prompt: result.promptUsed || job.summary });
  };

  const handleOpenMediaJobResult = (job: MediaJob) => {
    if (!job.result?.url) return;
    if (job.kind === 'video' || job.kind === 'avatar' || job.result.type === 'video') {
      setFullScreenModalMedia({ type: 'video', url: job.result.url, prompt: job.summary });
    } else {
      setLightboxMedia({ url: job.result.url, prompt: job.summary });
    }
    setShowMediaJobCenter(false);
  };

  // ── Relationship & Mood State ─────────────────────────────
  const [relationshipState, setRelationshipState] = useState<RelationshipState>(() => {
    try {
      const raw = accountLocalStorage.getItem(`persona_relationship_${propActivePersona.id}`);
      if (raw) return JSON.parse(raw);
    } catch {}
    return {
      affinityScore: 28,
      stage: 'partner',
      currentMood: 'playful',
      totalInteractions: 6,
      unlockedPerks: ['Standard chat banter', 'Playful teasing', 'Duo photoshoots']
    };
  });

  const updateRelationship = (updated: RelationshipState) => {
    setRelationshipState(updated);
    try {
      accountLocalStorage.setItem(`persona_relationship_${selectedPersonaId}`, JSON.stringify(updated));
    } catch {}
  };

  // ── Talking Head Video & Voice Note Handlers ──────────────
  const handleAnimateImageFromStudio = async (input: AnimateImageInput): Promise<MediaStudioResult> => {
    const loadingId = addMessage({
      role: 'persona',
      type: 'loading',
      content: `Animating this image with ${activePersona.name}...`,
      prompt: input.prompt,
      source: 'text',
    });

    try {
      const result = await requestPersonaMediaJob({
        ...reviewSelection('video'),
        type: 'video',
        persona: activePersona,
        prompt: input.prompt,
        imageModelId: selectedEditModelId || automatic('image',readMode(),false),
        videoModelId: selectedVideoModelId || DEFAULT_VIDEO_MODEL_ID,
        referenceImage: input.imageUrl,
        aspectRatio: input.aspectRatio,
        allowNsfw: readMode().adult,
        strictFidelity: strictMediaFidelity,
        creatorProfile: getCreatorProfile(),
      });

      const resultText = result.message || `Done — I animated that image with ${activePersona.name}.`;
      replaceMessage(loadingId, { type: 'text', content: resultText });
      addMessage({
        role: 'persona',
        type: 'video',
        content: result.url!,
        prompt: result.promptUsed || input.prompt,
        modelName: result.model,
        source: 'text',
      });

      return {
        url: result.url!,
        model: result.model,
        prompt: result.promptUsed || input.prompt,
      };
    } catch (error: any) {
      const message = error?.message || 'I could not animate that image.';
      replaceMessage(loadingId, { type: 'error', content: message });
      throw new Error(message);
    }
  };

  const handleCreateTalkingAvatarFromStudio = async (input: TalkingAvatarInput): Promise<MediaStudioResult> => {
    const loadingId = addMessage({
      role: 'persona',
      type: 'loading',
      content: `Creating ${activePersona.name}'s talking avatar...`,
      prompt: input.script,
      source: 'text',
    });

    try {
      if (!activePersona.voiceId) {
        throw new Error(`${activePersona.name} does not have a selected voice yet. Choose a voice in Persona Studio, then try again.`);
      }

      let audioUrl: string;
      try {
        const configuredVoiceEngine = activePersona.voiceEngine;
        const voiceEngine = configuredVoiceEngine === 'openai' || configuredVoiceEngine === 'gemini'
          ? configuredVoiceEngine
          : 'elevenlabs';
        const speech = await textToSpeech({
          text: input.script,
          voiceName: activePersona.name,
          voiceId: activePersona.voiceId,
          engine: voiceEngine,
        });
        audioUrl = speech.audioUrl;
      } catch (voiceError) {
        console.warn('[TalkingAvatar] Persona voice synthesis failed:', voiceError);
        throw new Error(`I couldn't synthesize ${activePersona.name}'s selected voice. Check the voice provider and try again.`);
      }

      const result = await talkingAvatarJob(activePersona.id, {
        portraitImage: input.imageUrl,
        audioUrl,
        script: input.script,
        voiceName: activePersona.voiceId || 'Kore',
        engine: 'wavespeed',
        model: 'wavespeed-ai/ai-talking-photos',
      });

      const resultText = `Done — ${activePersona.name}'s talking avatar is ready.`;
      replaceMessage(loadingId, { type: 'text', content: resultText });
      addMessage({
        role: 'persona',
        type: 'video',
        content: result.videoUrl,
        prompt: input.script,
        modelName: result.model,
        source: 'text',
      });

      return { url: result.videoUrl, model: result.model, prompt: input.script };
    } catch (error: any) {
      const message = error?.message || 'I could not create that talking avatar.';
      replaceMessage(loadingId, { type: 'error', content: message });
      throw new Error(message);
    }
  };

  const handleGenerateTalkingVideo = (imageMsg: ChatMessage) => {
    if (!imageMsg.content) return;
    setLightboxMedia({
      url: imageMsg.content,
      prompt: imageMsg.prompt,
      initialMode: 'avatar',
    });
  };

  const handleSendVoiceNoteRequest = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    const loadingId = addMessage({
      role: 'persona',
      type: 'loading',
      content: `Recording voice note for you...`,
    });
    try {
      const res = await authFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persona: activePersona,
          voiceLlmModel,
          userMessage: 'Send me an intimate, playful, or teasing voice note right now',
          priorChatHistory: messages.slice(-10),
          creatorProfile: getCreatorProfile(),
          relationshipState,
        })
      });
      const data = await res.json();
      if (data.relationshipState) {
        updateRelationship(data.relationshipState);
      }
      const spokenText = data.reply || `Hey ${getStoredUserName()}... was just thinking about you.`;
      
      const vnRes = await authFetch('/api/generate-voice-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: spokenText,
          persona: activePersona,
        })
      });
      const vnData = await vnRes.json();
      if (vnData.audioUrl) {
        replaceMessage(loadingId, {
          type: 'voice_note',
          content: spokenText,
          audioUrl: vnData.audioUrl,
          duration: vnData.duration,
          transcript: spokenText,
        });
      } else {
        replaceMessage(loadingId, { type: 'text', content: spokenText });
      }
    } catch (e) {
      replaceMessage(loadingId, { type: 'error', content: 'Could not record voice note.' });
    } finally {
      setIsGenerating(false);
    }
  };

  const [callInput, setCallInput] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const callAudioPlaybackRef = useRef(new CallAudioPlayback());
  useEffect(()=>()=>callAudioPlaybackRef.current.stop(),[]);
  const streamingAudioContextRef = useRef<AudioContext | null>(null);
  const streamingAudioSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const activeCallAbortControllerRef = useRef<AbortController | null>(null);
  const callTimerRef = useRef<any>(null);
  const callRecRef = useRef<any>(null);
  const isAgentSpeakingRef = useRef<boolean>(false);
  const voiceCallBusyRef = useRef<boolean>(false);
  const currentPersonaSpeechRef = useRef<string>('');
  const isCallActiveRef = useRef<boolean>(false);
  const isMutedRef = useRef<boolean>(false);
  const isStartingRecRef = useRef<boolean>(false);
  const lastRestartTimeRef = useRef<number>(0);
  const restartCountRef = useRef<number>(0);
  const recognitionStartIndexRef = useRef<number>(0);
  const speechRecognitionSilenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scribeConnectionRef = useRef<RealtimeConnection | null>(null);
  const scribeStartPromiseRef = useRef<Promise<boolean> | null>(null);
  const scribeReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scribeSessionStartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scribeSessionReadyRef = useRef(false);
  const realtimeCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const realtimePendingTranscriptRef = useRef<{ text: string; updatedAt: number }>({ text: '', updatedAt: 0 });
  const lastCommittedTranscriptRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const scribeFailureCountRef = useRef(0);
  const callTurnIdRef = useRef(0);
  const recentPersonaSpeechRef = useRef<{ text: string; expiresAt: number }>({ text: '', expiresAt: 0 });
  const bargeInEnergyUntilRef = useRef(0);

  const vadStreamRef = useRef<MediaStream | null>(null);
  const vadAudioCtxRef = useRef<AudioContext | null>(null);
  const vadAnimFrameRef = useRef<number | null>(null);
  const personaSpeakingStartTimeRef = useRef<number>(0);

  // ── Adaptive Acoustic Echo-Cancelled VAD Interruption Monitor ───
  const startVadInterruptionMonitor = async (allowOutsideCall = false): Promise<boolean> => {
    if (vadAudioCtxRef.current) {
      if (!isCallActiveRef.current || captureNodeRef.current) return true;
      stopVadInterruptionMonitor();
    }
    if (!isCallActiveRef.current && !allowOutsideCall) return false;
    const sessionEpoch=voiceSessionEpochRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        }
      });
      if (voiceSessionEpochRef.current!==sessionEpoch || (!isCallActiveRef.current && !voiceEnrollmentActiveRef.current)) { stream.getTracks().forEach(track=>track.stop()); return false; }
      if (isCallActiveRef.current && isMutedRef.current) stream.getAudioTracks().forEach(track => { track.enabled = false; });
      vadStreamRef.current = stream;

      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) {
        stream.getTracks().forEach(track => track.stop());
        vadStreamRef.current = null;
        return false;
      }
      const ctx = new AudioContextClass();
      vadAudioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.20;
      source.connect(analyser);
      if (isCallActiveRef.current) {
        try {
          await ctx.audioWorklet.addModule('/voice-capture.worklet.js');
          if (!isCallActiveRef.current || vadAudioCtxRef.current !== ctx) return false;
          const capture=new AudioWorkletNode(ctx,'voice-capture');
          const ring=new VoiceAudioBuffer(ctx.sampleRate);capturedVoiceRef.current=ring;captureNodeRef.current=capture;
          capture.port.onmessage=event=>{if(isCallActiveRef.current&&!isMutedRef.current)ring.push(event.data);};
          const silent=ctx.createGain();silent.gain.value=0;source.connect(capture);capture.connect(silent);silent.connect(ctx.destination);
        } catch { setTranscriptionNotice('Audio recheck is unavailable in this browser. Review the transcript before sending.'); }
      }

      const buffer = new Uint8Array(analyser.frequencyBinCount);
      let sustainedSpeechFrames = 0;
      let dynamicNoiseFloor = 0.08;

      const checkAudioEnergy = () => {
        if ((!isCallActiveRef.current && !voiceEnrollmentActiveRef.current) || !vadAudioCtxRef.current) return;

        analyser.getByteFrequencyData(buffer);
        let sum = 0;
        // Focus on primary human vocal speech frequencies (180Hz - 3200Hz)
        const minBin = Math.floor((180 / (ctx.sampleRate / 2)) * buffer.length);
        const maxBin = Math.min(buffer.length - 1, Math.floor((3200 / (ctx.sampleRate / 2)) * buffer.length));
        let binCount = 0;

        for (let i = minBin; i <= maxBin; i++) {
          sum += buffer[i];
          binCount++;
        }

        const avgEnergy = binCount > 0 ? (sum / binCount) / 255 : 0;

        // Capture a compact spectral signature while someone is speaking.
        // Only feature vectors enter the speaker profile. A separate bounded PCM
        // buffer supplies the optional audio transcription recheck.
        const now = Date.now();
        const featureThreshold = Math.max(
          voiceEnrollmentActiveRef.current ? 0.045 : 0.07,
          dynamicNoiseFloor + 0.015,
        );
        if (avgEnergy > featureThreshold && !isAgentSpeakingRef.current && acousticSpeechStartRef.current === null) acousticSpeechStartRef.current = now;
        if (avgEnergy > featureThreshold && now - lastVoiceFeatureCaptureAtRef.current >= 45) {
          const vector = extractVoiceFeatureVector(buffer, ctx.sampleRate, analyser.fftSize);
          if (vector) {
            lastVoiceFeatureCaptureAtRef.current = now;
            voiceFeatureFramesRef.current.push({ at: now, vector });
            voiceFeatureFramesRef.current = voiceFeatureFramesRef.current.filter(frame => frame.at >= now - 7000);
            if (voiceEnrollmentActiveRef.current) {
              voiceEnrollmentFramesRef.current.push(vector);
            }
          }
        }

        // If the persona is actively speaking, detect user vocal barge-in immediately
        if (isAgentSpeakingRef.current) {
          // Adapt smoothly to ambient room noise
          dynamicNoiseFloor = dynamicNoiseFloor * 0.92 + avgEnergy * 0.08;

          // Sensitive vocal threshold with hardware echoCancellation
          const speechThreshold = Math.max(0.11, dynamicNoiseFloor + 0.06);
          const timeSinceStart = Date.now() - personaSpeakingStartTimeRef.current;

          // Energy alone cannot distinguish a real interruption from the persona
          // coming back through laptop speakers. Use it only as a short-lived
          // confidence signal; the transcript still has to be non-echo speech.
          if (timeSinceStart > 200 && avgEnergy > speechThreshold) {
            sustainedSpeechFrames++;
            if (sustainedSpeechFrames >= 4) {
              bargeInEnergyUntilRef.current = Date.now() + 750;
              sustainedSpeechFrames = 0;
            }
          } else {
            sustainedSpeechFrames = Math.max(0, sustainedSpeechFrames - 1);
          }
        } else {
          sustainedSpeechFrames = 0;
          dynamicNoiseFloor = Math.min(dynamicNoiseFloor, avgEnergy);
        }

        vadAnimFrameRef.current = requestAnimationFrame(checkAudioEnergy);
      };

      vadAnimFrameRef.current = requestAnimationFrame(checkAudioEnergy);
      return true;
    } catch (err) {
      console.warn('[VAD] Could not initialize voice interruption monitor:', err);
      if (vadAudioCtxRef.current) {
        try { vadAudioCtxRef.current.close(); } catch {}
        vadAudioCtxRef.current = null;
      }
      if (vadStreamRef.current) {
        vadStreamRef.current.getTracks().forEach(track => track.stop());
        vadStreamRef.current = null;
      }
      return false;
    }
  };

  const stopVadInterruptionMonitor = () => {
    voiceRecheckRef.current.reset();verificationRef.current?.abort();verificationRef.current=null;setVerifyingSpeech(false);
    voiceSessionEpochRef.current++;acousticSpeechStartRef.current=null;
    captureNodeRef.current?.port.close();captureNodeRef.current?.disconnect();captureNodeRef.current=null;capturedVoiceRef.current?.clear();capturedVoiceRef.current=null;
    if (vadAnimFrameRef.current) {
      cancelAnimationFrame(vadAnimFrameRef.current);
      vadAnimFrameRef.current = null;
    }
    if (vadAudioCtxRef.current) {
      try { vadAudioCtxRef.current.close(); } catch {}
      vadAudioCtxRef.current = null;
    }
    if (vadStreamRef.current) {
      try {
        vadStreamRef.current.getTracks().forEach(t => t.stop());
      } catch {}
      vadStreamRef.current = null;
    }
  };

  async function commitRecognizedVoiceTranscript(rawTranscript: string) {
    let corrected = applyVoiceCorrections(
      rawTranscript,
      voiceAccuracyProfileRef.current.corrections,
    );
    if (!corrected) return;

    const transcriptCommittedAt = performance.now();
    const speechStartedAt = voiceSpeechStartedAtRef.current ?? transcriptCommittedAt;
    voiceSpeechStartedAtRef.current = null;
    const utteranceStartedAt = voiceUtteranceStartedAtRef.current ?? Date.now() - 4500;
    voiceUtteranceStartedAtRef.current = null;

    const activeCalibrationStep = calibrationStepRef.current;
    if (activeCalibrationStep !== null) {
      const intended = VOICE_CALIBRATION_SENTENCES[activeCalibrationStep];
      setCalibrationCapture({
        heard: rawTranscript,
        intended,
        corrections: deriveCalibrationCorrections(rawTranscript, intended),
      });
      setLiveUserSpeech('');
      setCallStatus('listening');
      return;
    }

    // Enrollment speech is used only to build the local profile; it should not
    // become a chat turn or trigger persona actions.
    if (voiceEnrollmentActiveRef.current) {
      setLiveUserSpeech('');
      setCallStatus('listening');
      return;
    }

    const identityProfile = voiceIdentityProfileRef.current;
    if (identityProfile?.enabled) {
      const candidateVectors = voiceFeatureFramesRef.current
        .filter(frame => frame.at >= utteranceStartedAt - 120 && frame.at <= Date.now() + 120)
        .map(frame => frame.vector);
      const score = scoreVoiceIdentity(identityProfile, candidateVectors);
      setLastSpeakerMatchScore(score);
      const enrolledSpeaker = isEnrolledSpeaker(identityProfile, candidateVectors);
      if (enrolledSpeaker === false) {
        setIgnoredSpeakerCount(count => count + 1);
        setLiveUserSpeech('');
        setCallStatus('listening');
        toast('Background speaker ignored', { icon: '🔒', duration: 1800, id: 'speaker-lock-ignored' });
        return;
      }
    }

    const now = Date.now();
    if (isDuplicateVoiceTranscript(corrected, lastCommittedTranscriptRef.current, now)) {
      console.log('[Voice Accuracy] Ignored a stale repeated transcript:', corrected);
      setLiveUserSpeech('');
      return;
    }
    const pending=voiceRecheckRef.current.begin(rawTranscript,Math.max(lastCapturedTurnRef.current, (acousticSpeechStartRef.current ?? utteranceStartedAt)-400));
    rawTranscript=pending.text;
    corrected=applyVoiceCorrections(rawTranscript,voiceAccuracyProfileRef.current.corrections);
    acousticSpeechStartRef.current=null;
    const wav=capturedVoiceRef.current?.wavSince(pending.start);
    const audio=wav?wavDataUrl(wav):undefined;
    const verification=pending.controller;verificationRef.current=verification;
    const acceptAudio=()=>{voiceRecheckRef.current.finish(verification);lastCapturedTurnRef.current=now;};
    const verifiedPersonaId=activePersona.id;
    const stillCurrent=()=>activePersonaIdRef.current===verifiedPersonaId&&!verification.signal.aborted&&isCallActiveRef.current&&!isMutedRef.current&&verificationRef.current===verification;
    if(accurateTranscriptionRef.current && spokenImageCommand(rawTranscript).kind === 'none') {
      setVerifyingSpeech(true);setTranscriptionNotice('');
      try {
        if(now-pending.start>44000)throw new Error('That phrase was long. Check the transcript before sending.');
        if(!audio)throw new Error('Audio was not captured. Check or edit the transcript before sending.');
        const response=await authFetch('/api/voice-recognition/verify',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.any([verification.signal,AbortSignal.timeout(14000)]),body:JSON.stringify({personaId:activePersona.id,audio,draft:rawTranscript,preferences:callPreferencesRef.current,context:callTranscriptRef.current.slice(-3)})});
        const result=await response.json();if(!response.ok)throw new Error(result.error||'Audio recheck failed.');
        if(!stillCurrent())return;
        // Keep the audio-grounded result verbatim; old text substitutions must not rewrite it.
        // A low-confidence recheck is advisory. Never replace what the user
        // actually said with a speculative transcript correction.
        corrected=applyVoiceCorrections(
          result.needsConfirmation ? rawTranscript : String(result.text||rawTranscript).trim(),
          voiceAccuracyProfileRef.current.corrections,
        );
        if(result.needsConfirmation) {
          setTranscriptionNotice('Sent the best available transcript. You can correct it in the conversation.');
        }
      } catch(error) {
        if(!stillCurrent())return;
        // Continue with the captured transcript when the optional recheck is unavailable.
        setTranscriptionNotice('Speech recheck unavailable. Sent the captured transcript.');
      } finally {if(verificationRef.current===verification)setVerifyingSpeech(false);}
    }
    if(!stillCurrent())return;
    acceptAudio();
    const pendingPronunciation=pronunciationCandidateRef.current;
    if(pendingPronunciation && /^(?:yes|correct|that[’']?s right|save it|نعم|صح|صحيح|ايوه|أيوه|اه|آه|تمام)[.!؟]*$/iu.test(corrected.trim())) {
      await saveLearnedPronunciation(pendingPronunciation);return;
    }
    if(pendingPronunciation && /^(?:no|cancel|لا|غلط)[.!؟]*$/iu.test(corrected.trim())) {setPronunciationCandidate(null);return;}
    if(isPronunciationRequest(corrected)) {
      setVerifyingSpeech(true);
      try {
        const result=await pronunciationApi(activePersona.id,'/suggest',{method:'POST',body:JSON.stringify({text:corrected,audio}),signal:verification.signal});
        if(!stillCurrent())return;

        if(result.candidate) {
          setPronunciationCandidate(result.candidate);setLiveUserSpeech('');setCallStatus('listening');
          setTranscriptionNotice('Listen to the correction, then say “yes” to remember it, or edit it below.');
          await playTTS(result.candidate.spokenAs);return;
        }
        setTranscriptionNotice('The two pronunciations have the same written form. Add a phonetic spelling in Remembered pronunciations.');setShowVoiceAccuracyPanel(true);
      } catch {if(stillCurrent())setTranscriptionNotice('Could not learn that pronunciation. Add it in Remembered pronunciations.');}
      finally {if(verificationRef.current===verification)setVerifyingSpeech(false);}
    }
    if(!stillCurrent())return;
    lastCommittedTranscriptRef.current = { text: corrected, at: now };

    // Send the verified transcript directly. The old “Did you mean?” gate
    // interrupted calls and often replaced a correct sentence with a rhyme.
    setPendingVoiceConfirmation(null);
    setLiveUserSpeech('');
    if (isAgentSpeakingRef.current || voiceCallBusyRef.current) {
      interruptPersona();
    }
    void handleSendCallMessage(corrected, {
      rawTranscript,
      speechStartedAt,
      transcriptCommittedAt,
    });
  }

  const saveLearnedPronunciation = async (pair:{word:string;spokenAs:string}) => {
    const personaId=activePersona.id, epoch=voiceSessionEpochRef.current;
    const current=()=>activePersonaIdRef.current===personaId && voiceSessionEpochRef.current===epoch && isCallActiveRef.current;
    try {
      await pronunciationApi(personaId,'',{method:'PUT',body:JSON.stringify(pair)});
      if(!current())return;
      setPronunciationCandidate(null);setPronunciationRevision(n=>n+1);setLiveUserSpeech('');
      setTranscriptionNotice(`Remembered: ${pair.word} → ${pair.spokenAs}`);
      toast.success('Pronunciation remembered for this persona');
      await playTTS(recognitionLanguage(activePersona).scribe==='ar'?'تمام، رح أتذكر هاللفظ.':'Got it. I’ll remember that pronunciation.');
    } catch(error) {if(current())setTranscriptionNotice(error instanceof Error?error.message:'Could not save pronunciation.');}
  };

  const clearPendingRealtimeTranscript = () => {
    if (realtimeCommitTimerRef.current) {
      clearTimeout(realtimeCommitTimerRef.current);
      realtimeCommitTimerRef.current = null;
    }
    realtimePendingTranscriptRef.current = { text: '', updatedAt: 0 };
  };

  const scheduleRealtimeTranscriptCommit = (rawTranscript: string) => {
    const merged = mergeVoiceTranscriptSegments(
      realtimePendingTranscriptRef.current.text,
      rawTranscript,
    );
    if (!merged) return;

    realtimePendingTranscriptRef.current = { text: merged, updatedAt: Date.now() };
    setLiveUserSpeech(merged);
    if (realtimeCommitTimerRef.current) {
      clearTimeout(realtimeCommitTimerRef.current);
    }

    const delay = getVoiceTurnCommitDelay(merged, { source: 'realtime' });
    realtimeCommitTimerRef.current = setTimeout(() => {
      realtimeCommitTimerRef.current = null;
      const pending = realtimePendingTranscriptRef.current.text;
      realtimePendingTranscriptRef.current = { text: '', updatedAt: 0 };
      if (!pending || !isCallActiveRef.current || isMutedRef.current) return;
      commitRecognizedVoiceTranscript(pending);
    }, delay);
  };

  const stopRealtimeTranscription = () => {
    if (scribeReconnectTimerRef.current) {
      clearTimeout(scribeReconnectTimerRef.current);
      scribeReconnectTimerRef.current = null;
    }
    if (scribeSessionStartTimerRef.current) {
      clearTimeout(scribeSessionStartTimerRef.current);
      scribeSessionStartTimerRef.current = null;
    }
    clearPendingRealtimeTranscript();
    const connection = scribeConnectionRef.current;
    scribeConnectionRef.current = null;
    scribeStartPromiseRef.current = null;
    scribeSessionReadyRef.current = false;
    scribeFailureCountRef.current = 0;
    if (connection) {
      try { connection.close(); } catch {}
    }
  };

  const startRealtimeTranscription = async (): Promise<boolean> => {
    if (scribeConnectionRef.current) return true;
    if (scribeStartPromiseRef.current) return scribeStartPromiseRef.current;

    const startPromise = (async () => {
      try {
        const tokenResponse = await authFetch('/api/agent/realtime-transcription-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        });
        const tokenData = await tokenResponse.json().catch(() => ({}));
        if (!tokenResponse.ok || !tokenData.token || !isCallActiveRef.current) {
          throw new Error(tokenData.error || 'Realtime transcription is unavailable');
        }

        const connection = Scribe.connect({
          token: tokenData.token,
          modelId: 'scribe_v2_realtime',
          commitStrategy: CommitStrategy.VAD,
          // The transcript-aware grace period below gives unfinished clauses more time.
          vadSilenceThresholdSecs: 0.65,
          vadThreshold: 0.42,
          minSpeechDurationMs: 160,
          minSilenceDurationMs: 140,
          ...(callPreferencesRef.current.allowLanguageSwitching ? {} : {languageCode: recognitionLanguage(callPersonaRef.current).scribe}),
          keyterms: buildVoiceKeyterms(voiceAccuracyProfileRef.current, [
            ...personas.map(persona => persona.name),
            activePersona?.name,
            getStoredUserName(),
            ...(recognitionLanguage(activePersona).scribe === 'ar'
              ? []
              : ['Seedream 5.0 Pro', 'Seedance 2.5', 'Wavespeed', 'GPT Image 2', 'Qwen 3.0 Pro']),
          ].filter((term): term is string => Boolean(term))),
          filterBackgroundAudio: true,
          noVerbatim: false,
          microphone: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });

        scribeConnectionRef.current = connection;
        scribeSessionReadyRef.current = false;
        let recoveryHandled = false;

        const clearSessionStartTimer = () => {
          if (scribeSessionStartTimerRef.current) {
            clearTimeout(scribeSessionStartTimerRef.current);
            scribeSessionStartTimerRef.current = null;
          }
        };
        const recoverRealtimeTranscription = (reason: string) => {
          if (recoveryHandled) return;
          recoveryHandled = true;
          clearSessionStartTimer();
          scribeSessionReadyRef.current = false;
          if (scribeConnectionRef.current === connection) {
            scribeConnectionRef.current = null;
          }
          if (!isCallActiveRef.current || isMutedRef.current) return;

          scribeFailureCountRef.current += 1;
          if (getRealtimeTranscriptionRecoveryAction(scribeFailureCountRef.current) === 'reconnect') {
            console.warn(`[Realtime Transcription] ${reason}; reconnecting (${scribeFailureCountRef.current}/2).`);
            scribeReconnectTimerRef.current = setTimeout(() => {
              scribeReconnectTimerRef.current = null;
              scribeStartPromiseRef.current = null;
              void startRealtimeTranscription().then(started => {
                if (!started && isCallActiveRef.current && !isMutedRef.current) {
                  restartSpeechRecognition();
                }
              });
            }, 350);
          } else {
            console.warn(`[Realtime Transcription] ${reason}; falling back to browser speech recognition.`);
            restartSpeechRecognition();
          }
        };

        scribeSessionStartTimerRef.current = setTimeout(() => {
          if (scribeConnectionRef.current !== connection || scribeSessionReadyRef.current) return;
          recoverRealtimeTranscription('Scribe session did not become ready within 5 seconds');
          try { connection.close(); } catch {}
        }, 5000);

        connection.on(RealtimeEvents.PARTIAL_TRANSCRIPT, (event) => {
          if (!isCallActiveRef.current || isMutedRef.current) return;
          const partial = String(event.text || '').trim();
          if (!partial) return;

          const personaSpeech = getEchoReferenceSpeech();
          if (isLikelyPersonaEcho(partial, personaSpeech)) {
            return;
          }

          voiceRecheckRef.current.interrupt();verificationRef.current?.abort();setVerifyingSpeech(false);
          if (voiceSpeechStartedAtRef.current === null) {
            voiceSpeechStartedAtRef.current = performance.now();
            voiceUtteranceStartedAtRef.current = Date.now();
          }

          setLiveUserSpeech(mergeVoiceTranscriptSegments(
            realtimePendingTranscriptRef.current.text,
            partial,
          ));

          if (shouldInterruptPersonaSpeech(partial, {
            source: 'realtime',
            personaSpeech,
            personaIsSpeaking: isAgentSpeakingRef.current,
            responseIsPending: voiceCallBusyRef.current,
          })) {
            interruptPersona();
            setLiveUserSpeech(mergeVoiceTranscriptSegments(
              realtimePendingTranscriptRef.current.text,
              partial,
            ));
          }
        });

        connection.on(RealtimeEvents.COMMITTED_TRANSCRIPT, (event) => {
          if (!isCallActiveRef.current || isMutedRef.current) return;
          const rawTranscript = String(event.text || '').trim();
          if (!rawTranscript) return;

          if (isLikelyPersonaEcho(rawTranscript, getEchoReferenceSpeech())) {
            setLiveUserSpeech('');
            return;
          }

          scheduleRealtimeTranscriptCommit(rawTranscript);
        });

        connection.on(RealtimeEvents.SESSION_STARTED, () => {
          if (scribeConnectionRef.current !== connection) return;
          clearSessionStartTimer();
          scribeSessionReadyRef.current = true;
          // Never leave the browser recognizer and Scribe listening together.
          stopSpeechRecognition();
          if (isCallActiveRef.current && !isAgentSpeakingRef.current) {
            setCallStatus('listening');
          }
        });

        connection.on(RealtimeEvents.ERROR, (event) => {
          console.warn('[Realtime Transcription] Scribe error:', event);
          recoverRealtimeTranscription('Scribe reported a session error');
          try { connection.close(); } catch {}
        });

        connection.on(RealtimeEvents.CLOSE, () => {
          recoverRealtimeTranscription('Scribe connection closed');
        });

        return true;
      } catch (error) {
        console.warn('[Realtime Transcription] Could not start Scribe; using browser fallback:', error);
        scribeConnectionRef.current = null;
        return false;
      } finally {
        scribeStartPromiseRef.current = null;
      }
    })();

    scribeStartPromiseRef.current = startPromise;
    return startPromise;
  };

  const rememberPersonaSpeech = useCallback(() => {
    const spoken = currentPersonaSpeechRef.current.trim();
    if (spoken) {
      recentPersonaSpeechRef.current = {
        text: spoken,
        // Bluetooth and browser audio pipelines can deliver speaker echo late.
        expiresAt: Date.now() + 2800,
      };
    }
  }, []);

  const getEchoReferenceSpeech = useCallback(() => {
    const current = isAgentSpeakingRef.current ? currentPersonaSpeechRef.current.trim() : '';
    const recent = recentPersonaSpeechRef.current;
    const tail = recent.expiresAt > Date.now() ? recent.text : '';
    return `${current} ${tail}`.trim();
  }, []);

  const stopStreamingAudio = useCallback((closeContext = false) => {
    for (const source of streamingAudioSourcesRef.current) {
      try { source.stop(); } catch {}
      try { source.disconnect(); } catch {}
    }
    streamingAudioSourcesRef.current.clear();
    // Keep the gesture-unlocked context during the call, including interruptions.
    if (!closeContext) return;
    const context = streamingAudioContextRef.current;
    streamingAudioContextRef.current = null;
    if (context && context.state !== 'closed') {
      void context.close().catch(() => {});
    }
  }, []);

  const interruptPersona = useCallback(() => {
    interruptVideoReply(audioRef);
    console.log('[Interrupt] 🛑 Halting persona audio playback and cancelling in-flight request...');
    callTurnIdRef.current += 1;
    if (activeCallAbortControllerRef.current) {
      try { activeCallAbortControllerRef.current.abort(); } catch {}
      activeCallAbortControllerRef.current = null;
    }
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current.src = '';
      } catch {}
      audioRef.current = null;
    }
    stopStreamingAudio();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    rememberPersonaSpeech();
    currentPersonaSpeechRef.current = '';
    isAgentSpeakingRef.current = false;
    voiceCallBusyRef.current = false;
    if (isCallActiveRef.current) {
      setCallStatus('listening');
      if (!scribeConnectionRef.current) {
        restartSpeechRecognition();
      }
    }
  }, [rememberPersonaSpeech, stopStreamingAudio]);

  useEffect(() => {
    isCallActiveRef.current = isCallActive;
  }, [isCallActive]);

  const stopSpeechRecognition = () => {
    if (speechRecognitionSilenceTimerRef.current) {
      clearTimeout(speechRecognitionSilenceTimerRef.current);
      speechRecognitionSilenceTimerRef.current = null;
    }
    recognitionStartIndexRef.current = 0;
    browserPendingTranscriptRef.current = { text: '', updatedAt: 0 };
    voiceSpeechStartedAtRef.current = null;
    const rec = callRecRef.current;
    callRecRef.current = null;
    if (rec) {
      try {
        rec.onend = null;
        rec.onerror = null;
        rec.onresult = null;
        rec.abort();
      } catch {}
    }
  };

  const [liveUserSpeech, setLiveUserSpeech] = useState<string>('');
  useEffect(() => {
    if (liveUserSpeech && !isMutedRef.current && isCallActiveRef.current) callVideo.reactions.preview(liveUserSpeech);
  }, [liveUserSpeech, callVideo.reactions]);

  const restartSpeechRecognition = () => {
    if (isMutedRef.current || !isCallActiveRef.current) return;
    if (scribeConnectionRef.current) return;
    if (callRecRef.current || isStartingRecRef.current) return;

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    isStartingRecRef.current = true;

    try {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = recognitionLanguage(callPersonaRef.current).browser;
      rec.maxAlternatives = 1;
      recognitionStartIndexRef.current = 0;

      rec.onresult = (e: any) => {
        if (callRecRef.current !== rec || !isCallActiveRef.current) return;

        // Chrome keeps finalized results at the beginning of e.results for the
        // lifetime of a continuous recognition session. Only read results that
        // have not already been sent, otherwise the first utterance is replayed
        // on every later result event.
        const firstUnconsumedResult = Math.max(0, recognitionStartIndexRef.current);
        if (e.results.length <= firstUnconsumedResult) return;

        let fullTranscript = '';
        let hasFinalResult = false;
        for (let i = firstUnconsumedResult; i < e.results.length; i++) {
          const res = e.results[i];
          if (res && res[0] && res[0].transcript) {
            const chunk = res[0].transcript.trim();
            if (chunk) {
              fullTranscript += (fullTranscript ? ' ' : '') + chunk;
            }
            if (res.isFinal) hasFinalResult = true;
          }
        }

        const trimmed = fullTranscript.trim();
        if (!trimmed || trimmed.length < 1) return;

        // Ignore the persona's own speaker audio while leaving recognition live
        // so a real user interruption still retains its opening words.
        if (isLikelyPersonaEcho(trimmed, getEchoReferenceSpeech())) {
          if (hasFinalResult) {
            recognitionStartIndexRef.current = e.results.length;
          }
          return;
        }

        voiceRecheckRef.current.interrupt();verificationRef.current?.abort();setVerifyingSpeech(false);
        if (voiceSpeechStartedAtRef.current === null) {
          voiceSpeechStartedAtRef.current = performance.now();
          voiceUtteranceStartedAtRef.current = Date.now();
        }

        // Browser fallback uses acoustic activity plus non-echo words. This
        // prevents the laptop speaker from interrupting its own response.
        if ((isAgentSpeakingRef.current || voiceCallBusyRef.current) && !shouldInterruptPersonaSpeech(trimmed, {
          source: 'browser',
          personaSpeech: getEchoReferenceSpeech(),
          personaIsSpeaking: isAgentSpeakingRef.current,
          responseIsPending: voiceCallBusyRef.current,
          hasFreshVoiceEnergy: Date.now() <= bargeInEnergyUntilRef.current,
        })) {
          return;
        }
        if (isAgentSpeakingRef.current || voiceCallBusyRef.current) {
          console.log('[Vocal Barge-In] ⚡ Spoken words recognized while persona was speaking! Halting playback immediately...');
          interruptPersona();
        }

        browserPendingTranscriptRef.current = { text: trimmed, updatedAt: Date.now() };
        setLiveUserSpeech(trimmed);

        // Reset silence timer on any newly recognized speech chunk
        if (speechRecognitionSilenceTimerRef.current) {
          clearTimeout(speechRecognitionSilenceTimerRef.current);
        }

        // Complete questions move quickly while fillers and unfinished clauses
        // retain enough breathing room for the speaker to continue naturally.
        const pauseDelay = getVoiceTurnCommitDelay(trimmed, {
          source: 'browser',
          hasTerminalPunctuation: /[.?!؟]$/.test(trimmed),
        });

        const resultCountAtSchedule = e.results.length;
        speechRecognitionSilenceTimerRef.current = setTimeout(() => {
          speechRecognitionSilenceTimerRef.current = null;
          if (callRecRef.current === rec && trimmed.length >= 2 && isCallActiveRef.current) {
            browserPendingTranscriptRef.current = { text: '', updatedAt: 0 };
            recognitionStartIndexRef.current = Math.max(
              recognitionStartIndexRef.current,
              resultCountAtSchedule,
            );
            console.log('[Call Voice] 🎤 Captured complete user utterance:', trimmed);
            commitRecognizedVoiceTranscript(trimmed);
          }
        }, pauseDelay);
      };

      rec.onerror = (e: any) => {
        if (callRecRef.current !== rec) return;
        isStartingRecRef.current = false;
        if (e.error === 'aborted') return;
        callRecRef.current = null;
        setTimeout(() => {
          if (isCallActiveRef.current && !isMutedRef.current && !scribeConnectionRef.current) {
            restartSpeechRecognition();
          }
        }, e.error === 'no-speech' ? 100 : 200);
      };

      rec.onend = () => {
        if (speechRecognitionSilenceTimerRef.current) {
          clearTimeout(speechRecognitionSilenceTimerRef.current);
          speechRecognitionSilenceTimerRef.current = null;
        }
        const pendingTranscript = browserPendingTranscriptRef.current;
        browserPendingTranscriptRef.current = { text: '', updatedAt: 0 };
        recognitionStartIndexRef.current = 0;
        isStartingRecRef.current = false;
        if (callRecRef.current === rec) {
          callRecRef.current = null;
        }
        // Chrome can close a recognition session before the silence timer fires.
        // Commit the buffered utterance here so its opening words are not lost.
        if (
          pendingTranscript.text.length >= 2 &&
          Date.now() - pendingTranscript.updatedAt < 2500 &&
          isCallActiveRef.current &&
          !isMutedRef.current
        ) {
          commitRecognizedVoiceTranscript(pendingTranscript.text);
        }
        if (isCallActiveRef.current && !isMutedRef.current) {
          setTimeout(() => {
            if (isCallActiveRef.current && !isMutedRef.current) {
              restartSpeechRecognition();
            }
          }, 100);
        }
      };

      rec.start();
      callRecRef.current = rec;
      isStartingRecRef.current = false;
      if (!isAgentSpeakingRef.current) {
        setCallStatus('listening');
      }
    } catch (err) {
      isStartingRecRef.current = false;
      setTimeout(() => {
        if (isCallActiveRef.current && !isMutedRef.current) {
          restartSpeechRecognition();
        }
      }, 200);
    }
  };

  useEffect(() => {
    isMutedRef.current = isMuted;
    if (isCallActiveRef.current) vadStreamRef.current?.getAudioTracks().forEach(track => { track.enabled = !isMuted; });
    if (isMuted) {
      clearPendingRealtimeTranscript();
      setLiveUserSpeech('');
      voiceRecheckRef.current.reset();verificationRef.current?.abort();setVerifyingSpeech(false);capturedVoiceRef.current?.clear();acousticSpeechStartRef.current=null;
      try { scribeConnectionRef.current?.mute(); } catch {}
      stopSpeechRecognition();
    } else if (isCallActiveRef.current) {
      if (scribeConnectionRef.current) {
        try { scribeConnectionRef.current.unmute(); } catch {}
      } else {
        restartSpeechRecognition();
      }
    }
  }, [isMuted]);

  // Global Spacebar interruption. Keep exactly one handler so a single keypress
  // cannot cancel two consecutive turn IDs and race the next response.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && isCallActive && isAgentSpeakingRef.current) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.closest?.('button, [role="slider"]')) return;
        e.preventDefault();
        interruptPersona();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isCallActive, interruptPersona]);

  // ── Auto-Recovery Watchdog for Live Voice Calls ──────────
  useEffect(() => {
    if (!isCallActive) return;
    const watchdog = setInterval(() => {
      // If speech recognition died while we are in listening mode, restart it
      if (isCallActiveRef.current && !isMutedRef.current && !scribeConnectionRef.current && !scribeStartPromiseRef.current && !scribeReconnectTimerRef.current && !callRecRef.current && !isStartingRecRef.current && !isAgentSpeakingRef.current && !voiceCallBusyRef.current) {
        restartSpeechRecognition();
      }
      // Leave enough room for a complete multi-segment spoken answer. This is
      // only a last-resort recovery for genuinely stuck playback.
      if (isAgentSpeakingRef.current && (Date.now() - personaSpeakingStartTimeRef.current > 120000)) {
        console.warn('[Voice Watchdog] ⏰ Agent stuck >120s. Force recovering...');
        interruptPersona();
      }
    }, 1500);
    return () => clearInterval(watchdog);
  }, [isCallActive, interruptPersona]);

  // Format timer duration (e.g. 00:05)
  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const formatLatency = (milliseconds?: number) => {
    if (milliseconds === undefined) return '—';
    return milliseconds < 1000 ? `${milliseconds}ms` : `${(milliseconds / 1000).toFixed(1)}s`;
  };

  // ── Play TTS Helper ─────────────────────────────────────
  type FrozenVoiceRouting = StudioVoice;
  const pinnedVoice = useRef<StudioVoice | null>(null);
  const studioVoice = (persona: Persona, engine: string) => {
    if (pinnedVoice.current?.persona.id === persona.id) return pinnedVoice.current;
    return bindStudioVoice(persona, engine, engine === 'grok-tts' ? savedStudioGrokVoice(persona.id,persona) : '', getActivePersonaVoice(persona), studioClone(persona.id));
  };

  const playMayaSpeechStream = async (
    text: string,
    voiceRouting: FrozenVoiceRouting,
    controller: AbortController,
    onStart?: () => void,
  ): Promise<boolean> => {
    const response = await authFetch('/api/agent/maya-speech-stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, activePersona: voiceRouting.persona }),
      signal: controller.signal,
    });
    if (!response.ok || !response.body) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Maya voice synthesis failed (${response.status})`);
    }

    const AudioContextConstructor = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextConstructor) throw new Error('Streaming audio is not supported in this browser.');

    const sampleRate = Number(response.headers.get('X-Audio-Sample-Rate')) || 24_000;
    let context = streamingAudioContextRef.current;
    if (!context || context.state === 'closed') {
      context = new AudioContextConstructor({ sampleRate }) as AudioContext;
      streamingAudioContextRef.current = context;
    }
    if (context.state === 'suspended') await context.resume();

    const reader = response.body.getReader();
    const minimumScheduleBytes = 4_096;
    let pending = new Uint8Array(0);
    let nextStartAt = context.currentTime + 0.025;
    let scheduledAudio = false;
    let receivedBytes = 0;

    const schedulePcm = (pcm: Uint8Array) => {
      if (pcm.byteLength < 2 || controller.signal.aborted) return;
      const sampleCount = Math.floor(pcm.byteLength / 2);
      const audioBuffer = context.createBuffer(1, sampleCount, sampleRate);
      const channel = audioBuffer.getChannelData(0);
      const view = new DataView(pcm.buffer, pcm.byteOffset, sampleCount * 2);
      for (let index = 0; index < sampleCount; index += 1) {
        channel[index] = view.getInt16(index * 2, true) / 32_768;
      }

      const source = context.createBufferSource();
      source.buffer = audioBuffer;
      connectReply(streamingAudioSourcesRef.current, source, context.destination);
      reelCapture.current?.pcm(source);
      streamingAudioSourcesRef.current.add(source);
      source.onended = () => {
        streamingAudioSourcesRef.current.delete(source);
        try { source.disconnect(); } catch {}
      };

      const startsAt = Math.max(nextStartAt, context.currentTime + 0.012);
      source.start(startsAt);
      nextStartAt = startsAt + audioBuffer.duration;
      if (!scheduledAudio) {
        scheduledAudio = true;
        onStart?.();
      }
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value?.byteLength) continue;
        receivedBytes += value.byteLength;
        const combined = new Uint8Array(pending.byteLength + value.byteLength);
        combined.set(pending);
        combined.set(value, pending.byteLength);
        pending = combined;

        const schedulableBytes = Math.floor(pending.byteLength / minimumScheduleBytes) * minimumScheduleBytes;
        if (schedulableBytes > 0) {
          schedulePcm(pending.slice(0, schedulableBytes));
          pending = pending.slice(schedulableBytes);
        }
      }

      const finalBytes = pending.byteLength - (pending.byteLength % 2);
      if (finalBytes > 0) schedulePcm(pending.slice(0, finalBytes));
      if (!scheduledAudio || receivedBytes === 0) {
        throw new Error('Maya returned no playable audio.');
      }

      const remainingMs = Math.max(0, (nextStartAt - context.currentTime) * 1_000 + 30);
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          controller.signal.removeEventListener('abort', onAbort);
          resolve();
        }, remainingMs);
        const onAbort = () => {
          window.clearTimeout(timer);
          reject(new DOMException('Audio playback was interrupted.', 'AbortError'));
        };
        controller.signal.addEventListener('abort', onAbort, { once: true });
      });
      return true;
    } finally {
      if (controller.signal.aborted && streamingAudioContextRef.current === context) {
        stopStreamingAudio();
      }
    }
  };

  const playTTS = async (text: string, onStart?: () => void, voiceRouting?: FrozenVoiceRouting) => {
    const speechPersona = voiceRouting?.persona || callPersonaRef.current;
    const selectedVoiceEngine=selectedVoiceEngineRef.current;
    currentPersonaSpeechRef.current = text.toLowerCase().trim();
    if (!speakerOn) {
      isAgentSpeakingRef.current = false;
      voiceCallBusyRef.current = false;
      onStart?.();
      setCallStatus('listening');
      restartSpeechRecognition();
      return;
    }
    setCallStatus('thinking');
    isAgentSpeakingRef.current = false;
    voiceCallBusyRef.current = true;

    let controller: AbortController | null = null;
    let playbackSettled = false;
    const onPlaybackComplete = () => {
      if (playbackSettled) return;
      playbackSettled = true;
      const ownsCurrentPlayback = controller === null
        ? activeCallAbortControllerRef.current === null
        : activeCallAbortControllerRef.current === controller;
      // An interrupted older playback must never reset a newer turn to idle.
      if (!ownsCurrentPlayback) return;
      activeCallAbortControllerRef.current = null;
      isAgentSpeakingRef.current = false;
      voiceCallBusyRef.current = false;
      rememberPersonaSpeech();
      currentPersonaSpeechRef.current = '';
      if (isCallActiveRef.current) {
        setCallStatus('listening');
        setTimeout(() => {
          if (isCallActiveRef.current && !isAgentSpeakingRef.current && !scribeConnectionRef.current) {
            restartSpeechRecognition();
          }
        }, 150);
      }
    };

    try {
      const currentVoice = voiceRouting || studioVoice(speechPersona, selectedVoiceEngine);
      const videoTone = callVideo.reactions.reply(text);
      controller = new AbortController();
      activeCallAbortControllerRef.current = controller;

      if (currentVoice.voiceModel === 'fal_maya_stream') {
        try {
          await playMayaSpeechStream(text, currentVoice, controller, () => {
            setVoicePlaybackNotice('');
            if (!isCallActiveRef.current) return;
            setCallStatus('speaking');
            isAgentSpeakingRef.current = true;
            voiceCallBusyRef.current = false;
            personaSpeakingStartTimeRef.current = Date.now();
            onStart?.();
          });
          onPlaybackComplete();
          return;
        } catch (error: any) {
          if (error?.name === 'AbortError') throw error;
          stopStreamingAudio();
          throw error;
        }
      }

      let audio: HTMLAudioElement;
      const isEleven = currentVoice.voiceModel.startsWith('eleven');
      if (isEleven && currentVoice.voiceId) {
        const response = await authFetch('/api/generate-speech', {
          method:'POST', headers:{'Content-Type':'application/json'}, signal:controller.signal,
          body:JSON.stringify(studioSpeechRequest(currentVoice, text, videoTone, videoTone !== undefined)),
        });
        audio = await createStreamingSpeech(response,currentVoice.voiceId,controller.signal,currentVoice.voiceModel);
      } else {
        const response = await authFetch('/api/generate-speech', {
          method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
          body:JSON.stringify(studioSpeechRequest(currentVoice, text, videoTone, videoTone !== undefined)),
        });
        const data=await response.json();if(!response.ok)throw new Error(data.error || 'Selected voice unavailable.');
        if(data.voiceId && data.voiceId!==currentVoice.voiceId)throw new Error('The selected voice changed.');
        if(!data.audioUrl)throw new Error('No speech audio returned.');
        audio=new Audio(data.audioUrl);
      }
      if (!isCallActiveRef.current || controller.signal.aborted) { audio.pause(); return; }
      if(needsReusableCallAudio())audio=callAudioPlaybackRef.current.prepare(audio);
      setStudioTempo(audio,currentVoice.voiceModel,studioTempo(currentVoice.persona));
      audioRef.current = audio; prepareReplyPlayer(audioRef, audio);
      reelCapture.current?.player(audio);
      audio.volume = 1.0;

      audio.onplay = () => {
        if (!isCallActiveRef.current) {
          audio.pause();
          audio.src = '';
          return;
        }
        setVoicePlaybackNotice('');
        setCallStatus('speaking');
        isAgentSpeakingRef.current = true;
        voiceCallBusyRef.current = false;
        personaSpeakingStartTimeRef.current = Date.now();
        onStart?.();
      };
      
      audio.onended = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
        }
        onPlaybackComplete();
      };
      
      audio.onerror = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
        }
        onPlaybackComplete();
      };
      
      if (isCallActiveRef.current) {
        try {
          await audio.play();
        } catch (playErr: any) {
          if(playErr?.name==='NotAllowedError')setVoicePlaybackNotice('Call audio is blocked. Tap Enable call audio to hear the persona.');
          if (playErr?.name !== 'AbortError') {
            console.warn('[Audio Play Error]:', playErr);
          }
          if (audioRef.current === audio) {
            audioRef.current = null;
          }
          onPlaybackComplete();
        }
      } else {
        if (audioRef.current === audio) {
          audioRef.current = null;
        }
        onPlaybackComplete();
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        onPlaybackComplete();
        return;
      }
      console.warn('Persona TTS failed; browser voice substitution is suppressed', err);
      onPlaybackComplete();
    }
  };

  function reviewCallImage(rawTurn: string, command: ReturnType<typeof spokenImageCommand>,
    callTurnId: number, hosted?: () => boolean, portraitShortcut = false) {
    const owner = getActiveStorageUserId();
    const callEpoch = voiceSessionEpochRef.current;
    const sameAccount = () => !!owner && owner === getActiveStorageUserId();
    const sameCall = () => sameAccount() && activePersonaIdRef.current === activePersona.id
      && (hosted ? hosted() : isCallActiveRef.current && callEpoch === voiceSessionEpochRef.current);
    const publish = (item: CallTranscriptItem, keep = true) => {
      if (!sameAccount()) return;
      if (!hosted && sameCall()) setCallTranscript(previous => {
        const existing = previous.some(row => row.id === item.id);
        return existing ? previous.map(row => row.id === item.id ? item : row) : [...previous, item];
      });
      if (!keep) return;
      const record = { ...item, reelExclude:true, type: item.type === 'image' ? 'image' as const : 'text' as const, timestamp: new Date(), source: 'voice' as const };
      if (activePersonaIdRef.current === activePersona.id) appendConversationMessages([record]);
      else {
        const history = mergeConversationUiRecords(loadHistory(activePersona.id) as ConversationRecord[], [record] as ConversationRecord[]) as ChatMessage[];
        saveHistory(activePersona.id, history);
        archiveConversationRecords(activePersona.id, [record] as ConversationRecord[]);
      }
    };
    const announce = (id: string, content: string, speak = true) => {
      publish({ id, role: 'persona', type: 'text', content });
      if (!hosted && speak && sameCall() && callTurnId === callTurnIdRef.current) void playTTS(content);
    };
    if (!sameCall()) return;
    setVoiceImageDraft(null);
    if (command.kind !== 'image') {
      announce(uid(), spokenImageClarification(command));
      return;
    }
    const submit = (confirmationId: string, approvedPrices: SpokenImagePrice[]) => {
      setVoiceImageDraft(null);
      const requestController = new AbortController();
      if (!hosted) activeCallAbortControllerRef.current = requestController;
      if (hosted) toast('Submitting portrait…', {id: confirmationId});
      const checking = uid();
      publish({ id: checking, role: 'persona', type: 'loading', content: 'Queueing your image…' }, false);
      const removeChecking = () => {
        if (hosted) toast.dismiss(confirmationId);
        if (!hosted && sameCall()) setCallTranscript(previous => previous.filter(item => item.id !== checking));
        if (activeCallAbortControllerRef.current === requestController) activeCallAbortControllerRef.current = null;
      };
      void startSpokenPersonaImage({
        ...reviewSelection('image'),
        surface: 'persona-chat', portraitShortcut, personaId: activePersona.id, finalizedTurn: rawTurn, prompt: command.prompt,
        requestedModel: command.requestedModel, confirmationId, approvedPrices,
      }, requestController.signal).then(async ({ job, modelName }) => {
        removeChecking();
        const statusId = `${job.id}:status`;
        const accepted = spokenImageQueued(job, modelName);
        if (job.status === 'queued' || job.status === 'running') announce(statusId, accepted);
        let fallback = job.usedFallback;
        try {
          const done = await waitForMediaJob(job.id, job, next => {
            if (next.usedFallback && !fallback && (next.status === 'queued' || next.status === 'running')) {
              fallback = true;
              announce(statusId, SPOKEN_IMAGE_FALLBACK_STATUS, false);
            }
          });
          if (!done.result?.url) throw new Error('The image job did not return a result.');
          const actual = done.result.model || modelName;
          const photo=await checkedImage(done.result.url,personaPlan({persona:activePersona,prompt:command.prompt},done.result));
          announce(statusId, spokenImageFinished(done, actual), false);
          const imageId = `${job.id}:image`;
          publish({ id: imageId, role: 'persona', type: 'image', content: photo,
            prompt: command.prompt, modelId: done.modelId || undefined, modelName: actual, participants: done.result.participants });
          if (!hosted && sameCall()) setActiveCallMedia({ type: 'image', url: photo, prompt: command.prompt, messageId: imageId });
        } catch (error) {
          announce(statusId, imageJobIssue(fallback ? 'Seedream 5.5' : modelName, error), false);
        }
      }).catch(error => {
        removeChecking();
        if (error instanceof SpokenImageDeclined) announce(uid(), 'Image not submitted. ' + error.message);
        else if (error?.name !== 'AbortError') announce(uid(), 'Image submission unconfirmed. ' + (error?.message || 'Check Jobs before retrying.'));
      });
    };
    setVoiceImageDraft(createSpokenImageDraft(command.prompt, command.requestedModel, sameCall, submit));
  }

  // Send message inside Live Call
  const handleSendCallMessage = async (
    overrideText?: string,
    voiceMeta?: {
      rawTranscript?: string;
      speechStartedAt?: number;
      transcriptCommittedAt?: number;
    },
  ) => {
    const text = (overrideText || callInput).trim();
    const requestedLanguage=requestedCallLanguage(text,callPreferencesRef.current);
    if(requestedLanguage)updateCallPreferences(requestedLanguage,false);
    const activePersona=callPersonaRef.current;
    const selectedVoiceEngine=selectedVoiceEngineRef.current, voiceLlmModel=voiceLlmModelRef.current;
    if (!text || !isCallActiveRef.current) return;
    voiceRecheckRef.current.reset();verificationRef.current?.abort();verificationRef.current=null;setVerifyingSpeech(false);setTranscriptionNotice('');
    if (voiceCallBusyRef.current || isAgentSpeakingRef.current) {
      console.log('[Call Voice] ⚡ New turn interrupted the active response');
      interruptPersona();
    }

    // Typed turns and fast follow-up speech must cancel every part of the old
    // response, including already-queued TTS segments.
    if (activeCallAbortControllerRef.current) {
      try { activeCallAbortControllerRef.current.abort(); } catch {}
      activeCallAbortControllerRef.current = null;
    }
    rememberPersonaSpeech();
    currentPersonaSpeechRef.current = '';

    voiceCallBusyRef.current = true;
    setPendingVoiceConfirmation(null);
    const callTurnId = ++callTurnIdRef.current;
    callVideo.reactions.listen(text);
    const memoryWriteScope = capturePersonaMemoryWriteScope(activePersona.id);
    isAgentSpeakingRef.current = false;
    restartSpeechRecognition();

    const turnTiming: VoiceTurnTiming = {
      speechStartedAt: voiceMeta?.speechStartedAt,
      transcriptCommittedAt: voiceMeta?.transcriptCommittedAt,
      requestStartedAt: performance.now(),
    };
    let latencyRecorded = false;
    const recordFirstAudioLatency = () => {
      if (latencyRecorded) return;
      latencyRecorded = true;
      turnTiming.firstAudioAt = performance.now();
      setLastVoiceLatency(summarizeVoiceLatency(turnTiming));
    };

    const watchdogTimer = setTimeout(() => {
      if (voiceCallBusyRef.current && callTurnId === callTurnIdRef.current) {
        console.warn('[Call Watchdog] ⏰ Request timed out, auto-recovering...');
        callTurnIdRef.current += 1;
        try { activeCallAbortControllerRef.current?.abort(); } catch {}
        activeCallAbortControllerRef.current = null;
        isAgentSpeakingRef.current = false;
        voiceCallBusyRef.current = false;
        if (isCallActiveRef.current) {
          setCallStatus('listening');
          restartSpeechRecognition();
        }
      }
    }, 20000);

    // Stop any currently playing persona audio
    if (audioRef.current) {
      try { audioRef.current.pause(); audioRef.current.src = ''; } catch {}
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    
    setCallInput('');

    const sentCallAttachment = chatAttachment;
    setChatAttachment(null);
    
    const userMsg: CallTranscriptItem & { attachment?: typeof sentCallAttachment } = {
      id: uid(),
      role: 'user',
      type: 'text',
      content: text,
      source: voiceMeta?.rawTranscript ? 'voice' : 'typed',
      rawContent: voiceMeta?.rawTranscript,
    };
    if (sentCallAttachment) {
      userMsg.attachment = sentCallAttachment;
    }
    const updatedHistory = [...callTranscriptRef.current.filter(t => t.content.indexOf('Calling') !== 0), userMsg];
    callTranscriptRef.current = updatedHistory;
    setCallTranscript(updatedHistory);
    appendConversationMessages([{
      id: userMsg.id,
      callId: reelCallId.current,
      role: 'user',
      type: 'text',
      content: text,
      timestamp: new Date(),
      source: userMsg.source === 'voice' ? 'voice' : 'text',
      rawContent: voiceMeta?.rawTranscript,
      ...(sentCallAttachment ? { attachment: sentCallAttachment } : {}),
    }]);
    
    const rawTurn = voiceMeta?.rawTranscript || text;
    const parsed = spokenImageCommand(rawTurn);
    const portrait = parsed.kind === 'none' ? callPortrait(rawTurn) : null;
    const command = portrait ?? parsed;
    const oldMediaDraft = resolveVoiceMediaDraft(text, updatedHistory);
    const needsImageClarification = oldMediaDraft.type === 'image'
      && (oldMediaDraft.status === 'ready' || oldMediaDraft.status === 'waiting')
      && !isConversationalMediaMention(text);
    if (command.kind !== 'none' || needsImageClarification) {
      clearTimeout(watchdogTimer);
      voiceCallBusyRef.current = false;
      setCallStatus('listening');
      restartSpeechRecognition();
      reviewCallImage(rawTurn, command, callTurnId, undefined, !!portrait);
      return;
    }

    setCallStatus('thinking');

    try {
      const personaMemories = loadPersonaMemories(activePersona.id);
      const creator = getCreatorProfile();
      // Voice turns use only the active call transcript. Mixing a one-word
      // acknowledgement with account-wide semantic history let an old image
      // request become the apparent current instruction (for example, "Yeah"
      // was interpreted as approval of a request from an earlier chat).
      const conversationContext = buildVoiceConversationHistory(updatedHistory, text, {
        maxMessages: 64,
      });
      const activeCallIds = new Set(updatedHistory.map(message => message.id));
      const recalledConversation = selectGroundedVoiceRecall(
        searchConversationMemories(activePersona.id, text, 12),
        activeCallIds,
      );
      const recalledConversationMemory = recalledConversation.length > 0
        ? [`PAST USER CONTEXT:\n${recalledConversation.map(record => (
            `${creator.name || getStoredUserName()}: ${record.content}`
          )).join('\n')}`]
        : [];
      const voiceMemories = [...personaMemories, ...recalledConversationMemory];

      const controller = new AbortController();
      activeCallAbortControllerRef.current = controller;

      let streamedReply = '';
      let speechBuffer = '';
      let streamMetadata: any = {};
      let streamingSpeechQueued = false;
      let streamingAudioPlayed = false;
      let terminalTtsError: string | undefined;
      let streamingPlayback = Promise.resolve();
      const targetVoiceRouting = studioVoice(activePersona, selectedVoiceEngine);
      const wholeReply = usesWholeReply(targetVoiceRouting.voiceModel);

      const reportTerminalTtsError = (message: string) => {
        if (terminalTtsError) return;
        terminalTtsError = message;
        const errorId = `voice-routing-error-${callTurnId}`;
        setCallTranscript(prev => prev.some(item => item.id === errorId)
          ? prev
          : [...prev, { id: errorId, role: 'persona', type: 'error', content: message }]);
        toast.error(message, { id: 'persona-voice-unavailable', duration: 7000 });
      };

      const synthesizeSpeechSegment = async (segment: string, emotion: VoiceEmotion, opening = false): Promise<HTMLAudioElement | undefined> => {
        if (terminalTtsError) return undefined;
        try {
          const isEleven = targetVoiceRouting.voiceModel.startsWith('eleven');
          const response = await authFetch('/api/generate-speech', {
            method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
            body:JSON.stringify({
              ...studioSpeechRequest(targetVoiceRouting, segment, emotion, callVideo.reactions.active()),
              videoBeat: callVideo.reactions.voiceBeat(emotion, opening),
            }),
          });
          if(isEleven && targetVoiceRouting.voiceId) return await createStreamingSpeech(response,targetVoiceRouting.voiceId,controller.signal,targetVoiceRouting.voiceModel);
          const data=await response.json();
          if(!response.ok || !data.audioUrl)throw new Error(data.error || 'Selected voice unavailable.');
          if(data.voiceId && data.voiceId!==targetVoiceRouting.voiceId)throw new Error('The returned voice does not match the selection.');
          return new Audio(data.audioUrl);
        } catch(error:any) {
          if(controller.signal.aborted || callTurnId !== callTurnIdRef.current || error?.name==='AbortError')return undefined;
          reportTerminalTtsError(error?.message || 'The selected voice is unavailable. Your saved voice is unchanged.');
          return undefined;
        }
      };

      const playPreparedSegment = async (segment: string, audioPromise: Promise<HTMLAudioElement | undefined>, emotion: VoiceEmotion, playbackAttempt = 0): Promise<void> => {
        const preparedAudio = await audioPromise.catch(() => undefined);
        if (!preparedAudio || controller.signal.aborted || callTurnId !== callTurnIdRef.current || !isCallActiveRef.current) return;
        callVideo.reactions.reply(segment);

        let playbackStarted = false;
        let playbackBlocked = false;
        const playedToEnd = await new Promise<boolean>((resolve) => {
          const audio = needsReusableCallAudio()?callAudioPlaybackRef.current.prepare(preparedAudio):preparedAudio;
          setStudioTempo(audio,targetVoiceRouting.voiceModel,studioTempo(targetVoiceRouting.persona));
          audioRef.current = audio; prepareReplyPlayer(audioRef, audio);
          reelCapture.current?.player(audio);
          audio.volume = 1;
          let settled = false;

          const finish = (completed = false) => {
            if (settled) return;
            settled = true;
            controller.signal.removeEventListener('abort', onAbort);
            if (audioRef.current === audio) audioRef.current = null;
            resolve(completed);
          };
          const onAbort = () => {
            try {
              audio.pause();
              audio.currentTime = 0;
              audio.src = '';
            } catch {}
            finish(false);
          };

          controller.signal.addEventListener('abort', onAbort, { once: true });
          audio.onended = () => finish(true);
          audio.onerror = () => finish(false);
          audio.onplay = () => {
            setVoicePlaybackNotice('');
            playbackStarted = true;
            streamingAudioPlayed = true;
            recordFirstAudioLatency();
            personaSpeakingStartTimeRef.current = Date.now();
            setCallStatus('speaking');
            isAgentSpeakingRef.current = true;
            // Let a new committed transcript barge in while this phrase plays.
            voiceCallBusyRef.current = false;
            if (!isMutedRef.current) restartSpeechRecognition();
          };

          audio.play().catch((error) => {if(error?.name==='NotAllowedError'){setVoicePlaybackNotice('Call audio is blocked. Tap Enable call audio to hear the persona.');playbackBlocked=true;}finish(false);});
        });

        if (wholeReply) {
          if (!playedToEnd && !playbackBlocked && !controller.signal.aborted && callTurnId === callTurnIdRef.current && isCallActiveRef.current) {
            reportTerminalTtsError('Voice playback stopped. You can read the full reply in chat.');
          }
          return;
        }
        // A temporary CDN/audio-element failure should not silently remove the
        // final phrase. Re-synthesize and replay that phrase once.
        if (!playedToEnd && !playbackStarted && !playbackBlocked && !terminalTtsError && playbackAttempt === 0 && !controller.signal.aborted && callTurnId === callTurnIdRef.current) {
          await playPreparedSegment(segment, synthesizeSpeechSegment(segment, emotion), emotion, 1);
        }
      };

      const queueSpeechSegment = (segment: string) => {
        const cleanSegment = segment.replace(/\s+/g, ' ').trim();
        if (!speakerOn || !cleanSegment || controller.signal.aborted || callTurnId !== callTurnIdRef.current) return;
        // Prefetched sentences should not change the face until they play.
        const opening = !streamingSpeechQueued;
        const videoTone = callVideo.reactions.reply(cleanSegment, opening);
        streamingSpeechQueued = true;
        if (targetVoiceRouting.voiceModel === 'fal_maya_stream') {
          streamingPlayback = streamingPlayback.then(async () => {
            try {
              if (controller.signal.aborted || callTurnId !== callTurnIdRef.current) return;
              callVideo.reactions.reply(cleanSegment);
              const played = await playMayaSpeechStream(cleanSegment, targetVoiceRouting, controller, () => {
                setVoicePlaybackNotice('');
                streamingAudioPlayed = true;
                recordFirstAudioLatency();
                personaSpeakingStartTimeRef.current = Date.now();
                setCallStatus('speaking');
                isAgentSpeakingRef.current = true;
                voiceCallBusyRef.current = false;
                if (!isMutedRef.current) restartSpeechRecognition();
              });
              streamingAudioPlayed ||= played;
            } catch (error: any) {
              if (error?.name === 'AbortError') throw error;
              stopStreamingAudio();
              reportTerminalTtsError('The selected Maya voice is unavailable. No replacement voice was used.');
            }
          });
          return;
        }
        const emotion = videoTone ?? (wholeReply ? 'neutral' : inferVoiceEmotion(cleanSegment));
        const audioPromise = synthesizeSpeechSegment(cleanSegment, emotion, opening);
        streamingPlayback = streamingPlayback.then(() => playPreparedSegment(cleanSegment, audioPromise, emotion));
      };

      const flushSpeechBuffer = () => {
        const finalSegment = speechBuffer.replace(/\s+/g, ' ').trim();
        speechBuffer = '';
        if (finalSegment) queueSpeechSegment(finalSegment);
      };

      const earlySpeech = callVideo.reactions.active() && targetVoiceRouting.voiceId &&
        targetVoiceRouting.voiceModel.startsWith('eleven')
        ? videoSpeechOpening(controller.signal, queueSpeechSegment) : undefined;
      const res = await authFetch('/api/agent/voice-chat-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activePersona,
          videoCall: callVideo.reactions.active(),
          creatorProfile: creator,
          userName: creator.name || getStoredUserName(),
          attachedImage: sentCallAttachment?.type === 'image' ? sentCallAttachment.base64 : undefined,
          userMessage: text,
          messages: conversationContext.map(m => ({
            id: m.id,
            role: m.role === 'user' ? 'user' : 'model',
            content: m.type === 'image' 
              ? `[Persona generated and sent a photo of herself: "${m.prompt || 'photo requested by user'}". User is looking at the photo on screen.]` 
              : m.type === 'video'
              ? `[Persona generated and sent a video clip to the user's screen.]`
              : m.content,
            source: m.source,
            timestamp: m.timestamp,
          })),
          priorChatHistory: [],
          memories: voiceMemories,
          voiceLlmModel,
          voiceId: targetVoiceRouting.voiceId,
          voiceReference: wholeReply ? undefined : targetVoiceRouting.voiceReference,
          voiceModel: targetVoiceRouting.voiceModel,
          ttsModel: targetVoiceRouting.voiceModel,
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed streaming call dialogue response');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let eventBuffer = '';
      const processVoiceStreamPayload = (payloadText: string) => {
        if (controller.signal.aborted || callTurnId !== callTurnIdRef.current || !isCallActiveRef.current) return;
        const payload = JSON.parse(payloadText);
        if (payload.error) throw new Error(payload.error);
        if (payload.text && !payload.done) {
          if (payload.reaction) callVideo.reactions.interpret(payload.reaction);
          if (turnTiming.firstTextAt === undefined) {
            turnTiming.firstTextAt = performance.now();
          }
          streamedReply += payload.text;
          speechBuffer += payload.text;
          earlySpeech?.offer(payload.text, payload.reviewed);
          if (!wholeReply && /[.!?؟]["'”’]?\s*$/.test(speechBuffer)) flushSpeechBuffer();
          currentPersonaSpeechRef.current = streamedReply.toLowerCase().trim();
        }
        if (payload.done) {
          streamMetadata = payload;
          if (payload.provider) {
            setLastVoiceRoute({
              provider: String(payload.provider),
              requestedModel: String(payload.requestedModel || voiceLlmModel),
            });
          }
        }
      };
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        eventBuffer += decoder.decode(value, { stream: true });
        const drained = drainSseData(eventBuffer);
        eventBuffer = drained.remainder;
        drained.data.forEach(processVoiceStreamPayload);
      }
      eventBuffer += decoder.decode();
      drainSseData(eventBuffer, true).data.forEach(processVoiceStreamPayload);
      if (!wholeReply) flushSpeechBuffer();

      const data = {
        ...streamMetadata,
        text: finalStudioText(streamMetadata, streamedReply, wholeReply),
      };
      if (!data.text) throw new Error('The streaming voice response was empty');
      if (turnTiming.firstTextAt === undefined) {
        turnTiming.firstTextAt = performance.now();
      }
      
      clearTimeout(watchdogTimer);

      if (callTurnId !== callTurnIdRef.current) {
        return;
      }

      // If call was ended while we were waiting for network response, do NOT play audio
      if (!isCallActiveRef.current) {
        voiceCallBusyRef.current = false;
        isAgentSpeakingRef.current = false;
        return;
      }

      // The user's deterministic request—not a model-suggested action—owns
      // whether the client may spend money and create media.
      const voiceMediaConversationOnly = isConversationalMediaMention(text);
      const voiceMediaDraft = resolveVoiceMediaDraft(text, updatedHistory);
      const incompleteVoiceMediaRequest = voiceMediaDraft.status === 'ready'
        ? undefined
        : detectIncompleteMediaCreationRequest(text);
      const isVoiceVideoIntent = !voiceMediaConversationOnly && voiceMediaDraft.status === 'ready' && voiceMediaDraft.type === 'video';

      let reply = data.text || data.reply || "Mm—what's up?";
      if (isVoiceVideoIntent && (/^(?:generating|creating|rendering|loading|producing|processing|taking)\s+(?:image|photo|video|picture|visual|content|look|selfie)/i.test(reply) || /^take a look at this (?:image|photo|picture)/i.test(reply))) {
        reply = voiceMediaReply('start','video',text,updatedHistory);
      }
      if (wholeReply) {
        currentPersonaSpeechRef.current = reply.toLowerCase().trim();
        queueSpeechSegment(earlySpeech?.finish(reply) ?? reply);
      }
      const personaMsg = { id: uid(), role: 'persona' as const, type: 'text' as const, content: reply };
      
      // Auto-extract and save user memory if user introduced new facts
      if (text.length > 5 && isDurablePersonaMemoryText(text)) {
        savePersonaMemory(activePersona.id, text, memoryWriteScope);
      }
      
      appendConversationMessages([{
        id: personaMsg.id,
        callId: reelCallId.current,
        role: 'persona',
        type: 'text',
        content: reply,
        timestamp: new Date(),
        source: 'voice',
      }]);

      // Voice-call image edits may only inherit media from this active call (or
      // an explicitly attached generated image), never from archived chats.
      if (incompleteVoiceMediaRequest) {
        // Do not let an older completed asset look like the answer to the new,
        // still-underspecified request while we ask the user for details.
        setActiveCallMedia(null);
      }
      if (isVoiceVideoIntent) {
        const mediaType = 'video' as const;
        setActiveCallMedia(null);
        const loadingMsgId = uid();
        const callGenerationLabel = voiceMediaReply('loading',mediaType,text,updatedHistory);
        setCallTranscript(prev => [...prev, personaMsg, {
          id: loadingMsgId,
          role: 'persona',
          type: 'loading',
          content: callGenerationLabel,
        }]);
        const exactMediaRequest = voiceMediaDraft.prompt || String(data.action?.prompt || text).trim();
        const rawMediaPrompt = exactMediaRequest || `${activePersona.name}, ${activePersona.niche}, cinematic motion video clip`;
        const modelSelection = resolveMediaModelFromPrompt(
          rawMediaPrompt,
          videoModels,
          mediaType,
        );
        const mediaPrompt = modelSelection.prompt;
        const requestPrompt = mediaPrompt;
        const requestedModelId = modelSelection.explicit && modelSelection.matched
          ? modelSelection.modelId
          : selectedVideoModelId || DEFAULT_VIDEO_MODEL_ID;
        const extraImages = [
          sentCallAttachment?.type === 'image' && !sentCallAttachment.sourceMessageId ? sentCallAttachment.base64 : undefined,
          !sentCallAttachment && lastUploadedReference ? lastUploadedReference : undefined,
        ].filter((value): value is string => Boolean(value));

        const mediaRequest = modelSelection.explicit && !modelSelection.matched
          ? Promise.reject(new Error(
              `I couldn't find “${modelSelection.requestedText}” in your available ${mediaType} models. Try another model name or choose one in AI Settings.`,
            ))
          : requestPersonaMediaJob({
              ...reviewSelection(mediaType),
              type: mediaType,
              persona: activePersona,
              prompt: requestPrompt,
              imageModelId: selectedEditModelId || automatic('image',readMode(),false),
              videoModelId: requestedModelId,
              aspectRatio: '9:16',
              allowNsfw: readMode().adult,
              strictFidelity: strictMediaFidelity,
              additionalImages: extraImages.length > 0 ? extraImages : undefined,
              creatorProfile: creator,
            });

        void mediaRequest.then(result => {
          const localizedResult = /^Done — I made that (?:image|video)/.test(result.message||'')?voiceMediaReply('complete',mediaType,text,updatedHistory):result.message;
          const resultText = modelSelection.explicit && modelSelection.matched
            ? `${localizedResult} ${/[\u0600-\u06ff]/.test(localizedResult||'')?'الموديل:':'Used'} ${result.model || modelSelection.modelName}.`
            : localizedResult;
          const mediaMessage = {
            id: uid(),
            role: 'persona' as const,
            type: mediaType,
            content: result.url!,
            prompt: requestPrompt,
            participants: result.participants,
            modelId: requestedModelId,
            modelName: result.model,
          };
          const resultMessage = { id: uid(), role: 'persona' as const, type: 'text' as const, content: resultText };
          setActiveCallMedia({ type: mediaType, url: result.url!, prompt: requestPrompt, messageId: mediaMessage.id });
          setCallTranscript(prev => [
            ...prev.map(m => m.id === loadingMsgId ? mediaMessage : m),
            resultMessage,
          ]);
          appendConversationMessages([
            { ...mediaMessage, timestamp: new Date(), source: 'voice' },
            { ...resultMessage, timestamp: new Date(), source: 'voice' },
          ]);
          if (callTurnId === callTurnIdRef.current && isCallActiveRef.current) {
            streamingPlayback.then(() => playTTS(resultText, undefined, targetVoiceRouting)).catch(() => {});
          }
        }).catch(err => {
          const failureMessage = err?.message || `I couldn't finish that ${mediaType}.`;
          setCallTranscript(prev => prev.map(m => m.id === loadingMsgId ? { ...m, type: 'error', content: failureMessage } : m));
          appendConversationMessages([{
            id: uid(),
            role: 'persona',
            type: 'text',
            content: failureMessage,
            timestamp: new Date(),
            source: 'voice',
          }]);
          if (callTurnId === callTurnIdRef.current && isCallActiveRef.current) {
            streamingPlayback.then(() => playTTS(failureMessage, undefined, targetVoiceRouting)).catch(() => {});
          }
        });
      } else {
        setCallTranscript(prev => [...prev, personaMsg]);
      }
      
      if (!wholeReply && data.audioUrl && isCallActiveRef.current) {
        currentPersonaSpeechRef.current = reply.toLowerCase().trim();
        setCallStatus('thinking');
        isAgentSpeakingRef.current = false;
        voiceCallBusyRef.current = true;

        // Stop any currently playing audio instance to prevent overlapping voices
        const existingAudio = audioRef.current as HTMLAudioElement | null;
        if (existingAudio) {
          try {
            existingAudio.pause();
            existingAudio.currentTime = 0;
            existingAudio.src = '';
          } catch {}
          audioRef.current = null;
        }

        const preparedAudio = new Audio(data.audioUrl);
        const audio = needsReusableCallAudio()?callAudioPlaybackRef.current.prepare(preparedAudio):preparedAudio;
        setStudioTempo(audio,targetVoiceRouting.voiceModel,studioTempo(targetVoiceRouting.persona));
        audioRef.current = audio; prepareReplyPlayer(audioRef, audio);
        reelCapture.current?.player(audio);
        audio.src = data.audioUrl;
        audio.volume = 1.0;
        audio.onplay = () => {
          if (callTurnId !== callTurnIdRef.current || !isCallActiveRef.current) {
            try { audio.pause(); audio.src = ''; } catch {}
            return;
          }
          setVoicePlaybackNotice('');
          recordFirstAudioLatency();
          setCallStatus('speaking');
          isAgentSpeakingRef.current = true;
          voiceCallBusyRef.current = false;
          personaSpeakingStartTimeRef.current = Date.now();
          if (!isMutedRef.current) restartSpeechRecognition();
        };

        let callAudioSettled = false;
        const onCallAudioEnded = () => {
          if (callAudioSettled) return;
          callAudioSettled = true;
          if (audioRef.current === audio) audioRef.current = null;
          setTimeout(() => {
            if (!isCallActiveRef.current || callTurnId !== callTurnIdRef.current) return;
            isAgentSpeakingRef.current = false;
            voiceCallBusyRef.current = false;
            rememberPersonaSpeech();
            currentPersonaSpeechRef.current = '';
            setCallStatus('listening');
            restartSpeechRecognition();
          }, 120);
        };

        audio.onended = onCallAudioEnded;

        audio.onerror = () => {
          if (audioRef.current === audio) audioRef.current = null;
          onCallAudioEnded();
        };

        setCallTranscript(prev => {
          if (prev.some(m => m.id === personaMsg.id)) return prev;
          return [...prev, personaMsg];
        });

        if (isCallActiveRef.current) {
          try {
            await audio.play();
          } catch (pErr: any) {
            if(pErr?.name==='NotAllowedError')setVoicePlaybackNotice('Call audio is blocked. Tap Enable call audio to hear the persona.');
            if (pErr?.name !== 'AbortError') {
              console.warn('[Audio Play Error]:', pErr);
            }
            if (audioRef.current === audio) audioRef.current = null;
            onCallAudioEnded();
          }
        }
      } else if (streamingSpeechQueued && isCallActiveRef.current) {
        await streamingPlayback;
        if (callTurnId !== callTurnIdRef.current || !isCallActiveRef.current) return;
        if (terminalTtsError) {
          isAgentSpeakingRef.current = false;
          voiceCallBusyRef.current = false;
          currentPersonaSpeechRef.current = '';
          setCallStatus('listening');
          restartSpeechRecognition();
        } else if (!streamingAudioPlayed && !wholeReply) {
          await playTTS(reply, () => {
            recordFirstAudioLatency();
            setCallStatus('speaking');
            isAgentSpeakingRef.current = true;
          }, targetVoiceRouting);
        } else {
          isAgentSpeakingRef.current = false;
          voiceCallBusyRef.current = false;
          rememberPersonaSpeech();
          currentPersonaSpeechRef.current = '';
          setCallStatus('listening');
          restartSpeechRecognition();
        }
      } else if (isCallActiveRef.current) {
        setCallTranscript(prev => {
          if (prev.some(m => m.id === personaMsg.id)) return prev;
          return [...prev, personaMsg];
        });
        await playTTS(reply, () => {
          if (!isCallActiveRef.current) return;
          recordFirstAudioLatency();
          setCallStatus('speaking');
          isAgentSpeakingRef.current = true;
        }, targetVoiceRouting);
      }
    } catch (err: any) {
      clearTimeout(watchdogTimer);
      // Never let a cancelled stream clear the next turn or play a delayed opening.
      if (callTurnId !== callTurnIdRef.current) return;
      activeCallAbortControllerRef.current?.abort();
      interruptVideoReply(audioRef);
      if (err?.name !== 'AbortError') {
        console.error('[Call Voice Network Error, recovering]:', err);
      }
      isAgentSpeakingRef.current = false;
      voiceCallBusyRef.current = false;
      if (isCallActiveRef.current) {
        setCallStatus('listening');
        if (!callRecRef.current && !isMutedRef.current) {
          restartSpeechRecognition();
        }
      }
    }
  };

  const saveInlineVoiceCorrection = (item: CallTranscriptItem) => {
    const intended = voiceCorrectionDraft.replace(/\s+/g, ' ').trim();
    const heard = (item.rawContent || item.content).replace(/\s+/g, ' ').trim();
    if (!heard || !intended) return;

    updateVoiceAccuracyProfile(profile => {
      const focusedCorrections = deriveCalibrationCorrections(heard, intended);
      if (focusedCorrections.length === 0) return saveVoiceCorrection(profile, heard, intended);
      return focusedCorrections.reduce(
        (next, correction) => saveVoiceCorrection(next, correction.heard, correction.intended),
        profile,
      );
    });
    setCallTranscript(prev => prev.map(entry => entry.id === item.id ? { ...entry, content: intended } : entry));
    const next = messagesRef.current.map(entry => entry.id === item.id ? { ...entry, content: intended } : entry);
    messagesRef.current = next;
    setMessages(next);
    saveHistory(selectedPersonaId, next);
    const updated = next.find(entry => entry.id === item.id);
    if (updated) archiveConversationRecords(selectedPersonaId, [updated] as ConversationRecord[]);
    setEditingVoiceTranscriptId(null);
    setVoiceCorrectionDraft('');
    toast.success('Voice correction learned for future requests.');
  };

  const saveManualVoiceCorrection = () => {
    const heard = manualHeardDraft.replace(/\s+/g, ' ').trim();
    const intended = manualIntendedDraft.replace(/\s+/g, ' ').trim();
    if (!heard || !intended) return;
    updateVoiceAccuracyProfile(profile => saveVoiceCorrection(profile, heard, intended));
    setManualHeardDraft('');
    setManualIntendedDraft('');
    toast.success('Pronunciation added to your personal vocabulary.');
  };

  const clearVoiceEnrollmentTimers = () => {
    if (voiceEnrollmentTimerRef.current) {
      clearInterval(voiceEnrollmentTimerRef.current);
      voiceEnrollmentTimerRef.current = null;
    }
    if (voiceEnrollmentFinishRef.current) {
      clearTimeout(voiceEnrollmentFinishRef.current);
      voiceEnrollmentFinishRef.current = null;
    }
  };

  const finishVoiceEnrollment = () => {
    clearVoiceEnrollmentTimers();
    voiceEnrollmentActiveRef.current = false;
    setVoiceEnrollmentSeconds(0);
    const profile = createVoiceIdentityProfile(voiceEnrollmentFramesRef.current);
    voiceEnrollmentFramesRef.current = [];
    if (!profile) {
      setVoiceEnrollmentStatus('error');
      if (!isCallActiveRef.current) stopVadInterruptionMonitor();
      toast.error('I could not capture enough clear speech. Try again in a quieter room.');
      return;
    }
    voiceIdentityProfileRef.current = profile;
    setVoiceIdentityProfile(profile);
    setVoiceEnrollmentStatus('ready');
    accountLocalStorage.setItem(VOICE_IDENTITY_STORAGE_KEY, JSON.stringify(profile));
    accountLocalStorage.setItem(VOICE_IDENTITY_ONBOARDING_STORAGE_KEY, '1');
    if (!isCallActiveRef.current) stopVadInterruptionMonitor();
    toast.success('Your voice is enrolled. Speaker Lock is now active.');
  };

  const cancelVoiceEnrollment = (quiet = false) => {
    clearVoiceEnrollmentTimers();
    voiceEnrollmentActiveRef.current = false;
    voiceEnrollmentFramesRef.current = [];
    setVoiceEnrollmentSeconds(0);
    setVoiceEnrollmentStatus(voiceIdentityProfileRef.current ? 'ready' : 'idle');
    if (!isCallActiveRef.current) stopVadInterruptionMonitor();
    if (!quiet) toast('Voice enrollment cancelled.');
  };

  const startVoiceEnrollment = async () => {
    cancelVoiceCalibration();
    cancelVoiceEnrollment(true);
    if (isCallActiveRef.current) interruptPersona();
    voiceFeatureFramesRef.current = [];
    voiceEnrollmentFramesRef.current = [];
    voiceEnrollmentActiveRef.current = true;
    setVoiceEnrollmentStatus('recording');
    setVoiceEnrollmentSeconds(8);
    setPendingVoiceConfirmation(null);
    setCallInput('');
    if (isCallActiveRef.current) setCallStatus('listening');

    const microphoneReady = await startVadInterruptionMonitor(true);
    if (!voiceEnrollmentActiveRef.current) {
      if (!isCallActiveRef.current) stopVadInterruptionMonitor();
      return;
    }
    if (!microphoneReady) {
      voiceEnrollmentActiveRef.current = false;
      setVoiceEnrollmentSeconds(0);
      setVoiceEnrollmentStatus('error');
      toast.error('Microphone access is needed to enroll your voice.');
      return;
    }

    voiceEnrollmentTimerRef.current = setInterval(() => {
      setVoiceEnrollmentSeconds(seconds => Math.max(0, seconds - 1));
    }, 1000);
    voiceEnrollmentFinishRef.current = setTimeout(finishVoiceEnrollment, 8000);
  };

  const toggleVoiceIdentityLock = () => {
    const current = voiceIdentityProfileRef.current;
    if (!current) return;
    const next = { ...current, enabled: !current.enabled };
    voiceIdentityProfileRef.current = next;
    setVoiceIdentityProfile(next);
    accountLocalStorage.setItem(VOICE_IDENTITY_STORAGE_KEY, JSON.stringify(next));
    toast.success(next.enabled ? 'Speaker Lock enabled.' : 'Speaker Lock paused.');
  };

  const removeVoiceIdentityProfile = () => {
    cancelVoiceEnrollment(true);
    voiceIdentityProfileRef.current = null;
    setVoiceIdentityProfile(null);
    setVoiceEnrollmentStatus('idle');
    setLastSpeakerMatchScore(null);
    accountLocalStorage.removeItem(VOICE_IDENTITY_STORAGE_KEY);
    toast.success('Voice profile removed.');
  };

  const startVoiceCalibration = () => {
    cancelVoiceEnrollment(true);
    interruptPersona();
    setCalibrationCapture(null);
    setCalibrationStep(0);
    calibrationStepRef.current = 0;
    setPendingVoiceConfirmation(null);
    setCallInput('');
    setCallStatus('listening');
  };

  const acceptCalibrationCapture = () => {
    if (!calibrationCapture || calibrationStep === null) return;
    const isLastStep = calibrationStep >= VOICE_CALIBRATION_SENTENCES.length - 1;
    updateVoiceAccuracyProfile(profile => {
      let next = addVoiceTerms(profile, VOICE_CALIBRATION_TERMS);
      for (const correction of calibrationCapture.corrections) {
        next = saveVoiceCorrection(next, correction.heard, correction.intended);
      }
      return isLastStep
        ? { ...next, calibrationCompletedAt: new Date().toISOString() }
        : next;
    });
    setCalibrationCapture(null);
    if (isLastStep) {
      setCalibrationStep(null);
      calibrationStepRef.current = null;
      toast.success('Voice calibration complete. New hints apply on your next call.');
    } else {
      setCalibrationStep(step => step === null ? null : step + 1);
    }
  };

  const cancelVoiceCalibration = () => {
    setCalibrationStep(null);
    calibrationStepRef.current = null;
    setCalibrationCapture(null);
  };

  const confirmPendingVoiceRequest = () => {
    const transcript = pendingVoiceConfirmation;
    if (!transcript) return;
    setPendingVoiceConfirmation(null);
    setCallInput('');
    void handleSendCallMessage(transcript, { rawTranscript: transcript });
  };

  const lastCallEndedAtRef = useRef<number>(0);

  // Dynamic context-aware greeting generator that picks up from last conversation
  const fetchDynamicGreeting = useCallback(async (persona: Persona, mode: 'voice' | 'chat'): Promise<string> => {
    const creator = getCreatorProfile();
    const cName = creator?.name || 'Creator';
    const isAdultOrFlirty = (persona.niche || '').toLowerCase().includes('adult') || 
                            (persona.tone || '').toLowerCase().includes('seductive') || 
                            (persona.tone || '').toLowerCase().includes('flirty') ||
                            (persona.tone || '').toLowerCase().includes('playful');

    const timeSinceLastSec = lastCallEndedAtRef.current > 0 ? Math.floor((Date.now() - lastCallEndedAtRef.current) / 1000) : 999999;
    const isRecentContinuation = timeSinceLastSec < 600;

    const continuationPool = [
      `Oh—there you are.`,
      `Mm, hey. We got cut off.`,
      `Hey—where were we?`,
      `Oh, hey. You're back.`
    ];

    const intimatePools = [
      `Mm, hey you.`,
      `Hey, ${cName}.`,
      `Oh, hi. You okay?`,
      `Hey—you good?`
    ];

    const luxuryPools = [
      `Hey, ${cName}. What's up?`,
      `Oh, hey.`,
      `Mm, hi. How're you?`,
      `Hey—good to hear you.`
    ];

    const fallbackPool = recognitionLanguage(persona).scribe === 'ar'
      ? (isRecentContinuation ? ['أهلاً، رجعنا. وين كنا؟'] : ['أهلاً، كيفك؟'])
      : isRecentContinuation ? continuationPool : (isAdultOrFlirty ? intimatePools : luxuryPools);
    const fallbackGreeting = fallbackPool[Math.floor(Math.random() * fallbackPool.length)];

    try {
      const res = await authFetch('/api/persona-greeting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persona,
          creatorProfile: creator,
          // A call greeting must not resume or imply consent to an old media
          // request. Durable memories remain available after the user states a
          // meaningful new turn; the greeting itself stays socially neutral.
          priorChatHistory: [],
          memories: [],
          mode,
          timeSinceLastInteractionSeconds: timeSinceLastSec,
          voiceLlmModel,
        }),
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const d = await res.json() as { greeting?: string };
        if (d?.greeting && d.greeting.length > 5) {
          return enforceGreetingLanguage(d.greeting, persona, isRecentContinuation);
        }
      }
    } catch (e) {
      console.warn('[Dynamic Greeting] Using contextual fallback greeting:', e);
    }
    return fallbackGreeting;
  }, [voiceLlmModel]);

  // Start Hands-Free Live Call with Interruption support
  const handleStartCall = async () => {
    if (accountLocalStorage.getItem(cloneOnlyKey(activePersona.id)) === '1') {
      setShowSpeakerLockSetup(false);
      setNativeCallRequest(value => value + 1);
      return;
    }
    try{updateCallPreferences(normalizeCallPreferences(JSON.parse(accountLocalStorage.getItem(`voice-call-preferences_${activePersona.id}`)||'null')),false);}catch{}
    setShowSpeakerLockSetup(false);
    const engine = selectedVoiceEngineRef.current;
    if (missingStudioVoice(engine)) { setNativeCallRequest(n=>n+1); return; }
    const binding = studioVoice(callPersonaRef.current, engine);
    pinnedVoice.current = usesWholeReply(binding.voiceModel) ? binding : null;
    voiceSessionEpochRef.current++;voiceRecheckRef.current.reset();
    const greetingTurnId = ++callTurnIdRef.current;
    reelCallId.current=crypto.randomUUID();
    setIsCallActive(true);
    setActiveCallMedia(null);
    isCallActiveRef.current = true;
    lastCommittedTranscriptRef.current = { text: '', at: 0 };
    scribeFailureCountRef.current = 0;
    clearPendingRealtimeTranscript();
    voiceSpeechStartedAtRef.current = null;
    browserPendingTranscriptRef.current = { text: '', updatedAt: 0 };
    setLastVoiceLatency(null);
    setPendingVoiceConfirmation(null);
    setEditingVoiceTranscriptId(null);
    cancelVoiceCalibration();
    cancelVoiceEnrollment(true);
    setIgnoredSpeakerCount(0);
    setLastSpeakerMatchScore(null);
    setVoicePlaybackNotice('');
    setCallStatus('connecting');
    lastCapturedTurnRef.current=Date.now();setTranscriptionNotice('');setPronunciationCandidate(null);
    setCallDuration(0);
    isAgentSpeakingRef.current = false;
    voiceCallBusyRef.current = true;

    // Unlock HTML5 audio context directly inside user click gesture
    try {
      callAudioPlaybackRef.current.stop();
      void callAudioPlaybackRef.current.unlock().catch(()=>setVoicePlaybackNotice('Call audio is blocked. Tap Enable call audio to hear the persona.'));
      {
        // Unlock Web Audio while the call-start click still has user activation.
        // The caller can switch to streaming speech later in this same call.
        const AudioContextConstructor = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextConstructor && (!streamingAudioContextRef.current || streamingAudioContextRef.current.state === 'closed')) {
          streamingAudioContextRef.current = new AudioContextConstructor({ sampleRate: 24_000 }) as AudioContext;
        }
        void streamingAudioContextRef.current?.resume().catch(() => {});
      }
    } catch {}

    const connectingTranscript: CallTranscriptItem[] = [
      { id: uid(), role: 'persona', content: `Calling ${activePersona.name}...` },
    ];
    callTranscriptRef.current = connectingTranscript;
    setCallTranscript(connectingTranscript);

    // Start independent call setup work together. Waiting for transcription,
    // the greeting, and the local analyser serially made every call opening pay
    // all three latencies even though none depends on the others.
    const realtimeStartPromise = walletCalls?Promise.resolve(false):startRealtimeTranscription();
    const greetingPromise = fetchDynamicGreeting(callPersonaRef.current, 'voice');
    void startVadInterruptionMonitor();
    const realtimeStarted = await realtimeStartPromise;
    if (!isCallActiveRef.current) return;
    if (!realtimeStarted) {
      restartSpeechRecognition();
    }

    setCallStatus('connected');
    callTimerRef.current = setInterval(() => {
      setCallDuration(prev => prev + 1);
    }, 1000);

    // Fetch dynamic context-aware greeting picking up from last conversation
    const greeting = await greetingPromise;
    // The greeting can finish loading before video connects. Never play it
    // out of the original speaker just before the avatar takes over.
    if (isCallActiveRef.current && greetingTurnId === callTurnIdRef.current) {
      await callVideo.waiting();
    }

    // Synchronize greeting text bubble to appear at the exact instant audio starts.
    if (isCallActiveRef.current && greetingTurnId === callTurnIdRef.current) {
      await playTTS(greeting, () => {
        if (!isCallActiveRef.current || greetingTurnId !== callTurnIdRef.current) return;
        const greetingTranscript: CallTranscriptItem[] = [
          { id: uid(), role: 'persona', content: greeting },
        ];
        callTranscriptRef.current = greetingTranscript;
        setCallTranscript(greetingTranscript);
        appendConversationMessages([{
          id: greetingTranscript[0].id,
          callId: reelCallId.current,
          role: 'persona',
          type: 'text',
          content: greeting,
          timestamp: new Date(),
          source: 'voice',
        }]);
      });
    }
  };

  const requestStartCall = (video: boolean) => {
    callVideo.select(video);
    if(missingStudioVoice(selectedVoiceEngineRef.current)){
      setNativeCallRequest(n=>n+1);
      return;
    }
    if (accountLocalStorage.getItem(cloneOnlyKey(activePersona.id)) === '1') {
      setShowSpeakerLockSetup(false);
      setNativeCallRequest(value => value + 1);
      return;
    }
    // Keep existing speaker verification. Offer optional first-time
    // enrollment on voice calls without interrupting a video dial.
    if (!video && shouldOfferVoiceIdentitySetup(
      voiceIdentityProfileRef.current,
      accountLocalStorage.getItem(VOICE_IDENTITY_ONBOARDING_STORAGE_KEY),
    )) {
      setShowSpeakerLockSetup(true);
      return;
    }
    void handleStartCall();
  };

  const skipSpeakerLockAndStartCall = () => {
    cancelVoiceEnrollment(true);
    accountLocalStorage.setItem(VOICE_IDENTITY_ONBOARDING_STORAGE_KEY, '1');
    setShowSpeakerLockSetup(false);
    void handleStartCall();
  };

  // End Call
  const handleEndCall = useCallback(() => {
    pinnedVoice.current = null;
    callAudioPlaybackRef.current.stop();
    callTurnIdRef.current += 1;
    if (activeCallAbortControllerRef.current) {
      try { activeCallAbortControllerRef.current.abort(); } catch {}
      activeCallAbortControllerRef.current = null;
    }
    setVoiceImageDraft(null);
    setShowCallDetails(false);
    callVideo.select(false);
    setIsCallActive(false);
    setActiveCallMedia(null);
    isCallActiveRef.current = false;
    setCallStatus('disconnected');
    isAgentSpeakingRef.current = false;
    voiceCallBusyRef.current = false;
    rememberPersonaSpeech();
    currentPersonaSpeechRef.current = '';
    lastCallEndedAtRef.current = Date.now();
    setPendingVoiceConfirmation(null);
    setShowVoiceAccuracyPanel(false);
    setEditingVoiceTranscriptId(null);
    setCalibrationStep(null);
    calibrationStepRef.current = null;
    setCalibrationCapture(null);
    voiceSpeechStartedAtRef.current = null;
    voiceUtteranceStartedAtRef.current = null;
    browserPendingTranscriptRef.current = { text: '', updatedAt: 0 };
    clearVoiceEnrollmentTimers();
    voiceEnrollmentActiveRef.current = false;
    voiceEnrollmentFramesRef.current = [];
    setVoiceEnrollmentSeconds(0);
    setVoiceEnrollmentStatus(voiceIdentityProfileRef.current ? 'ready' : 'idle');
    
    // Each call turn is already archived as it arrives. Never replay the
    // entire conversation into the archive when the call ends.
    if (messagesRef.current.length > 0) saveHistory(activePersona.id, messagesRef.current);

    stopVadInterruptionMonitor();
    stopRealtimeTranscription();

    if (callTimerRef.current) {
      clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }

    stopSpeechRecognition();
    
    // Stop all audio playback immediately
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current.src = '';
      } catch {}
      audioRef.current = null;
    }
    stopStreamingAudio(true);

    // Cancel browser speech synthesis immediately
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }, [activePersona.id, rememberPersonaSpeech, stopStreamingAudio]);

  // End the old audio session before moving to a different persona.
  useEffect(()=>()=>{handleEndCall();},[activePersona.id]);

  // Cleanup on component unmount
  useEffect(() => {
    return () => {
      isCallActiveRef.current = false;
      callTurnIdRef.current += 1;
      if (activeCallAbortControllerRef.current) {
        try { activeCallAbortControllerRef.current.abort(); } catch {}
        activeCallAbortControllerRef.current = null;
      }
      stopRealtimeTranscription();
      stopVadInterruptionMonitor();
      if (voiceEnrollmentTimerRef.current) clearInterval(voiceEnrollmentTimerRef.current);
      if (voiceEnrollmentFinishRef.current) clearTimeout(voiceEnrollmentFinishRef.current);
      voiceEnrollmentActiveRef.current = false;
      if (audioRef.current) {
        try { audioRef.current.pause(); audioRef.current.src = ''; } catch {}
        audioRef.current = null;
      }
      stopStreamingAudio(true);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch {}
      }
    };
  }, [stopStreamingAudio]);

  const [editModels, setEditModels] = useState<ModelInfo[]>([]);
  const [reviewModels, setReviewModels] = useState<VisualReviewModel[]>([]);
  const [videoModels, setVideoModels] = useState<ModelInfo[]>([]);
  const routing=useMode();
  const [selectedEditModelId, setSelectedEditModelId] = useState('');
  const [selectedVideoModelId, setSelectedVideoModelId] = useState('');
  const [modelsLoaded, setModelsLoaded] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const callTranscriptEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isCallActive) {
      const panel = callTranscriptEndRef.current?.parentElement;
      if (panel) panel.scrollTo({ top: panel.scrollHeight, behavior: 'smooth' });
    }
  }, [callTranscript, isCallActive]);

  useEffect(()=>{
    if (editModels.length && !accountLocalStorage.getItem('persona_chat_image_model')) {
      const current = automatic('image', routing, false, editModels);
      if (current) setSelectedEditModelId(current);
    }
  },[editModels,routing.adult,routing.quality]);
  const selectedEditModel = editModels.find(m => m.id === selectedEditModelId);
  const selectedVideoModel = videoModels.find(m => m.id === selectedVideoModelId);

  useEffect(() => {
    fetchAllModelTypes().then(({ models, videoModels: rawVideoModels, reviewModels }) => {
      setReviewModels(reviewModels);
      const em = uniqueModels(models);
      const vm = uniqueModels(rawVideoModels);
      setEditModels(em);
      setVideoModels(vm);
      if (em.length > 0) {
        const seedream5Pro = em.find(m=>m.id===accountLocalStorage.getItem('persona_chat_image_model'))||pickDefaultImageModel(em);
        if (seedream5Pro) setSelectedEditModelId(seedream5Pro.id);
      }
      if (vm.length > 0) {
        const wan3 = vm.find(m=>m.id===accountLocalStorage.getItem('persona_chat_video_model'))||pickDefaultVideoModel(vm);
        if (wan3) setSelectedVideoModelId(wan3.id);
      }
      setModelsLoaded(true);
    }).catch(() => setModelsLoaded(true));
  }, []);


  const resetConversation = useCallback(async (persona: Persona) => {
    const greeting = await fetchDynamicGreeting(persona, 'chat');
    const initialMessages: ChatMessage[] = [{
      id: uid(),
      role: 'persona',
      type: 'text',
      content: greeting,
      timestamp: new Date(),
    }];
    messagesRef.current = initialMessages;
    setMessages(initialMessages);
    saveHistory(persona.id, initialMessages);
    archiveConversationRecords(persona.id, initialMessages as ConversationRecord[]);
    setGeneratedReplies([]);
    setReplyInput('');
  }, [fetchDynamicGreeting]);

  // A persona switch renders once with the previous conversation still in state.
  const historyOwner = useRef(selectedPersonaId);
  useEffect(() => {
    if (historyOwner.current === selectedPersonaId && messages.length > 1) saveHistory(selectedPersonaId, messages);
    historyOwner.current = selectedPersonaId;
  }, [messages, selectedPersonaId]);

  useEffect(() => {
    // Load persisted history or reset when persona changes
    saveChatData(() => migrateRecentConversationToArchive(selectedPersonaId));
    const history = loadHistory(selectedPersonaId);
    if (history.length > 0) {
      messagesRef.current = history;
      setMessages(history);
    } else {
      resetConversation(personas.find(p => p.id === selectedPersonaId) || propActivePersona);
    }
    setSavedMsgIds(new Set());

    try {
      const rRaw = accountLocalStorage.getItem(`persona_relationship_${selectedPersonaId}`);
      setRelationshipState(rRaw ? JSON.parse(rRaw) : {
        affinityScore: 28,
        stage: 'partner',
        currentMood: 'playful',
        totalInteractions: 6,
        unlockedPerks: ['Standard chat banter', 'Playful teasing', 'Duo photoshoots']
      });
    } catch {}
  }, [selectedPersonaId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (activeSegment === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, activeSegment]);

  const appendConversationMessages = useCallback((records: ChatMessage[]): ChatMessage[] => {
    const next = mergeConversationUiRecords(
      messagesRef.current as ConversationRecord[],
      records as ConversationRecord[],
    ).map(record => ({
      ...record,
      timestamp: record.timestamp instanceof Date ? record.timestamp : new Date(record.timestamp),
    })) as ChatMessage[];
    messagesRef.current = next;
    setMessages(next);
    saveHistory(selectedPersonaId, next);
    archiveConversationRecords(selectedPersonaId, records as ConversationRecord[]);
    return next;
  }, [selectedPersonaId]);

  const addMessage = useCallback((msg: Omit<ChatMessage, 'id' | 'timestamp'>): string => {
    const id = uid();
    const record: ChatMessage = { ...msg, id, timestamp: new Date() };
    appendConversationMessages([record]);
    return id;
  }, [appendConversationMessages]);

  const replaceMessage = useCallback((id: string, update: Partial<ChatMessage>) => {
    const next = messagesRef.current.map(m => m.id === id ? { ...m, ...update } : m);
    messagesRef.current = next;
    setMessages(next);
    saveHistory(selectedPersonaId, next);
    const updated = next.find(message => message.id === id);
    if (updated) archiveConversationRecords(selectedPersonaId, [updated] as ConversationRecord[]);
  }, [selectedPersonaId]);

  const activeAbortControllersRef = useRef<Record<string, AbortController>>({});

  const handleCancelGeneration = useCallback((msgId: string) => {
    if (activeAbortControllersRef.current[msgId]) {
      try {
        activeAbortControllersRef.current[msgId].abort();
      } catch {}
      delete activeAbortControllersRef.current[msgId];
    }
    const next = messagesRef.current.filter(m => m.id !== msgId);
    messagesRef.current = next;
    setMessages(next);
    saveHistory(selectedPersonaId, next);
    setIsGenerating(false);
    toast('Generation cancelled', { icon: '🛑', id: 'cancel-gen-' + msgId });
  }, [selectedPersonaId]);

  // Save to Vault from chat
  const handleSaveToVault = async (msg: ChatMessage) => {
    if (savingMsgId === msg.id) return;
    setSavingMsgId(msg.id);
    try {
      const media = {
        id: `chat-${msg.id}`,
        url: msg.content,
        prompt: `Chat: ${activePersona.name}`,
        timestamp: msg.timestamp.getTime(),
        model: msg.type === 'video' ? selectedVideoModelId : selectedEditModelId,
        mediaType: msg.type as 'image' | 'video',
      };
      const updated = { ...activePersona, visualLibrary: [...(activePersona.visualLibrary || []), media] };
      await api.updatePersonaInVault(updated);
      await api.images.create(activePersona.id, media);
      setSavedMsgIds(prev => new Set(prev).add(msg.id));
      toast.success('Saved to Visual Library!');
    } catch {
      toast.error('Failed to save');
    } finally {
      setSavingMsgId(null);
    }
  };

  const handleDeleteGeneratedImage = useCallback((msg: ChatMessage) => {
    if (msg.type !== 'image') return;
    const confirmed = window.confirm(
      'Delete this image from the conversation? A separately saved Vault copy will not be removed.',
    );
    if (!confirmed) return;

    const next = messagesRef.current.filter(message => message.id !== msg.id);
    messagesRef.current = next;
    setMessages(next);
    deleteConversationRecord(selectedPersonaId, msg.id);
    setSavedMsgIds(previous => {
      const updated = new Set(previous);
      updated.delete(msg.id);
      return updated;
    });
    if (lightboxMedia?.url === msg.content) setLightboxMedia(null);
    if (activeCallMedia?.type === 'image' && activeCallMedia.url === msg.content) setActiveCallMedia(null);
    toast.success('Image removed from this conversation');
  }, [activeCallMedia, lightboxMedia, selectedPersonaId]);

  const refreshMemoryCenter = useCallback(() => {
    setMemoryNotes(loadPersonaMemoryNotes(selectedPersonaId, getDefaultPersonaMemoryFacts()));
    setMemoryActivity(
      loadConversationArchive(selectedPersonaId)
        .filter(record => record.type === 'text' && record.content.trim())
        .reverse(),
    );
  }, [selectedPersonaId]);

  useEffect(() => {
    if (showMemoryCenter) refreshMemoryCenter();
  }, [refreshMemoryCenter, showMemoryCenter]);

  const openMemoryCenter = useCallback(() => {
    setMemorySearch('');
    setNewMemoryDraft('');
    setEditingMemoryId(null);
    setShowMemoryCenter(true);
  }, []);

  const handleAddMemoryNote = useCallback(() => {
    const text = newMemoryDraft.trim();
    if (!text) return;
    setMemoryNotes(addPersonaMemoryNote(selectedPersonaId, text, 'manual', getDefaultPersonaMemoryFacts()));
    setNewMemoryDraft('');
    toast.success(`${activePersona.name} will remember that`);
  }, [activePersona.name, newMemoryDraft, selectedPersonaId]);

  const handleSaveMemoryEdit = useCallback(() => {
    if (!editingMemoryId || !editingMemoryDraft.trim()) return;
    setMemoryNotes(updatePersonaMemoryNote(selectedPersonaId, editingMemoryId, editingMemoryDraft));
    setEditingMemoryId(null);
    setEditingMemoryDraft('');
    toast.success('Memory corrected');
  }, [editingMemoryDraft, editingMemoryId, selectedPersonaId]);

  const handleToggleMemoryPin = useCallback((noteId: string) => {
    setMemoryNotes(togglePersonaMemoryPinned(selectedPersonaId, noteId));
  }, [selectedPersonaId]);

  const handleForgetMemoryNote = useCallback((noteId: string) => {
    setMemoryNotes(deletePersonaMemoryNote(selectedPersonaId, noteId));
    if (editingMemoryId === noteId) setEditingMemoryId(null);
    toast.success('Memory forgotten');
  }, [editingMemoryId, selectedPersonaId]);

  const handleForgetConversationRecord = useCallback((recordId: string) => {
    if (!window.confirm('Forget this individual message from this persona’s history?')) return;
    deleteConversationRecord(selectedPersonaId, recordId);
    setMemoryActivity(previous => previous.filter(record => record.id !== recordId));
    const nextMessages = messagesRef.current.filter(message => message.id !== recordId);
    messagesRef.current = nextMessages;
    setMessages(nextMessages);
    setCallTranscript(previous => previous.filter(record => record.id !== recordId));
    toast.success('Message removed from memory');
  }, [selectedPersonaId]);

  const normalizedMemorySearch = memorySearch.trim().toLowerCase();
  const visibleMemoryNotes = memoryNotes.filter(note => (
    !normalizedMemorySearch || note.text.toLowerCase().includes(normalizedMemorySearch)
  ));
  const visibleMemoryActivity = memoryActivity.filter(record => (
    !normalizedMemorySearch || record.content.toLowerCase().includes(normalizedMemorySearch)
  ));
  const memoryVoiceCount = memoryActivity.filter(record => record.source === 'voice').length;
  const memoryTextCount = memoryActivity.filter(record => record.source !== 'voice').length;
  const recentMemorySummary = buildRecentConversationSummary([...memoryActivity].reverse(), activePersona.name);

  const clearHistory = () => {
    clearConversationHistory(selectedPersonaId);
    resetConversation(activePersona);
    toast.success('Conversation cleared');
  };

  const inVoiceChat = isCallActive || !!directCall;
  const sendDisabled = directCall ? !directCall.canType || !directCall.ready || !input.trim()
    : isCallActive ? !callInput.trim() || callStatus==='connecting'
    : (!input.trim() && !chatAttachment) || isGenerating;
  async function handleSend() {
    if (sendDisabled) return;
    if (directCall) {
      if (directCall.send(input)) setInput('');
      else toast.error('Could not send yet. Your draft is still here.');
      return;
    }
    if (isCallActive) return handleSendCallMessage();
    const text = input.trim();
    if ((!text && !chatAttachment) || isGenerating) return;
    const effectiveText = text || (chatAttachment ? `[Shared ${chatAttachment.type}: ${chatAttachment.name}]` : '');
    setInput('');
    setIsGenerating(true);

    const sentAttachment = chatAttachment;
    const pastedRevisionSource = getAttachmentRevisionSource(sentAttachment);
    setChatAttachment(null);

    const userMsgObj: any = { role: 'user', type: 'text', content: effectiveText, source: 'text' };
    if (sentAttachment) {
      userMsgObj.attachment = sentAttachment;
    }
    const userMessageId = addMessage(userMsgObj);

    // Save facts / user memories if mentioned
    if (effectiveText.length > 3 && /\b(my name is|i am|i live|i love|i work|remember that|my goal is|call me)\b/i.test(effectiveText)) {
      savePersonaMemory(activePersona.id, effectiveText);
    }

    // Show useful feedback immediately instead of waiting for the chat model to
    // finish classifying the request. The label becomes more specific once the
    // selected provider/model is known below.
    const mediaConversationOnly = isConversationalMediaMention(effectiveText);
    const immediateIntent = mediaConversationOnly ? 'chat' : detectIntent(effectiveText);
    const immediateImageRevision = resolveImageRevisionContext(
      effectiveText,
      messagesRef.current,
      pastedRevisionSource,
    );
    const immediateLoadingLabel = immediateImageRevision.isRevision || immediateIntent === 'image'
      ? 'Preparing your image generation...'
      : immediateIntent === 'video'
        ? 'Preparing your video generation...'
        : 'Thinking...';
    const loadingId = addMessage({
      role: 'persona',
      type: 'loading',
      content: immediateLoadingLabel,
    });

    try {
      const personaMemories = loadPersonaMemories(activePersona.id);
      const conversationContext = mergeUniqueConversationRecords(
        searchConversationMemories(activePersona.id, effectiveText, 12),
        loadConversationContext(activePersona.id, 60),
        messagesRef.current.slice(-60) as ConversationRecord[],
      ).filter(record => record.id !== userMessageId && record.type !== 'loading');

      const creator = getCreatorProfile();
      const res = await authFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persona: activePersona,
          creatorProfile: creator,
          userName: creator.name || getStoredUserName(),
          // Text and voice share one canonical timeline. The current user turn
          // is sent separately below so the server never sees it twice.
          messages: [],
          priorChatHistory: conversationContext.map(m => ({
            id: m.id,
            role: m.role,
            type: m.type,
            content: m.content,
            prompt: m.prompt,
            source: m.source,
            timestamp: m.timestamp,
          })),
          memories: personaMemories,
          userMessage: effectiveText,
          voiceLlmModel,
          attachedImage: sentAttachment?.type === 'image' ? sentAttachment.base64 : undefined,
          relationshipState,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat failed');

      if (data.relationshipState) {
        updateRelationship(data.relationshipState);
      }

      const replyText = typeof data.reply === 'string' && data.reply.trim()
        ? data.reply.trim()
        : data.action?.type
          ? `I'm working on that ${data.action.type} now.`
          : '';
      if (!replyText) throw new Error('The persona returned an empty reply. Please try again.');

      // Determine if a photo, video, or voice note was requested or returned as an action:
      const incompleteMediaRequest = detectIncompleteMediaCreationRequest(effectiveText);
      const explicitVisualKeywords = /\b(image|photo|pic|picture|selfie|pose|portrait|photoshoot|video|clip|recording)\b/i.test(effectiveText);
      const isExplicitVisualRequest = !incompleteMediaRequest && /\b(send|take|generate|show|give|snap|make|create|post|capture)\b/i.test(effectiveText) && explicitVisualKeywords;
      const isConversationalQuestion = !isExplicitVisualRequest && /(?:\b(?:why did you send|why are you sending|what is that picture|who is that in the photo|stop sending)\b)/i.test(effectiveText);
      const imageRevisionCandidate = resolveImageRevisionContext(effectiveText, messagesRef.current, pastedRevisionSource);
      const executableMediaIntent = mediaConversationOnly
        ? undefined
        : resolveExecutableMediaCreationRequest(effectiveText, { hasImageRevision: imageRevisionCandidate.isRevision });
      
      const isVoiceNoteAction = data.action?.type === 'voice_note' || (/\b(voice note|audio memo|voice message|audio message|whisper to me)\b/i.test(effectiveText) && !isConversationalQuestion);
      const isVideoAction = executableMediaIntent === 'video';
      const isImageAction = executableMediaIntent === 'image';

      if (isVoiceNoteAction) {
        replaceMessage(loadingId, { type: 'text', content: replyText });
        const vnLoadingId = addMessage({ role: 'persona', type: 'loading', content: `Recording voice note for you...` });
        try {
          const vnRes = await authFetch('/api/generate-voice-note', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: data.action?.text || replyText,
              persona: activePersona,
            })
          });
          const vnData = await vnRes.json();
          if (vnData.audioUrl) {
            replaceMessage(vnLoadingId, {
              type: 'voice_note',
              content: vnData.transcript || replyText,
              audioUrl: vnData.audioUrl,
              duration: vnData.duration,
              transcript: vnData.transcript || replyText,
            });
          } else {
            replaceMessage(vnLoadingId, { type: 'text', content: replyText });
          }
        } catch {
          replaceMessage(vnLoadingId, { type: 'text', content: replyText });
        }
      } else if (isImageAction || isVideoAction) {
        const mediaType = isImageAction ? 'image' as const : 'video' as const;
        const rawMediaPrompt = String(data.action?.prompt || effectiveText).trim();
        const modelSelection = resolveMediaModelFromPrompt(
          rawMediaPrompt,
          mediaType === 'image' ? editModels : videoModels,
          mediaType,
        );
        const mediaPrompt = modelSelection.prompt;
        const imageRevision = mediaType === 'image'
          ? resolveImageRevisionContext(mediaPrompt, messagesRef.current, pastedRevisionSource)
          : { isRevision: false, prompt: mediaPrompt, source: undefined, rootPrompt: undefined, revisionHistory: undefined };
        const requestPrompt = imageRevision.prompt;
        const requestedModelId = modelSelection.explicit && modelSelection.matched
          ? modelSelection.modelId
          : mediaType === 'image'
            ? imageRevision.source?.modelId || selectedEditModelId || automatic('image',readMode(),false)
            : selectedVideoModelId || DEFAULT_VIDEO_MODEL_ID;
        replaceMessage(loadingId, {
          type: 'loading',
          content: modelSelection.explicit && modelSelection.matched
            ? `${mediaType === 'image' ? 'Generating' : 'Rendering'} with ${modelSelection.modelName}...`
            : mediaType === 'image' ? `Generating your image...` : `Rendering your video...`,
        });
        try {
          if (modelSelection.explicit && !modelSelection.matched) {
            throw new Error(
              `I couldn't find “${modelSelection.requestedText}” in your available ${mediaType} models. Try another model name or choose one in AI Settings.`,
            );
          }
          const extraImages = [
            sentAttachment?.type === 'image' && !sentAttachment.sourceMessageId ? sentAttachment.base64 : undefined,
            !sentAttachment && lastUploadedReference ? lastUploadedReference : undefined,
          ].filter((value): value is string => Boolean(value));
          const result = await requestPersonaMediaJob({
            ...reviewSelection(mediaType),
            type: mediaType,
            prompt: requestPrompt,
            persona: activePersona,
            imageModelId: mediaType === 'image' ? requestedModelId : selectedEditModelId || automatic('image',readMode(),false),
            videoModelId: mediaType === 'video' ? requestedModelId : selectedVideoModelId || DEFAULT_VIDEO_MODEL_ID,
            referenceImage: activePersona.referenceImage || activePersona.avatar || activePersona.alternateReferenceImage,
            revisionImage: imageRevision.isRevision ? imageRevision.source?.content : undefined,
            additionalImages: extraImages.length > 0 ? extraImages : undefined,
            creatorProfile: creator,
            aspectRatio: '9:16',
            allowNsfw: readMode().adult,
            strictFidelity: strictMediaFidelity,
          });
          const localizedResult = /^Done — I made that (?:image|video)/.test(result.message||'')?voiceMediaReply('complete',mediaType,effectiveText,messagesRef.current):result.message;
          const resultText = modelSelection.explicit && modelSelection.matched
            ? `${localizedResult} ${/[\u0600-\u06ff]/.test(localizedResult||'')?'الموديل:':'Used'} ${result.model || modelSelection.modelName}.`
            : localizedResult;
          replaceMessage(loadingId, { type: 'text', content: resultText });
          addMessage({
            role: 'persona',
            type: mediaType,
            content: result.url!,
            prompt: requestPrompt,
            rootPrompt: mediaType === 'image' ? imageRevision.rootPrompt || mediaPrompt : undefined,
            revisionHistory: mediaType === 'image' ? imageRevision.revisionHistory || [] : undefined,
            parentMediaId: imageRevision.isRevision ? imageRevision.source?.id : undefined,
            participants: result.participants,
            modelId: requestedModelId,
            modelName: result.model || imageRevision.source?.modelName,
          });
        } catch (mediaError: any) {
          replaceMessage(loadingId, {
            type: 'error',
            content: mediaError?.message || `I couldn't finish that ${mediaType}.`,
          });
        }
      } else {
        replaceMessage(loadingId, { type: 'text', content: replyText });
      }
    } catch (err: any) {
      replaceMessage(loadingId, {
        type: 'error',
        content: err?.message || 'Something went wrong. Try again?',
      });
    } finally {
      setIsGenerating(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }
  
  const handleGenerateReplies = async () => {
    if (!replyInput.trim()) return;
    setIsGenerating(true);
    setGeneratedReplies([]);
    try {
      const personaMemories = loadPersonaMemories(activePersona.id);
      const prompt = `You are ${activePersona.name}, an authentic human creator and influencer.
Niche: ${activePersona.niche}
Tone & Speaking Style: ${activePersona.tone}
Personality: ${Array.isArray(activePersona.personalityTraits) ? activePersona.personalityTraits.join(', ') : (activePersona.personalityTraits || 'Charismatic, witty, authentic')}
${buildPersonalityInstructions(activePersona)}
Bio: ${activePersona.bio || ''}

A fan or collaborator left this comment/DM on your post:
"${replyInput}"

Write 3 distinct reply options in your authentic voice. Each should:
- Sound totally natural, charismatic, and emotionally intelligent (never robotic or corporate)
- Match your personality, attitude, and wit perfectly
- Be appropriately concise (1-3 sentences for comments, up to 4 for DMs)
- Include 1-2 relevant emojis matching your aesthetic
- Be ready to post as-is

Return ONLY a JSON array of 3 reply strings (no markdown backticks, no wrapping object).`;

      const res = await authFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persona: activePersona,
          voiceLlmModel,
          userName: getStoredUserName(),
          messages: [],
          memories: personaMemories,
          userMessage: prompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate replies');

      const raw: string = data.reply || '';
      const match = raw.match(/\[[\s\S]*\]/);
      if (match) {
        try {
          const parsed: string[] = JSON.parse(match[0]);
          setGeneratedReplies(parsed.slice(0, 3));
        } catch {
          setGeneratedReplies(raw.split('\n').filter(l => l.trim()).slice(0, 3));
        }
      } else {
        setGeneratedReplies([raw]);
      }
    } catch (err: any) {
      toast.error('Could not generate replies');
    } finally {
      setIsGenerating(false);
    }
  };

  const NSFW_MODEL_IDS = new Set([
    'wavespeed-ai/wan2.1-i2v-480p-turbo',
    'wavespeed-ai/wan2.1-i2v-720p-turbo',
    'wavespeed-ai/wan2.2-i2v-ultra',
    'wavespeed-ai/wan2.2-t2v-ultra',
    'bytedance/seedream-3.0',
    'seededit-v3',
    'wan22',
  ]);

  function isNsfw(model: ModelInfo): boolean {
    if (model.nsfw) return true;
    const id = model.id.toLowerCase();
    for (const nsfwId of NSFW_MODEL_IDS) {
      if (id.includes(nsfwId.toLowerCase())) return true;
    }
    return false;
  }

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col items-center justify-center bg-[#121316] p-2 sm:p-3.5 md:p-4">
      {/* Framed Chatting Window Box with Visible Border */}
      <div className="w-full h-full min-h-0 max-w-[1320px] flex flex-col bg-[#16171b] border border-white/[0.14] rounded-2xl sm:rounded-3xl shadow-[0_16px_48px_rgba(0,0,0,0.85)] overflow-hidden ring-1 ring-white/[0.04]">

        {/* Sleek Charcoal Minimal Header */}
        <header className="sticky top-0 z-20 bg-[#1c1d22]/95 backdrop-blur-xl border-b border-white/[0.09] px-4 sm:px-5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">

            {/* Left: Active Persona Identity & Fast Switcher */}
            <div className={`flex items-center gap-3 min-w-0 ${directCall ? "max-sm:flex-1 max-sm:min-w-10" : ""}`}>
              <div 
                className="relative flex-shrink-0 group cursor-pointer"
                onClick={() => setIsReferenceModalOpen(true)}
                title={`Click to view all ${activePersona.name}'s reference photos and change primary image`}
              >
                {activePersona.referenceImage || activePersona.avatar ? (
                  <PersonaAvatar
                    src={activePersona.avatar || activePersona.referenceImage}
                    alt={activePersona.name} 
                    className="w-10 h-10 rounded-xl object-cover ring-1 ring-white/20 shadow-md transition-transform duration-300 group-hover:scale-105" 
                  />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center">
                    <Bot size={16} className="text-zinc-300" />
                  </div>
                )}

                {/* Hover Camera Overlay */}
                <div className="absolute inset-0 rounded-xl bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Camera size={15} className="text-[#F2D58D] drop-shadow-md" />
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#1c1d22]" />
              </div>

              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span 
                    onClick={() => setIsReferenceModalOpen(true)}
                    className="text-sm font-bold text-white truncate max-w-[150px] sm:max-w-[200px] cursor-pointer hover:text-[#F2D58D] transition-colors"
                    title={`Click to view all reference photos for ${activePersona.name}`}
                  >
                    {activePersona.name}
                  </span>
                </div>
              </div>
            </div>

            {walletCalls&&<CallPrice/>}
            {/* Right: Mode Switcher + AI Settings + Quick Actions + Voice Call */}
            <div className="flex shrink-0 items-center gap-1.5">

              <button type="button" aria-label="Chat settings" title="Chat settings" onClick={()=>{setShowEngineSettings(true);}} className="flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-sm font-medium text-zinc-200 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#E7C477]"><SlidersHorizontal size={17}/><span className="hidden sm:inline">Chat settings</span></button>
              {!directCall && <button type="button" aria-label="New conversation" title="New conversation · keep saved history" disabled={inVoiceChat || isGenerating} onClick={()=>void resetConversation(activePersona)} className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#E7C477] disabled:opacity-40"><Plus size={17}/></button>}
              {isCallActive ? <ActiveCallButton route="Studio" status={callStatus} muted={isMuted}
                onMute={()=>setIsMuted(!isMuted)} onInterrupt={interruptPersona} onEnd={handleEndCall}/>
                : <NativeVoiceCall onPortrait={(turn, current) => {
                    const portrait = callPortrait(turn);
                    if (portrait) reviewCallImage(turn, portrait, callTurnIdRef.current, current, true);
                  }} onChatCall={setDirectCall} voiceLibrary={personas} voiceSource={activePersona} hideTrigger showSpokenImageNotice personaName={activePersona.name}
                onStudioCall={requestStartCall} onStudioTurbo={()=>handleVoiceEngineChange('eleven_turbo_v2_5')} studioPending={missingStudioVoice(selectedVoiceEngine)}
                onClone={activePersona.id==='empty'?undefined:id=>nav.push({view:'create-persona',params:{personaId:activePersona.id,callClone:id}})}
                studioSettings={tab=>tab==='replies'?<>
                  <p className="text-sm leading-5 text-zinc-300">Studio transcribes your speech. Your chat model writes the reply, then the selected voice reads it aloud.</p>
                  <ControlSelect label="Reply model · what to say (also changes chat)" value={voiceLlmModel} onChange={handleVoiceLlmChange}
                    choices={PERSONA_LLM_OPTIONS.map(m=>({id:m.id,name:m.name+(m.id===DEFAULT_PERSONA_LLM_ID?' · default':'')}))}/>
                </>:<>
                  <StudioSpeaker persona={callPersonaRef.current} delivery={tab==='delivery'} value={selectedVoiceEngine} onChange={handleVoiceEngineChange}/>
                  {tab==='voice' && studioModel.startsWith('eleven') &&
                    <CallCloneOptions key={activePersona.id} source={activePersona} personas={personas}
                      studioPersona={callPersonaRef.current} language={callLanguageCode(callPreferences)} model={studioModel} provider="elevenlabs" grok=""
                      selected={selectedStudioClone} value={selectedStudioClone?'clone:'+selectedStudioClone:'elevenlabs'}
                      onSelect={value=>{
                        try {
                          accountLocalStorage.setItem(studioCloneKey(activePersona.id),value.startsWith('clone:')?value.slice(6):'');
                          refreshStudioVoice(n=>n+1);
                        } catch { toast.error('Unable to save this voice selection.'); }
                      }}/>}
                  {tab==='voice' && selectedVoiceEngine==='grok-tts' &&
                    <StudioGrokVoice persona={activePersona} key={activePersona.id} personaId={activePersona.id} onChange={()=>refreshStudioVoice(n=>n+1)}/>}
                  {tab==='delivery' && studioModel==='eleven_v3_conversational' &&
                    <label className="block text-sm text-zinc-300">Playback speed · {studioTempo(callPersonaRef.current).toFixed(2)}×
                      <input className="block w-full accent-[#E7C477]" type="range" min=".7" max="1.2" step=".05"
                        value={studioTempo(callPersonaRef.current)} onChange={e=>updateCallPreferences({...callPreferences,callSpeed:e.target.valueAsNumber})}/>
                      <span className="text-xs text-zinc-400">Preserves pitch while adjusting speed.</span>
                    </label>}
                  {tab==='delivery' && <details className="rounded-xl border border-white/10 p-3 text-sm">
                    <summary className="cursor-pointer">Language & speech</summary>
                    <div className="mt-3 space-y-3">
                      <CallLanguageControls value={callPreferences} onChange={updateCallPreferences}/>
                      <SpeechAccuracySetting enabled={accurateTranscription} onChange={enabled=>{setAccurateTranscription(enabled);accountLocalStorage.setItem('voice_audio_verification',enabled?'on':'off');}}/>
                      {<PronunciationSettings key={activePersona.id} personaId={activePersona.id} revision={pronunciationRevision} onPreview={isCallActive?text=>void playTTS(text):undefined}/>}
                    </div>
                  </details>}
                </>} openRequest={nativeCallRequest} initialPreferences={callPreferences} initialModel={selectedVoiceEngine} personaId={activePersona.id} disabled={isCallActive} memories={rankCallNotes(loadPersonaMemoryNotes(activePersona.id, getDefaultPersonaMemoryFacts()), messages)} history={messages}
                onMessage={(message,callId)=>appendConversationMessages([{...message,callId,role:message.role==='user'?'user':'persona',type:'text',timestamp:messagesRef.current.find(m=>m.id===message.id)?.timestamp || new Date(),source:'voice'}])}
                onPlan={data=>setMessages(previous=>[...previous,{id:crypto.randomUUID(),role:'persona',content:(data.text||'Studio plan ready.')+'\n'+(data.suggestedSteps||[]).map((step:any,index:number)=>`${index+1}. ${String(step.description||step.type||'Proposed task').replace(/_/g,' ')}`).join('\n')+'\nProposed only. Open Super Agent to review and execute studio actions.',type:'text',timestamp:new Date(),source:'voice'}])}/>}
            </div>

          </div>
        </header>

        <CallReelBar key={activePersona.id} persona={activePersona.id} direct={directCall} studio={isCallActive}
          avatar={isCallActive && <CallAvatar callVideo={callVideo} speaking={callStatus==='speaking'} persona={activePersona} muted={isMuted} onMute={()=>setIsMuted(!isMuted)}
            onEnd={handleEndCall} onInterrupt={interruptPersona}
            output={()=>({playerOwner:audioRef, player:audioRef.current, sources:streamingAudioSourcesRef.current})}/>}
          muted={isMuted} capture={reelCapture} mic={vadStreamRef} player={audioRef} sources={streamingAudioSourcesRef}
          hasTranscript={messages.some(m=>m.source==='voice' && m.type==='text' && m.role==='persona')}
          open={()=>nav.push({view:'intelligence',params:{toolMedia:'video',initialTool:'call-reel'}})} />
        {inVoiceChat && voiceImageDraft && !showCallDetails && (
          <div className="flex max-h-[35vh] shrink-0 justify-center overflow-auto border-b border-white/10 bg-[#18191d] p-2">
            <SpokenImageCallHelp draft={voiceImageDraft} quote={quoteSpokenImage} dismiss={() => setVoiceImageDraft(null)} />
          </div>
        )}
        {isCallActive && transcriptionNotice && <p role="status" className="px-4 py-1 text-xs text-amber-200">{transcriptionNotice}</p>}
        {activeSegment === 'chat' || inVoiceChat ? (
          <>
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4 min-h-0 bg-[#131417]">
              {messages.map((msg, i) => (
                <MessageBubble
                  key={msg.id}
                  msg={msg}
                  persona={activePersona}
                  isLatest={i === messages.length - 1}
                  onSaveToVault={handleSaveToVault}
                  isSaving={savingMsgId === msg.id}
                  isSaved={savedMsgIds.has(msg.id)}
                  onImageClick={(url, prompt, initialMode) => setLightboxMedia({ url, prompt, initialMode })}
                  onGenerateTalkingVideo={handleGenerateTalkingVideo}
                  onSetAsPrimaryReference={handleSetPrimaryReferenceImage}
                  onCancelGeneration={handleCancelGeneration}
                  onDeleteImage={handleDeleteGeneratedImage}
                  onCopyImage={handleCopyGeneratedImage}
                />
              ))}
              <div ref={messagesEndRef} />
            </div>

            {/* Clean Floating Bottom Message Bar */}
            <div className="sticky bottom-0 bg-[#1c1d22]/95 backdrop-blur-xl border-t border-white/[0.08] p-3 sm:p-4">
              {/* Attachment preview banner */}
              {chatAttachment && (
                <div className="mb-2.5 px-3.5 py-2 bg-[#141518] border border-white/[0.12] rounded-xl flex items-center justify-between shadow-lg animate-fadeIn max-w-4xl mx-auto">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {chatAttachment.type === 'image' ? (
                      <img src={chatAttachment.url} alt="" className="w-9 h-9 rounded-lg object-cover border border-white/10 flex-shrink-0" />
                    ) : chatAttachment.type === 'video' ? (
                      <div className="w-9 h-9 rounded-lg bg-white/[0.06] flex items-center justify-center flex-shrink-0"><Film size={16} className="text-zinc-300" /></div>
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-white/[0.06] flex items-center justify-center flex-shrink-0"><FileText size={16} className="text-zinc-300" /></div>
                    )}
                    <div className="truncate">
                      <p className="text-xs font-semibold text-zinc-200 truncate">{chatAttachment.name}</p>
                      <p className="text-xs text-zinc-400 font-medium">Attachment ready for analysis</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setChatAttachment(null)}
                    className="p-1.5 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                    title="Remove attachment"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2.5 bg-[#141518] border border-white/[0.12] focus-within:border-white/25 rounded-2xl px-3 py-2 shadow-inner transition-all max-w-4xl mx-auto">
                <input type="file" ref={fileInputRef} onChange={handleChatFileSelected} className="hidden" accept="image/*,video/*,.pdf,.txt" />
                <button
                  type="button"
                  disabled={!!directCall}
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach photo/reference"
                  className={cn(
                    "w-8 h-8 rounded-xl flex items-center justify-center transition-colors flex-shrink-0 cursor-pointer",
                    chatAttachment
                      ? "bg-white/20 text-white"
                      : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06]"
                  )}
                >
                  <Paperclip size={16} />
                </button>

                <textarea
                  ref={inputRef}
                  value={isCallActive ? callInput : input}
                  disabled={directCall?.canType===false}
                  maxLength={directCall ? 4000 : undefined}
                  onChange={e => isCallActive ? setCallInput(e.target.value) : setInput(e.target.value)}
                  onPaste={directCall ? undefined : handleChatPaste}
                  onKeyDown={handleKeyDown}
                  placeholder={directCall?.canType===false ? 'Voice only during this call' : inVoiceChat ? 'Type in this call…' : `Message ${activePersona.name}…`}
                  rows={1}
                  className="w-full bg-transparent text-sm text-zinc-100 placeholder-zinc-500 outline-none resize-none leading-relaxed px-1 py-1"
                  style={{ maxHeight: '120px' }}
                />

                <motion.button
                  whileTap={{ scale: 0.9 }}
                  onClick={handleSend}
                  disabled={sendDisabled}
                  className={cn(
                    'w-8 h-8 rounded-xl flex items-center justify-center transition-all flex-shrink-0',
                    !sendDisabled
                      ? 'bg-white text-zinc-950 font-semibold shadow-md hover:bg-zinc-200 cursor-pointer'
                      : 'bg-white/[0.05] text-zinc-600 border border-white/[0.05] cursor-not-allowed'
                  )}
                >
                  {isGenerating ? (
                    <Loader2 size={15} className="animate-spin text-zinc-950" />
                  ) : (
                    <Send size={15} />
                  )}
                </motion.button>
              </div>
            </div>
          </>
        ) : (
        <div className="flex-1 p-6 overflow-y-auto space-y-8">
          <div>
            <label className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-[0.15em] block mb-2">Paste Comment / DM</label>
            <textarea 
              value={replyInput}
              onChange={(e) => setReplyInput(e.target.value)}
              placeholder="Ex: 'You are so pretty! Where did you get that jacket?'"
              className="w-full premium-input bg-[var(--bg-surface)] p-4 text-sm min-h-[100px] outline-none text-[var(--text-primary)] placeholder-[var(--text-muted)] rounded-xl border border-[var(--border-default)] focus:border-amber-500/50 transition-colors"
            />
          </div>

          <motion.button 
            whileHover={{ scale: 1.02, y: -1 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleGenerateReplies}
            disabled={isGenerating}
            className="w-full premium-button py-4 flex items-center justify-center gap-2 text-white font-bold rounded-xl disabled:opacity-50"
          >
             <MessageSquareQuote size={18} />
             Generate Replies
          </motion.button>

          {generatedReplies.length > 0 && (
            <div className="space-y-4">
              <label className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-[0.15em] block mb-2">AI-Generated Replies</label>
              {generatedReplies.map((reply, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.1 }}
                  className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-4 relative group"
                >
                  <div className="absolute top-3 right-3 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => { navigator.clipboard.writeText(reply); toast.success('Copied!'); }}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-emerald-500/20 text-[var(--text-muted)] hover:text-emerald-400 transition-colors"
                      title="Copy"
                    >
                      <Copy size={13} />
                    </button>
                  </div>
                  <p className="text-sm text-[var(--text-primary)] leading-relaxed pr-16 whitespace-pre-wrap">{reply}</p>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      )}

      <AnimatePresence>
        {showMemoryCenter && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-3 sm:p-6 backdrop-blur-xl"
            onClick={() => setShowMemoryCenter(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              onClick={event => event.stopPropagation()}
              className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-white/[0.14] bg-[#17181d] shadow-[0_32px_100px_rgba(0,0,0,0.8)]"
              role="dialog"
              aria-modal="true"
              aria-labelledby="memory-center-title"
            >
              <div className="border-b border-white/[0.09] bg-gradient-to-br from-[#E7C477]/[0.12] via-transparent to-amber-500/[0.05] px-5 py-5 sm:px-7">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="relative h-12 w-12 flex-shrink-0 overflow-hidden rounded-2xl border border-[#E7C477]/30 bg-[#E7C477]/10">
                      {activePersona.referenceImage || activePersona.avatar ? (
                        <PersonaAvatar
                          src={activePersona.avatar || activePersona.referenceImage}
                          alt={activePersona.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Brain size={22} className="absolute inset-0 m-auto text-[#F2D58D]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-black uppercase tracking-[0.2em] text-[#E7C477]">Persona intelligence</p>
                      <h2 id="memory-center-title" className="truncate text-xl font-extrabold text-white sm:text-2xl">
                        {activePersona.name}&apos;s Memory Center
                      </h2>
                      <p className="mt-1 text-xs text-zinc-400">Review, correct, pin, or forget anything this persona remembers.</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMemoryCenter(false)}
                    className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-white/10 bg-black/20 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
                    aria-label="Close Memory Center"
                  >
                    <X size={17} />
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 sm:max-w-md">
                  {[
                    [`${memoryNotes.filter(note => note.pinned).length}`, 'Pinned facts'],
                    [`${memoryTextCount}`, 'Text turns'],
                    [`${memoryVoiceCount}`, 'Voice turns'],
                  ].map(([value, label]) => (
                    <div key={label} className="rounded-xl border border-white/[0.08] bg-black/20 px-3 py-2">
                      <p className="text-sm font-black text-white">{value}</p>
                      <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">{label}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-4 custom-scrollbar sm:p-6">
                <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
                  <div className="relative">
                    <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      value={memorySearch}
                      onChange={event => setMemorySearch(event.target.value)}
                      placeholder="Search memories and conversation history…"
                      className="w-full rounded-xl border border-white/[0.10] bg-[#101115] py-3 pl-10 pr-4 text-sm text-white outline-none transition-colors placeholder:text-zinc-600 focus:border-[#E7C477]/45"
                    />
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.07] px-4 py-2.5 text-xs font-bold text-emerald-300">
                    <Check size={15} /> Text and voice share one memory
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E7C477]/20 bg-[#E7C477]/[0.055] p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#F2D58D]">
                    <MessageSquareQuote size={15} /> Latest interaction summary
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-300">{recentMemorySummary}</p>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <section className="min-h-[360px] rounded-2xl border border-white/[0.09] bg-[#121318] p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
                          <Brain size={16} className="text-[#E7C477]" /> Important memories
                        </h3>
                        <p className="mt-1 text-[11px] text-zinc-500">Pinned facts are prioritized in future conversations.</p>
                      </div>
                      <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-xs font-bold text-zinc-400">
                        {visibleMemoryNotes.length}
                      </span>
                    </div>

                    <div className="mt-4 flex gap-2">
                      <input
                        value={newMemoryDraft}
                        onChange={event => setNewMemoryDraft(event.target.value)}
                        onKeyDown={event => {
                          if (event.key === 'Enter') handleAddMemoryNote();
                        }}
                        placeholder={`Add something ${activePersona.name} should remember…`}
                        className="min-w-0 flex-1 rounded-xl border border-white/[0.10] bg-black/25 px-3 py-2.5 text-xs text-white outline-none placeholder:text-zinc-600 focus:border-[#E7C477]/45"
                      />
                      <button
                        type="button"
                        onClick={handleAddMemoryNote}
                        disabled={!newMemoryDraft.trim()}
                        className="flex items-center gap-1.5 rounded-xl bg-[#E7C477] px-3 py-2 text-xs font-black text-zinc-950 transition-colors hover:bg-[#F2D58D] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <Plus size={14} /> Add
                      </button>
                    </div>

                    <div className="mt-4 max-h-[390px] space-y-2 overflow-y-auto pr-1 custom-scrollbar">
                      {visibleMemoryNotes.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/[0.10] p-8 text-center text-xs text-zinc-500">
                          No matching memories.
                        </div>
                      ) : visibleMemoryNotes.map(note => (
                        <div key={note.id} className="group rounded-xl border border-white/[0.08] bg-white/[0.035] p-3 transition-colors hover:border-white/[0.14]">
                          {editingMemoryId === note.id ? (
                            <div className="space-y-2">
                              <textarea
                                autoFocus
                                value={editingMemoryDraft}
                                onChange={event => setEditingMemoryDraft(event.target.value)}
                                onKeyDown={event => {
                                  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') handleSaveMemoryEdit();
                                  if (event.key === 'Escape') setEditingMemoryId(null);
                                }}
                                rows={3}
                                className="w-full resize-none rounded-lg border border-[#E7C477]/35 bg-black/30 px-3 py-2 text-xs leading-relaxed text-white outline-none"
                              />
                              <div className="flex justify-end gap-1.5">
                                <button type="button" onClick={() => setEditingMemoryId(null)} className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-zinc-400 hover:text-white">Cancel</button>
                                <button type="button" onClick={handleSaveMemoryEdit} className="flex items-center gap-1 rounded-lg bg-[#E7C477] px-2.5 py-1.5 text-xs font-black text-zinc-950"><Check size={11} /> Save</button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start gap-2">
                              <button
                                type="button"
                                onClick={() => handleToggleMemoryPin(note.id)}
                                className={cn(
                                  'mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg border transition-colors',
                                  note.pinned
                                    ? 'border-[#E7C477]/40 bg-[#E7C477]/15 text-[#F2D58D]'
                                    : 'border-white/[0.08] bg-black/20 text-zinc-600 hover:text-zinc-300',
                                )}
                                title={note.pinned ? 'Unpin memory' : 'Pin memory'}
                              >
                                <Pin size={12} className={note.pinned ? 'fill-current' : ''} />
                              </button>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs leading-relaxed text-zinc-200">{note.text}</p>
                                <p className="mt-1 text-xs font-bold uppercase tracking-wider text-zinc-600">
                                  {note.source === 'manual' ? 'Added by you' : note.source === 'default' ? 'Core memory' : 'Learned from chat'}
                                </p>
                              </div>
                              <div className="flex flex-shrink-0 gap-1 opacity-60 transition-opacity group-hover:opacity-100">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMemoryId(note.id);
                                    setEditingMemoryDraft(note.text);
                                  }}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-white/[0.08] hover:text-white"
                                  title="Correct memory"
                                >
                                  <Pencil size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleForgetMemoryNote(note.id)}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400"
                                  title="Forget memory"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="min-h-[360px] rounded-2xl border border-white/[0.09] bg-[#121318] p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
                          <BookOpen size={16} className="text-amber-300" /> Conversation memory
                        </h3>
                        <p className="mt-1 text-[11px] text-zinc-500">Recent text and voice turns in one continuous timeline.</p>
                      </div>
                      <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-xs font-bold text-zinc-400">
                        {visibleMemoryActivity.length}
                      </span>
                    </div>

                    <div className="mt-4 max-h-[470px] space-y-2 overflow-y-auto pr-1 custom-scrollbar">
                      {visibleMemoryActivity.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/[0.10] p-8 text-center text-xs text-zinc-500">
                          No matching conversation history.
                        </div>
                      ) : visibleMemoryActivity.slice(0, 40).map(record => (
                        <div key={record.id} className="group rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <span className={cn(
                                'rounded-full px-2 py-0.5 text-xs font-black uppercase tracking-wider',
                                record.source === 'voice'
                                  ? 'bg-emerald-400/10 text-emerald-300'
                                  : 'bg-amber-400/10 text-amber-300',
                              )}>
                                {record.source === 'voice' ? 'Voice' : 'Text'}
                              </span>
                              <span className="text-xs font-bold text-zinc-500">
                                {record.role === 'user' ? 'You' : activePersona.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <time className="text-xs text-zinc-600">
                                {new Date(record.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                              </time>
                              <button
                                type="button"
                                onClick={() => handleForgetConversationRecord(record.id)}
                                className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-600 opacity-60 transition-colors hover:bg-rose-500/10 hover:text-rose-400 group-hover:opacity-100"
                                title="Forget this message"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-zinc-300">{record.content}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Optional one-time Speaker Lock setup before the first voice call */}
      <AnimatePresence>
        {showSpeakerLockSetup && !isCallActive && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xl"
            onClick={() => {
              if (voiceEnrollmentStatus === 'recording') return;
              cancelVoiceEnrollment(true);
              setShowSpeakerLockSetup(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              onClick={event => event.stopPropagation()}
              className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-white/[0.14] bg-[#18191e] shadow-[0_32px_100px_rgba(0,0,0,0.75)]"
              role="dialog"
              aria-modal="true"
              aria-labelledby="speaker-lock-setup-title"
            >
              <button
                type="button"
                onClick={() => {
                  cancelVoiceEnrollment(true);
                  setShowSpeakerLockSetup(false);
                }}
                disabled={voiceEnrollmentStatus === 'recording'}
                className="absolute right-4 top-4 z-10 rounded-full border border-white/10 bg-black/25 p-2 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                aria-label="Close Speaker Lock setup"
              >
                <X size={17} />
              </button>

              <div className="border-b border-white/[0.08] bg-gradient-to-br from-emerald-500/[0.12] via-transparent to-[#E7C477]/[0.08] p-6 sm:p-7">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300 shadow-inner">
                  <ShieldCheck size={24} />
                </div>
                <h2 id="speaker-lock-setup-title" className="mt-4 text-2xl font-extrabold tracking-tight text-white">
                  {voiceEnrollmentStatus === 'ready' ? 'Speaker Lock is ready' : 'Let personas recognize your voice'}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {voiceEnrollmentStatus === 'ready'
                    ? `${activePersona.name} will prioritize your voice and ignore longer turns from nearby speakers.`
                    : 'A quick 8-second setup helps personas tell you apart from other people in the room.'}
                </p>
              </div>

              <div className="space-y-4 p-6 sm:p-7">
                {voiceEnrollmentStatus === 'recording' ? (
                  <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.07] p-5 text-center">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-400/10">
                      <Mic size={27} className="animate-pulse text-emerald-300" />
                    </div>
                    <div className="mt-3 font-mono text-3xl font-black text-white">{voiceEnrollmentSeconds}s</div>
                    <p className="mt-2 text-sm font-bold text-emerald-200">Speak naturally in your usual voice</p>
                    <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                      Try: “Hi, I’m setting up my voice so {activePersona.name} knows when I’m talking.”
                    </p>
                    <button
                      type="button"
                      onClick={() => cancelVoiceEnrollment()}
                      className="mt-4 text-xs font-semibold text-zinc-500 hover:text-zinc-300"
                    >
                      Cancel recording
                    </button>
                  </div>
                ) : voiceEnrollmentStatus === 'ready' && voiceIdentityProfile ? (
                  <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-400 text-zinc-950">
                        <Check size={19} strokeWidth={3} />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-white">Your voice signature is saved</p>
                        <p className="mt-0.5 text-[11px] text-zinc-400">No microphone audio was stored.</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {[
                      ['8 seconds', 'One short voice sample'],
                      ['On-device', 'Audio never gets stored'],
                      ['Optional', 'Skip and call anytime'],
                    ].map(([title, description]) => (
                      <div key={title} className="rounded-xl border border-white/[0.09] bg-black/20 p-3">
                        <p className="text-xs font-bold text-zinc-100">{title}</p>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-500">{description}</p>
                      </div>
                    ))}
                  </div>
                )}

                {voiceEnrollmentStatus === 'error' && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-3 text-xs text-amber-200">
                    <AlertCircle size={15} className="mt-0.5 shrink-0" />
                    I couldn’t capture enough clear speech. Move closer to the microphone and try once more.
                  </div>
                )}

                {voiceEnrollmentStatus !== 'recording' && (
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    {voiceEnrollmentStatus !== 'ready' && (
                      <button
                        type="button"
                        onClick={skipSpeakerLockAndStartCall}
                        className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-bold text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white"
                      >
                        Skip &amp; start call
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={voiceEnrollmentStatus === 'ready' ? () => void handleStartCall() : () => void startVoiceEnrollment()}
                      className="flex items-center justify-center gap-2 rounded-xl bg-[#E7C477] px-5 py-3 text-sm font-extrabold text-zinc-950 shadow-lg transition-colors hover:bg-[#F2D58D]"
                    >
                      {voiceEnrollmentStatus === 'ready' ? <Phone size={16} /> : <Mic size={16} />}
                      {voiceEnrollmentStatus === 'ready' ? 'Start voice call' : voiceEnrollmentStatus === 'error' ? 'Try again' : 'Enroll my voice'}
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Voice Call Simulator Overlay */}
      <AnimatePresence>
        {isCallActive && showCallDetails && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-2 z-[80] bg-[#121316]/98 backdrop-blur-2xl flex flex-col p-2.5 sm:p-3 overflow-hidden rounded-2xl sm:rounded-3xl border border-white/[0.12] shadow-2xl"
          >
            <button type="button" className="self-start min-h-11 px-3 text-sm text-[#E7C477]" onClick={()=>setShowCallDetails(false)}>← Back to chat</button>
            <div className="flex flex-wrap items-center justify-between gap-2 flex-shrink-0 mb-1">
              <div className="flex min-w-0 items-center gap-2">
                {activePersona?.avatar || activePersona?.referenceImage ? (
                  <img 
                    src={activePersona.avatar || activePersona.referenceImage}
                    alt={activePersona.name} 
                    className="w-8 h-8 shrink-0 rounded-full border border-white/20 object-cover shadow-sm"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      const fallback = activePersona?.referenceImage && target.src !== activePersona.referenceImage
                        ? activePersona.referenceImage
                        : (activePersona?.additionalReferenceImages?.[0] || '/demo/ai_sample_influencer.png');
                      if (target.src !== fallback) target.src = fallback;
                    }}
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-white/[0.06] border border-white/15 flex items-center justify-center">
                    <Bot size={18} className="text-zinc-300" />
                  </div>
                )}
                <div>
                  <h3 className="font-extrabold text-white text-sm leading-tight">{activePersona.name}</h3>
                  <span className="text-xs text-zinc-400 font-bold uppercase tracking-wider">{activePersona.niche}</span>
                </div>
              </div>

              {/* Voice Status & Voice Engine Selector & Call Duration */}
              <div className="flex w-full min-w-0 flex-wrap items-center gap-2">
                <div 
                  className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-semibold rounded-lg px-2 py-0.5 backdrop-blur-md transition-all shadow-sm max-w-[150px] truncate"
                  title={selectedVoiceEngine === 'grok-tts' ? 'Grok saved clone' : selectedVoiceEngine.startsWith(venicePending) ? 'Venice preset voice' : selectedVoiceEngine === 'cartesia-sonic' ? 'Cartesia stock voice; not the saved persona clone' : selectedVoiceEngine === 'fal_maya_stream' ? 'Maya generated voice; not the saved persona clone' : `Using ${activePersona.name}'s saved voice`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
                  <span className="truncate">🎙️ {activePersona.name}</span>
                </div>
                <div className="relative min-w-0 flex-1 basis-48">
                  <CompanyModelSelect
                    value={voiceLlmModel}
                    onChange={event => handleVoiceLlmChange(event.target.value)}
                    className="w-full min-w-0 bg-[#1c1d22] hover:bg-[#222329] border border-amber-400/25 text-amber-100 text-xs font-semibold rounded-lg px-2 py-0.5 outline-none cursor-pointer backdrop-blur-md transition-all"
                    title={isPro ? 'Select conversation LLM' : 'Choose what the conversation should prioritize'}
                    aria-label={isPro ? 'Conversation LLM' : 'Conversation priority'}
                  >
                    {PERSONA_LLM_OPTIONS.map((model, index) => (
                      <option key={model.id} value={model.id} className="bg-[#1c1d22] text-white">
                        {`${index + 1}. ${isPro ? `${model.name} (${model.badge})` : model.simpleLabel}`}
                      </option>
                    ))}
                  </CompanyModelSelect>
                </div>
                <div className="relative min-w-0 flex-1 basis-48">
                  <select
                    disabled={!!pinnedVoice.current}
                    value={selectedVoiceEngine}
                    onChange={e => handleVoiceEngineChange(e.target.value)}
                    className="w-full min-w-0 bg-[#1c1d22] hover:bg-[#222329] border border-white/[0.12] text-zinc-200 text-xs font-semibold rounded-lg px-2 py-0.5 outline-none cursor-pointer backdrop-blur-md transition-all"
                    title={isPro ? 'Select Voice Engine' : 'Choose what the voice should prioritize'}
                    aria-label="Voice engine"
                  >
                    {selectedVoiceEngine === 'grok-tts' && <option value="grok-tts">Grok · saved clone</option>}
                    {parseVeniceSelection(selectedVoiceEngine) && <option value={selectedVoiceEngine}>Venice · {parseVeniceSelection(selectedVoiceEngine)?.voice}</option>}
                    {VOICE_CALL_ENGINES.map(eng => (
                      <option key={eng.id} value={eng.id} disabled={eng.id === 'fal_maya_stream' && recognitionLanguage(activePersona).scribe !== 'en'} className="bg-[#1c1d22] text-white">
                        {eng.id === 'fal_maya_stream' && recognitionLanguage(activePersona).scribe !== 'en' ? 'Maya · English only' : `${eng.name} (${eng.badge})`}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  onClick={() => setShowVoiceAccuracyPanel(open => !open)}
                  className={cn(
                    "p-2 rounded-lg border text-zinc-300 transition-all cursor-pointer",
                    showVoiceAccuracyPanel
                      ? "bg-[#E7C477]/15 border-[#E7C477]/45 text-[#F2D58D]"
                      : "bg-white/5 border-white/10 hover:bg-white/10",
                  )}
                  title="Voice accuracy and pronunciation settings" aria-label="Voice accuracy and pronunciation settings"
                >
                  <SlidersHorizontal size={14} />
                </button>
                {voiceIdentityProfile?.enabled && (
                  <button
                    type="button"
                    onClick={() => setShowVoiceAccuracyPanel(true)}
                    className={cn(
                      'hidden sm:flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors',
                      ignoredSpeakerCount > 0
                        ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                        : 'border-white/10 bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08]',
                    )}
                    title="Open Speaker Lock details"
                  >
                    <ShieldCheck size={12} />
                    {ignoredSpeakerCount > 0 ? `${ignoredSpeakerCount} ignored` : 'Speaker Lock'}
                  </button>
                )}
                {lastVoiceLatency?.responseMs !== undefined && (
                  <div
                    className="hidden md:flex items-center gap-1.5 bg-amber-500/[0.08] border border-amber-500/20 rounded-full px-2.5 py-1 text-xs font-semibold text-amber-200"
                    title={`Client playback estimate, not acoustic latency. Speech start to transcript: ${formatLatency(lastVoiceLatency.recognitionMs)}; request to text: ${formatLatency(lastVoiceLatency.modelMs)}; text to playback: ${formatLatency(lastVoiceLatency.speechMs)}` }
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                    Reply estimate {formatLatency(lastVoiceLatency.responseMs)}
                  </div>
                )}
                {voicePlaybackNotice && (
                  <div className="basis-full text-xs text-[#E7C477]"><p role="status">{voicePlaybackNotice}</p>{voicePlaybackNotice.includes('Enable call audio')&&<button type="button" className="min-h-11 rounded-xl border border-[#E7C477]/40 px-3" onClick={()=>{void streamingAudioContextRef.current?.resume();void callAudioPlaybackRef.current.unlock().then(()=>setVoicePlaybackNotice('')).catch(()=>setVoicePlaybackNotice('Call audio is blocked. Tap Enable call audio to try again.'));}}>Enable call audio</button>}</div>
                )}
                {lastVoiceRoute && (
                  <div
                    className="flex max-w-full items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/[0.08] px-2.5 py-1 text-xs font-semibold text-emerald-200"
                    title={`Requested ${lastVoiceRoute.requestedModel}; answered by ${lastVoiceRoute.provider}`}
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    <span className="truncate">Answered by {lastVoiceRoute.provider}</span>
                  </div>
                )}
                {callStatus !== 'connecting' && (
                  <div className="bg-white/5 border border-white/10 rounded-full px-3 py-1 text-xs font-mono text-zinc-300">
                    {formatDuration(callDuration)}
                  </div>
                )}
              </div>
            </div>

            {verifyingSpeech && <p role="status" className="mx-2 mt-1 rounded-lg bg-[#E7C477]/10 px-3 py-1.5 text-[11px] text-[#E7C477]">Checking what you said…</p>}
            {pronunciationCandidate && <div className="mx-4 mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-[#E7C477]/30 p-3">
              <span className="text-xs text-zinc-300">Remember pronunciation</span>
              <input aria-label="Correction word" dir="auto" value={pronunciationCandidate.word} onChange={e=>setPronunciationCandidate({...pronunciationCandidate,word:e.target.value})} className="min-w-0 flex-1 rounded-lg bg-black/30 p-2"/>
              <input aria-label="Correct pronunciation" dir="auto" value={pronunciationCandidate.spokenAs} onChange={e=>setPronunciationCandidate({...pronunciationCandidate,spokenAs:e.target.value})} className="min-w-0 flex-1 rounded-lg bg-black/30 p-2"/>
              <button type="button" onClick={()=>void playTTS(pronunciationCandidate.spokenAs)} className="p-2" aria-label="Listen to corrected pronunciation"><Play size={16}/></button>
              <button type="button" onClick={()=>void saveLearnedPronunciation(pronunciationCandidate)} className="rounded-lg bg-[#E7C477] px-3 py-2 text-black">Remember</button>
              <button type="button" onClick={()=>setPronunciationCandidate(null)} className="p-2">Cancel</button>
            </div>}
            <AnimatePresence>
              {showVoiceAccuracyPanel && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  className="absolute top-16 right-4 sm:right-6 z-[70] w-[min(92vw,430px)] max-h-[72vh] overflow-y-auto custom-scrollbar rounded-2xl border border-white/[0.14] bg-[#17181d]/98 shadow-2xl backdrop-blur-2xl p-4 space-y-4"
                >
<SpeechAccuracySetting enabled={accurateTranscription} onChange={enabled=>{setAccurateTranscription(enabled);accountLocalStorage.setItem('voice_audio_verification',enabled?'on':'off');}}/>
                  <PronunciationSettings personaId={activePersona.id} revision={pronunciationRevision} onPreview={isCallActive ? text=>void playTTS(text) : undefined}/>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-white font-bold">
                        <BookOpen size={16} className="text-[#E7C477]" /> Voice Accuracy
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-1">
                        {voiceAccuracyProfile.corrections.length} learned correction{voiceAccuracyProfile.corrections.length === 1 ? '' : 's'} · {voiceAccuracyProfile.customTerms.length} vocabulary term{voiceAccuracyProfile.customTerms.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <button
                      onClick={() => setShowVoiceAccuracyPanel(false)}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                      aria-label="Close voice accuracy settings"
                    >
                      <X size={15} />
                    </button>
                  </div>

                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.05] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-amber-100">Live call health</p>
                        <p className="text-xs text-zinc-400 mt-0.5">Adaptive turn-taking on · interruption ready · connection recovery on</p>
                      </div>
                      <span className="flex items-center gap-1 text-xs font-bold text-emerald-300">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Active
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        ['Hearing', lastVoiceLatency?.recognitionMs],
                        ['AI', lastVoiceLatency?.modelMs],
                        ['Voice', lastVoiceLatency?.speechMs],
                        ['Reply', lastVoiceLatency?.responseMs],
                      ].map(([label, value]) => (
                        <div key={String(label)} className="rounded-lg bg-black/25 border border-white/[0.07] px-2 py-2 text-center">
                          <p className="text-xs uppercase tracking-wide text-zinc-500">{label}</p>
                          <p className="text-[11px] font-bold text-zinc-200 mt-0.5">{formatLatency(value as number | undefined)}</p>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-zinc-500">Reply measures the final transcript to the first audible persona response.</p>
                    {lastVoiceRoute && (
                      <p className="text-xs text-zinc-500">
                        Requested {lastVoiceRoute.requestedModel}; answered by <span className="text-zinc-300">{lastVoiceRoute.provider}</span>.
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-3 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-bold text-emerald-100">Speaker Lock</p>
                          {voiceIdentityProfile && (
                            <span className={cn(
                              'rounded-full px-2 py-0.5 text-xs font-bold uppercase tracking-wide border',
                              voiceIdentityProfile.enabled
                                ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                                : 'border-zinc-500/30 bg-zinc-500/10 text-zinc-400',
                            )}>
                              {voiceIdentityProfile.enabled ? 'Active' : 'Paused'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          Enroll your voice so longer turns from other people can be ignored.
                        </p>
                      </div>
                      {voiceEnrollmentStatus !== 'recording' && (
                        <button
                          onClick={startVoiceEnrollment}
                          className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-400 text-zinc-950 text-[11px] font-bold cursor-pointer hover:bg-emerald-300"
                        >
                          {voiceIdentityProfile ? 'Enroll again' : 'Enroll my voice'}
                        </button>
                      )}
                    </div>

                    {voiceEnrollmentStatus === 'recording' && (
                      <div className="rounded-lg border border-emerald-400/25 bg-black/25 p-3">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-xs font-bold text-emerald-200 animate-pulse">Speak naturally now…</p>
                          <span className="font-mono text-sm font-bold text-white">{voiceEnrollmentSeconds}s</span>
                        </div>
                        <p className="text-xs leading-relaxed text-zinc-400 mt-1.5">
                          Read a few normal sentences in your usual voice. Audio is not saved; only a compact voice signature is stored.
                        </p>
                        <button onClick={() => cancelVoiceEnrollment()} className="mt-2 text-xs text-zinc-500 hover:text-zinc-300 cursor-pointer">Cancel</button>
                      </div>
                    )}

                    {voiceIdentityProfile && voiceEnrollmentStatus !== 'recording' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={toggleVoiceIdentityLock}
                          className="px-2.5 py-1.5 rounded-lg border border-white/10 bg-black/20 text-xs font-bold text-zinc-200 hover:bg-white/[0.07] cursor-pointer"
                        >
                          {voiceIdentityProfile.enabled ? 'Pause lock' : 'Enable lock'}
                        </button>
                        <button
                          onClick={removeVoiceIdentityProfile}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-500/20 bg-rose-500/[0.06] text-xs font-bold text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                        >
                          Remove profile
                        </button>
                        <span className="ml-auto text-xs text-zinc-500">
                          {ignoredSpeakerCount} ignored this call
                          {lastSpeakerMatchScore !== null ? ` · last match ${Math.round(lastSpeakerMatchScore * 100)}%` : ''}
                        </span>
                      </div>
                    )}

                    {voiceEnrollmentStatus === 'error' && (
                      <p className="text-xs text-amber-300">Not enough clear speech was captured. Try again closer to the microphone.</p>
                    )}
                    <p className="text-xs text-zinc-500">Speaker Lock is a conversational filter, not identity authentication. Very short phrases are allowed when there is not enough audio to compare safely.</p>
                  </div>

                  <div className="rounded-xl border border-[#E7C477]/20 bg-[#E7C477]/[0.06] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#F2D58D]">Optional voice calibration</p>
                        <p className="text-xs text-zinc-400 mt-0.5">Read three short sentences so names and model terms are recognized correctly.</p>
                      </div>
                      {calibrationStep === null && (
                        <button
                          onClick={startVoiceCalibration}
                          className="px-3 py-1.5 rounded-lg bg-[#E7C477] text-zinc-950 text-[11px] font-bold cursor-pointer hover:bg-[#F2D58D]"
                        >
                          {voiceAccuracyProfile.calibrationCompletedAt ? 'Run again' : 'Start'}
                        </button>
                      )}
                    </div>

                    {calibrationStep !== null && (
                      <div className="space-y-2.5">
                        <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                          Sentence {calibrationStep + 1} of {VOICE_CALIBRATION_SENTENCES.length}
                        </div>
                        <p className="text-sm leading-relaxed text-white rounded-lg bg-black/25 border border-white/10 p-2.5">
                          “{VOICE_CALIBRATION_SENTENCES[calibrationStep]}”
                        </p>
                        {calibrationCapture ? (
                          <div className="space-y-2">
                            <p className="text-[11px] text-zinc-300"><span className="text-zinc-500">Heard:</span> “{calibrationCapture.heard}”</p>
                            <p className="text-xs text-emerald-300">
                              {calibrationCapture.corrections.length > 0
                                ? `${calibrationCapture.corrections.length} pronunciation correction${calibrationCapture.corrections.length === 1 ? '' : 's'} found.`
                                : 'Perfect match — no correction needed.'}
                            </p>
                            <button
                              onClick={acceptCalibrationCapture}
                              className="w-full py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold cursor-pointer hover:bg-emerald-500/20"
                            >
                              <Check size={13} className="inline mr-1" />
                              {calibrationStep === VOICE_CALIBRATION_SENTENCES.length - 1 ? 'Finish calibration' : 'Save & next sentence'}
                            </button>
                          </div>
                        ) : (
                          <p className="text-[11px] text-emerald-300 animate-pulse">Listening — read the sentence naturally…</p>
                        )}
                        <button onClick={cancelVoiceCalibration} className="text-xs text-zinc-500 hover:text-zinc-300 cursor-pointer">Cancel calibration</button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-bold text-zinc-200">Add a correction manually</p>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={manualHeardDraft}
                        onChange={event => setManualHeardDraft(event.target.value)}
                        placeholder="App heard…"
                        className="min-w-0 rounded-lg bg-black/25 border border-white/10 px-2.5 py-2 text-xs text-white outline-none focus:border-[#E7C477]/50"
                      />
                      <input
                        value={manualIntendedDraft}
                        onChange={event => setManualIntendedDraft(event.target.value)}
                        onKeyDown={event => { if (event.key === 'Enter') saveManualVoiceCorrection(); }}
                        placeholder="You meant…"
                        className="min-w-0 rounded-lg bg-black/25 border border-white/10 px-2.5 py-2 text-xs text-white outline-none focus:border-[#E7C477]/50"
                      />
                    </div>
                    <button
                      onClick={saveManualVoiceCorrection}
                      disabled={!manualHeardDraft.trim() || !manualIntendedDraft.trim()}
                      className="w-full py-2 rounded-lg bg-white/[0.06] border border-white/10 text-zinc-200 text-xs font-bold disabled:opacity-40 cursor-pointer hover:bg-white/10"
                    >
                      <Plus size={13} className="inline mr-1" /> Add to personal vocabulary
                    </button>
                  </div>

                  {voiceAccuracyProfile.corrections.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-zinc-200">Learned corrections</p>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto custom-scrollbar">
                        {voiceAccuracyProfile.corrections.slice(0, 12).map(correction => (
                          <div key={`${correction.heard}-${correction.intended}`} className="flex items-center gap-2 rounded-lg bg-black/20 border border-white/[0.07] px-2.5 py-2 text-[11px]">
                            <span className="text-zinc-500 truncate">{correction.heard}</span>
                            <span className="text-[#E7C477]">→</span>
                            <span className="text-zinc-200 truncate flex-1">{correction.intended}</span>
                            <button
                              onClick={() => updateVoiceAccuracyProfile(profile => ({
                                ...profile,
                                corrections: profile.corrections.filter(item => item !== correction),
                              }))}
                              className="p-1 text-zinc-600 hover:text-rose-400 cursor-pointer"
                              title="Remove correction"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Visualizer Area */}
            <div className="flex-1 min-h-0 w-full flex flex-col items-center justify-start gap-2 my-1 relative">
              {/* Status Indicator */}
              <div className="text-center z-10 min-h-[38px] flex flex-col items-center justify-center px-4">
                {liveUserSpeech ? (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex items-center justify-center px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs sm:text-sm font-medium shadow-sm backdrop-blur-md max-w-[420px]"
                  >
                    <span className="truncate max-w-[360px]">🎙️ "{liveUserSpeech}"</span>
                  </motion.div>
                ) : (
                  <>
                    <span className="text-xs text-zinc-400 font-bold uppercase tracking-widest block mb-1">
                      {callStatus === 'connecting' ? 'Calling...' : 
                       callStatus === 'thinking' ? `${activePersona?.name || 'Persona'} Thinking` :
                       callStatus === 'speaking' ? `${activePersona?.name || 'Persona'} Speaking` :
                       callStatus === 'listening' ? 'Listening to You' : 'Connected'}
                    </span>
                    <p className="text-xs text-zinc-400 font-medium">
                      {callStatus === 'connecting' ? 'Establishing secure connection...' : 
                       callStatus === 'thinking' ? 'Preparing a response — you can interrupt anytime...' :
                       callStatus === 'speaking' ? `${activePersona?.name || 'Persona'} is speaking...` :
                       callStatus === 'listening' ? 'Speak now or type below...' : 'Call in progress'}
                    </p>
                  </>
                )}
              </div>


              <SpokenImageCallHelp draft={voiceImageDraft} quote={quoteSpokenImage} dismiss={() => setVoiceImageDraft(null)} />
              {transcriptionNotice && <div role="status"  className="w-full max-w-2xl shrink-0 rounded-xl border border-amber-400/25 bg-amber-400/5 px-3 py-2 text-xs text-amber-200">{transcriptionNotice} {pendingVoiceConfirmation && <button type="button" onClick={() => handleSendCallMessage()} className="ml-2 underline">Send text below</button>}</div>}
              {/* Pulsing Glowing Avatar */}
              <div className={cn("relative flex flex-col items-center justify-center transition-all duration-300", activeCallMedia ? "w-12 h-12" : "w-16 h-16")}>
                {/* Outer Glow Pulse Rings */}
                <motion.div
                  animate={{
                    scale: callStatus === 'speaking' ? [1, 1.2, 1] : [1, 1.08, 1],
                    opacity: callStatus === 'speaking' ? [0.4, 0.7, 0.4] : [0.15, 0.3, 0.15]
                  }}
                  transition={{
                    repeat: Infinity,
                    duration: callStatus === 'speaking' ? 1.5 : 3,
                    ease: "easeInOut"
                  }}
                  className="absolute inset-0 rounded-full bg-emerald-500/10 blur-xl"
                />
                <motion.div
                  animate={{
                    scale: callStatus === 'speaking' ? [1, 1.35, 1] : [1, 1.15, 1],
                    opacity: callStatus === 'speaking' ? [0.25, 0.4, 0.25] : [0.1, 0.2, 0.1]
                  }}
                  transition={{
                    repeat: Infinity,
                    duration: callStatus === 'speaking' ? 2 : 4,
                    ease: "easeInOut"
                  }}
                  className="absolute inset-[-10px] rounded-full bg-white/[0.04] blur-2xl"
                />

                {/* Main Avatar Wrapper */}
                <div 
                  className={cn(
                    "rounded-full overflow-hidden border-2 border-white/20 shadow-2xl relative z-10 transition-all",
                    activeCallMedia ? "w-10 h-10" : "w-14 h-14"
                  )}
                >
                  {activePersona?.referenceImage || activePersona?.avatar ? (
                    <img 
                      src={activePersona.avatar || activePersona.referenceImage}
                      alt={activePersona?.name || 'Persona'} 
                      className="w-full h-full object-cover" 
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        const fallback = activePersona?.referenceImage && target.src !== activePersona.referenceImage
                          ? activePersona.referenceImage
                          : (activePersona?.additionalReferenceImages?.[0] || '/demo/ai_sample_influencer.png');
                        if (target.src !== fallback) target.src = fallback;
                      }}
                    />
                  ) : (
                    <div className="w-full h-full bg-white/[0.06] flex items-center justify-center">
                      <Bot size={activeCallMedia ? 32 : 48} className="text-zinc-300" />
                    </div>
                  )}
                </div>
              </div>

              {/* Waveform Visualizer */}
              <div className="h-4 shrink-0 flex items-end justify-center gap-1 w-full max-w-[220px] px-4 z-10">
                {[...Array(16)].map((_, i) => (
                  <motion.div
                    key={i}
                    animate={callStatus === 'speaking' ? {
                      height: [6, 12 + (i % 5) * 4, 6]
                    } : callStatus === 'listening' ? {
                      height: [6, 10, 6]
                    } : {
                      height: [6, 6, 6]
                    }}
                    transition={{
                      repeat: Infinity,
                      duration: 0.5 + (i % 4) * 0.2,
                      ease: "easeInOut",
                      delay: i * 0.03
                    }}
                    className={cn(
                      "w-1.5 rounded-full",
                      callStatus === 'speaking' ? "bg-gradient-to-t from-emerald-500 to-teal-300" :
                      callStatus === 'listening' ? "bg-teal-400/50" : "bg-white/10"
                    )}
                    style={{ height: '6px' }}
                  />
                ))}
              </div>

              {/* Live Media Card if Persona Shared Photo/Video */}
              <AnimatePresence>
                {activeCallMedia && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.92, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.92, y: 8 }}
                    onClick={() => {
                      if (activeCallMedia.type === 'image') {
                        setLightboxMedia({ url: activeCallMedia.url, prompt: activeCallMedia.prompt });
                      } else {
                        setFullScreenModalMedia({ type: activeCallMedia.type, url: activeCallMedia.url, prompt: activeCallMedia.prompt });
                      }
                    }}
                    className="relative group rounded-2xl overflow-hidden border border-white/20 bg-black/95 shadow-2xl w-full max-w-[340px] sm:max-w-[380px] mx-auto z-30 mb-2 backdrop-blur-md cursor-pointer hover:border-white/40 transition-all flex-shrink-0"
                    title="Click to view full screen, upscale & edit"
                  >
                    {activeCallMedia.type === 'image' ? (
                      <div className="relative w-full h-24 sm:h-32 bg-zinc-950 overflow-hidden flex-shrink-0">
                        <img
                          src={activeCallMedia.url}
                          alt="Shared Photo"
                          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <span className="px-4 py-2 rounded-full bg-black/90 text-white text-xs font-bold border border-white/20 backdrop-blur-md shadow-2xl flex items-center gap-1.5 transform group-hover:scale-105 transition-transform">
                            <Maximize2 size={13} className="text-[#E7C477]" /> Open Studio & Fullscreen
                          </span>
                        </div>
                      </div>
                    ) : (
                      <video
                        src={activeCallMedia.url}
                        controls
                        autoPlay
                        className="w-full h-60 sm:h-64 object-cover flex-shrink-0"
                      />
                    )}
                    <div className="absolute top-2.5 right-2.5 flex gap-1.5 opacity-90 group-hover:opacity-100 transition-opacity z-10">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (activeCallMedia.type === 'image') {
                            setLightboxMedia({ url: activeCallMedia.url, prompt: activeCallMedia.prompt });
                          } else {
                            setFullScreenModalMedia({ type: activeCallMedia.type, url: activeCallMedia.url, prompt: activeCallMedia.prompt });
                          }
                        }}
                        className="p-1.5 rounded-full bg-black/80 hover:bg-amber-600 text-white text-xs backdrop-blur-md transition-colors"
                        title="Enlarge Full Screen"
                      >
                        <Maximize2 size={12} />
                      </button>
                      <a
                        href={activeCallMedia.url}
                        download="persona-photo.png"
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="p-1.5 rounded-full bg-black/80 hover:bg-black text-white text-xs backdrop-blur-md transition-colors"
                        title="Download HD"
                      >
                        <Download size={12} />
                      </a>
                      {activeCallMedia.type === 'image' && activeCallMedia.messageId && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            const imageMessage = messagesRef.current.find(message => message.id === activeCallMedia.messageId);
                            if (imageMessage) handleDeleteGeneratedImage(imageMessage);
                          }}
                          className="p-1.5 rounded-full bg-black/80 hover:bg-rose-600 text-white text-xs backdrop-blur-md transition-colors"
                          title="Delete from conversation"
                          aria-label="Delete generated image"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveCallMedia(null);
                        }}
                        className="p-1.5 rounded-full bg-black/80 hover:bg-rose-600 text-white text-xs backdrop-blur-md transition-colors"
                        title="Close"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="p-2.5 bg-black/95 border-t border-white/10 flex items-center justify-between px-3">
                      <p className="text-[11px] text-amber-300 font-semibold truncate flex items-center gap-1.5">
                        <span>📸</span> Photo by {activePersona?.name || 'Creator'}
                      </p>
                      <span className="text-xs text-[#F2D58D] font-bold hover:underline flex items-center gap-1">
                        <Maximize2 size={10} /> Upscale / Edit
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Dynamic Live Captions & Spoken Dialogue Card */}
              <div className="w-full max-w-xl sm:max-w-2xl flex-1 min-h-0 bg-[#16171b]/95 border border-white/[0.12] rounded-2xl p-3.5 sm:p-4 shadow-2xl backdrop-blur-xl overflow-y-auto text-sm space-y-2.5 custom-scrollbar flex flex-col z-20">
                {!callTranscript || callTranscript.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-3">
                    <p className="text-xs text-zinc-500 font-medium italic">
                      ✨ Voice Call Connected — start speaking or type below
                    </p>
                  </div>
                ) : (
                  callTranscript.slice(-6).map((item, idx) => {
                    if (!item) return null;
                    const isPersona = item.role === 'persona';
                    const isLatest = idx === Math.min(callTranscript.length, 6) - 1;
                    return (
                      <motion.div
                        key={item.id || idx}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={cn(
                          "flex flex-col gap-1 p-2.5 rounded-xl transition-colors",
                          isPersona ? "bg-[#1f2026]/90 border border-white/[0.08]" : "bg-white/[0.04] border border-white/[0.04] self-end max-w-[85%]"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={cn(
                            "text-xs font-bold uppercase tracking-wider",
                            isPersona ? "text-[#E7C477]" : "text-zinc-400"
                          )}>
                            {isPersona ? (activePersona?.name || 'Creator') : getStoredUserName()}
                          </span>
                          {isPersona && isLatest && callStatus === 'speaking' && (
                            <span className="flex items-center gap-1 text-xs text-emerald-400 font-medium animate-pulse">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                              Speaking
                            </span>
                          )}
                          {!isPersona && item.source === 'voice' && editingVoiceTranscriptId !== item.id && (
                            <button
                              onClick={() => {
                                setEditingVoiceTranscriptId(item.id);
                                setVoiceCorrectionDraft(item.content);
                              }}
                              className="flex items-center gap-1 text-xs text-zinc-500 hover:text-[#F2D58D] cursor-pointer"
                              title="Correct what the app heard"
                            >
                              <Pencil size={10} /> Correct
                            </button>
                          )}
                        </div>

                        {editingVoiceTranscriptId === item.id ? (
                          <div className="space-y-2">
                            <p className="text-xs text-zinc-500">Heard: “{item.rawContent || item.content}”</p>
                            <input
                              autoFocus
                              value={voiceCorrectionDraft}
                              onChange={event => setVoiceCorrectionDraft(event.target.value)}
                              onKeyDown={event => {
                                if (event.key === 'Enter') saveInlineVoiceCorrection(item);
                                if (event.key === 'Escape') setEditingVoiceTranscriptId(null);
                              }}
                              className="w-full rounded-lg bg-black/30 border border-[#E7C477]/30 px-2.5 py-2 text-xs text-white outline-none focus:border-[#E7C477]"
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                onClick={() => setEditingVoiceTranscriptId(null)}
                                className="px-2 py-1 rounded-md text-xs text-zinc-400 hover:bg-white/10 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                onClick={() => saveInlineVoiceCorrection(item)}
                                className="px-2 py-1 rounded-md text-xs font-bold bg-[#E7C477] text-zinc-950 cursor-pointer"
                              >
                                Learn correction
                              </button>
                            </div>
                          </div>
                        ) : item.type === 'loading' ? (
                          <GeneratingProgressBubble
                            msgId={item.id}
                            label={item.content}
                            compact
                          />
                        ) : item.type === 'image' ? (
                          <div className="mt-2 flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-black/40 p-2.5 rounded-xl border border-white/10">
                            {item.content && (
                              <img
                                src={item.content}
                                alt="Shared photo"
                                onClick={() => setLightboxMedia({ url: item.content, prompt: item.prompt })}
                                className="w-24 h-24 rounded-lg object-cover border border-[#E7C477]/40 hover:scale-105 transition-transform cursor-pointer shadow-lg"
                              />
                            )}
                            <div className="space-y-1">
                              <p className="text-xs text-zinc-300 font-medium">Shared a portrait with you</p>
                              <button
                                onClick={() => setLightboxMedia({ url: item.content, prompt: item.prompt })}
                                className="text-xs font-bold text-[#F2D58D] hover:underline cursor-pointer flex items-center gap-1"
                              >
                                <Maximize2 size={11} /> Upscale & Edit Studio
                              </button>
                            </div>
                          </div>
                        ) : item.type === 'video' ? (
                          <div className="mt-2">
                            <video
                              src={item.content}
                              controls
                              className="w-48 rounded-xl border border-amber-500/40 shadow-lg"
                            />
                          </div>
                        ) : item.type === 'error' ? (
                          <p className="text-xs text-rose-400 font-medium">{item.content}</p>
                        ) : (
                          <p className={cn(
                            "text-xs sm:text-[13px] leading-relaxed",
                            isPersona ? "text-zinc-100 font-normal" : "text-zinc-300"
                          )}>
                            {item.content || ''}
                          </p>
                        )}
                      </motion.div>
                    );
                  })
                )}
                <div ref={callTranscriptEndRef} />
              </div>

              {/* Call Controls Bar */}
              <div className="shrink-0 w-full max-w-xl sm:max-w-2xl bg-[#16171b]/95 border border-white/[0.12] rounded-2xl p-2.5 sm:p-3 shadow-2xl backdrop-blur-xl flex items-center justify-between gap-2 z-20">
                {/* Mute Button */}
                <button
                  onClick={() => setIsMuted(!isMuted)}
                  aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
                  aria-pressed={isMuted}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer",
                    isMuted
                      ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                      : "bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10"
                  )}
                >
                  {isMuted ? <MicOff size={14} /> : <Mic size={14} />}
                  <span className="hidden sm:inline">{isMuted ? "Unmute" : "Mute"}</span>
                </button>

                {/* Call Input / Quick Chat */}
                <div className="flex-1 flex items-center gap-1.5 bg-[#101114] border border-white/10 rounded-xl px-2.5 py-1">
                  <input
                    type="text"
                    aria-label="Message during call"
                    value={callInput}
                    onChange={(e) => setCallInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSendCallMessage();
                    }}
                    placeholder="Type to speak or ask for a photo..."
                    className="w-full bg-transparent text-xs text-white placeholder-zinc-500 outline-none"
                  />
                  <button
                    onClick={() => handleSendCallMessage()}
                    disabled={!callInput.trim()}
                    aria-label="Send call message"
                    className="p-1 rounded-lg bg-[#E7C477] text-zinc-950 disabled:opacity-40 font-bold transition-opacity cursor-pointer"
                  >
                    <Send size={12} />
                  </button>
                </div>

                {/* End Call Button */}
                <button
                  onClick={handleEndCall}
                  aria-label="End call"
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-all shadow-lg active:scale-95 cursor-pointer"
                >
                  <PhoneOff size={14} />
                  <span className="hidden sm:inline">End</span>
                </button>
              </div>

            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <MediaJobCenter
        isOpen={showMediaJobCenter}
        onClose={() => setShowMediaJobCenter(false)}
        onOpenResult={handleOpenMediaJobResult}
        onJobCompleted={handleRecoveredMediaJob}
      />

      {/* Brand New Almost Fullscreen Image Lightbox Modal with Upscale, Edit, and Download */}
      {lightboxMedia && (
        <ImageLightboxModal
          isOpen={!!lightboxMedia}
          onClose={() => setLightboxMedia(null)}
          imageUrl={lightboxMedia.url}
          prompt={lightboxMedia.prompt}
          persona={activePersona}
          initialMode={lightboxMedia.initialMode}
          onImageUpdated={handlePersistStudioImageVersion}
          onAnimateImage={handleAnimateImageFromStudio}
          onCreateTalkingAvatar={handleCreateTalkingAvatarFromStudio}
        />
      )}

      {/* Video Modal fallback if a video is clicked */}
      <AnimatePresence>
        {fullScreenModalMedia && fullScreenModalMedia.type === 'video' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-2xl flex flex-col items-center justify-center p-4 sm:p-8"
            onClick={() => setFullScreenModalMedia(null)}
          >
            <div className="absolute top-4 right-4 sm:top-6 sm:right-6 flex items-center gap-3 z-30">
              <a
                href={fullScreenModalMedia.url}
                download="persona-video.mp4"
                target="_blank"
                rel="noreferrer"
                onClick={e => e.stopPropagation()}
                className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold backdrop-blur-md border border-white/20 transition-all flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <Download size={13} />
                <span>Download Video</span>
              </a>
              <button
                onClick={() => setFullScreenModalMedia(null)}
                className="w-11 h-11 rounded-full bg-white/15 hover:bg-rose-600 text-white text-xl font-bold flex items-center justify-center backdrop-blur-md border border-white/20 transition-all cursor-pointer shadow-xl active:scale-90"
                title="Close (Esc)"
              >
                ✕
              </button>
            </div>

            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="relative max-w-full max-h-[85vh] flex items-center justify-center"
              onClick={e => e.stopPropagation()}
            >
              <video
                src={fullScreenModalMedia.url}
                controls
                autoPlay
                className="max-w-[90vw] max-h-[82vh] object-contain rounded-2xl border border-white/15 shadow-2xl"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ultra-Premium Luxury Studio Settings Modal */}
      <>
        {showEngineSettings && (
          createPortal(<motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            ref={engineDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Chat settings"
            onKeyDown={event => {
              if (event.key === 'Escape') setShowEngineSettings(false);
              if (event.key === 'Tab') {
                const nodes = Array.from(engineDialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), input:not(:disabled), summary') || []).filter(node=>node.getClientRects().length>0 && node.tabIndex>=0);
                const first = nodes[0], last = nodes[nodes.length - 1];
                if (event.shiftKey && (document.activeElement === first || document.activeElement === engineDialogRef.current)) { event.preventDefault(); last?.focus(); }
                else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
              }
            }}
            className="fixed inset-0 z-[10020] bg-black/85 backdrop-blur-xl flex items-center justify-center p-4 sm:p-6"
            onClick={() => setShowEngineSettings(false)}
          >
            <div className="flex w-full justify-center" onClick={event=>event.stopPropagation()}>
              <PersonaControls onCallSettings={()=>{setShowEngineSettings(false);if(isCallActive)setShowCallDetails(true);else if(!directCall)setNativeCallRequest(n=>n+1);}} personaName={activePersona.name}
                onClose={()=>setShowEngineSettings(false)} mode={activeSegment} onMode={value=>{setActiveSegment(value);accountLocalStorage.setItem('persona_chat_mode',value);}}
                model={voiceLlmModel} onModel={handleVoiceLlmChange} models={PERSONA_LLM_OPTIONS.map(model=>({id:model.id,name:model.name}))}
                videoPhoto={!walletCalls && <VideoCallPhoto face={activePersona}/>}
                remix={<VoiceRemix expanded key={activePersona.id} voiceId={/^eleven/.test(resolvePersonaVoiceEngine(activePersona, AUTO_PERSONA_VOICE_ENGINE)) ? activePersona.voiceId : undefined} voiceName={activePersona.voiceName || activePersona.name} disabled={isCallActive} onApply={async voice=>{
                  const updated = await api.personas.update({...activePersona,voiceId:voice.voiceId,voiceEngine:'elevenlabs',voiceName:voice.name,voiceBinding:undefined,voiceSampleUrl:'',audioSamples:[]});
                  window.dispatchEvent(new CustomEvent('persona-updated',{detail:updated}));
                  window.dispatchEvent(new CustomEvent('personas-refresh'));
                }}/>}
                dialectTeaching={<DialectTeaching key={activePersona.id} onUseDialect={id=>updateCallPreferences({...callPreferences,mode:'arabic',dialect:id==='jordanian-syrian'?'levantine':id})} disabled={isCallActive} onPreview={async text=>{const result=await api.voice.generateSpeech({text,activePersona,engine:resolvePersonaVoiceEngine(activePersona,selectedVoiceEngine),voiceId:activePersona.voiceId,voiceReference:typeof getSavedPersonaVoice(activePersona).voiceReference==='string'?getSavedPersonaVoice(activePersona).voiceReference as string:undefined,speechModel:resolvePersonaVoiceEngine(activePersona,selectedVoiceEngine)});return result.audioUrl;}}/>}
                media={<>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <ControlSelect label="Image model" value={selectedEditModelId} choices={editModels} disabled={!modelsLoaded}
                      onChange={value=>{setSelectedEditModelId(value);accountLocalStorage.setItem('persona_chat_image_model',value);}} />
                    <ControlSelect label="Video model" value={selectedVideoModelId} choices={videoModels} disabled={!modelsLoaded}
                      onChange={value=>{setSelectedVideoModelId(value);accountLocalStorage.setItem('persona_chat_video_model',value);}} />
                  </div>
                  <PersonaReviewControls models={reviewModels} loaded={modelsLoaded} adult={routing.adult} />
                  <label className="flex items-center justify-between gap-3 text-sm text-zinc-300">
                    Also check images against my prompt
                    <input type="checkbox" checked={strictMediaFidelity}
                      onChange={e=>{setStrictMediaFidelity(e.target.checked);localStorage.setItem('persona_strict_media_fidelity',String(e.target.checked));}}
                      className="size-5 accent-[#E7C477]"/>
                  </label>
                </>}
                onMemory={()=>{setShowEngineSettings(false);openMemoryCenter();}}
                onDeleteConversation={()=>{if(window.confirm('Delete this conversation? Saved memories and voice settings will stay.')){clearHistory();setShowEngineSettings(false);}}}
              />
            </div>
          </motion.div>, document.body)
        )}
      </>

      {/* Persona Reference Photo Gallery & Primary Selector Modal */}
      <PersonaReferenceModal
        isOpen={isReferenceModalOpen}
        onClose={() => setIsReferenceModalOpen(false)}
        persona={activePersona}
        onPersonaUpdated={(updated) => {
          if (onSelectPersona) onSelectPersona(updated.id);
        }}
      />
      </div>
    </div>
  );
}

function GeneratingProgressBubble({ 
  msgId,
  label, 
  onCancel,
  compact = false,
}: { 
  msgId?: string;
  label?: string; 
  onCancel?: (id: string) => void;
  compact?: boolean;
}) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setElapsedSeconds(previous => previous + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const cleanLabel = label
    ? label.replace(/Generating photoshoot of .* in (.*)\.\.\./i, 'Generating ($1)...')
           .replace(/Generating photoshoot with .*\.\.\./i, 'Generating photoshoot...')
           .replace(/Generating photo with .*\.\.\./i, 'Generating photo...')
           .replace(/Generating photoshoot of .*\.\.\./i, 'Generating photoshoot...')
           .replace(/Creating talking video with .*\.\.\./i, 'Creating video...')
           .replace(/Recording voice note for you\.\.\./i, 'Recording voice...')
           .replace(/Rendering video clip with .*\.\.\./i, 'Rendering video...')
    : 'Preparing your request...';

  const lowerLabel = cleanLabel.toLowerCase();
  const isVideo = /video|rendering/.test(lowerLabel);
  const isVoice = /voice|recording/.test(lowerLabel);
  const isImage = !isVideo && !isVoice && /image|photo|picture|visual/.test(lowerLabel);
  const title = isVideo
    ? 'Video generation in progress'
    : isVoice
      ? 'Voice note in progress'
      : isImage
        ? 'Image generation in progress'
        : 'Working on your request';
  const ActivityIcon = isVideo ? Video : isVoice ? Mic : isImage ? ImageIcon : Sparkles;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${title}. ${cleanLabel}`}
      className={cn(
        'group/loading relative overflow-hidden bg-[#151515]/98 backdrop-blur-md border border-[#E7C477]/45 rounded-2xl rounded-tl-sm shadow-xl shadow-black/60 transition-all',
        compact ? 'px-3 py-2.5 min-w-[230px] max-w-[320px]' : 'px-4 py-3.5 min-w-[280px] w-[min(380px,78vw)]',
      )}
    >
      <motion.div
        aria-hidden="true"
        className="absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-[#E7C477]/10 to-transparent"
        animate={{ x: ['0%', '300%'] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
      />

      <div className="relative flex items-center gap-3">
        <div className={cn(
          'relative flex-shrink-0 rounded-xl bg-[#E7C477]/10 border border-[#E7C477]/25 flex items-center justify-center',
          compact ? 'w-9 h-9' : 'w-11 h-11',
        )}>
          <ActivityIcon size={compact ? 17 : 20} className="text-[#F2D58D]" />
          <Loader2
            size={compact ? 29 : 36}
            className="absolute text-[#E7C477]/55 animate-spin"
            strokeWidth={1.25}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className={cn('font-bold text-zinc-100 truncate', compact ? 'text-xs' : 'text-sm')}>
              {title}
            </p>
            <span className="text-xs font-mono font-semibold text-[#F2D58D]/80 tabular-nums flex-shrink-0">
              {elapsedSeconds}s
            </span>
          </div>
          <p className={cn('text-zinc-400 truncate mt-0.5', compact ? 'text-xs' : 'text-[11px]')}>
            {cleanLabel}
          </p>
          <div className="mt-2 h-1.5 bg-white/[0.08] rounded-full overflow-hidden">
            <motion.div
              className="h-full w-2/5 bg-gradient-to-r from-[#9C7A3C] via-[#F2D58D] to-[#B99655] rounded-full"
              animate={{ x: ['-110%', '260%'] }}
              transition={{ duration: 1.35, repeat: Infinity, ease: 'easeInOut' }}
            />
          </div>
        </div>

        <div className="flex items-center flex-shrink-0">
          {onCancel && msgId && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCancel(msgId);
              }}
              className="w-6 h-6 rounded-full bg-white/[0.06] hover:bg-rose-500 text-zinc-400 hover:text-white flex items-center justify-center transition-all cursor-pointer"
              title="Cancel generation"
              aria-label="Cancel generation"
            >
              <X size={12} strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface BubbleProps {
  msg: ChatMessage;
  persona: Persona;
  isLatest: boolean;
  onSaveToVault: (msg: ChatMessage) => void;
  isSaving: boolean;
  isSaved: boolean;
  onImageClick?: (url: string, prompt?: string, initialMode?: ImageStudioMode) => void;
  onGenerateTalkingVideo?: (msg: ChatMessage) => void;
  onSetAsPrimaryReference?: (url: string) => void;
  onCancelGeneration?: (id: string) => void;
  onDeleteImage?: (msg: ChatMessage) => void;
  onCopyImage?: (msg: ChatMessage) => void;
}

function MessageBubble({ msg, persona, isLatest, onSaveToVault, isSaving, isSaved, onImageClick, onGenerateTalkingVideo, onSetAsPrimaryReference, onCancelGeneration, onDeleteImage, onCopyImage }: BubbleProps) {
  const isUser = msg.role === 'user';
  const shouldType = !isUser && msg.type === 'text' && isLatest;
  const { displayed, done } = useTypewriter(shouldType ? msg.content : '', 14);
  const textToShow = shouldType ? displayed : msg.content;
  const [showCopyAction, setShowCopyAction] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (copyResetTimerRef.current) clearTimeout(copyResetTimerRef.current);
  }, []);

  const revealCopyAction = () => {
    if (msg.content.trim()) setShowCopyAction(true);
  };

  const handleMessageKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      revealCopyAction();
    }
  };

  const handleCopyMessage = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    try {
      await copyTextToClipboard(msg.content);
      setCopied(true);
      toast.success('Message copied');
      if (copyResetTimerRef.current) clearTimeout(copyResetTimerRef.current);
      copyResetTimerRef.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Could not copy this message');
    }
  };

  const copyAction = showCopyAction && msg.content.trim() ? (
    <motion.button
      type="button"
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      onClick={handleCopyMessage}
      className={cn(
        'flex-shrink-0 w-7 h-7 rounded-lg border flex items-center justify-center transition-colors cursor-pointer',
        copied
          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
          : 'bg-[#24252b] hover:bg-[#2e3036] border-white/[0.10] text-zinc-400 hover:text-white',
      )}
      title={copied ? 'Copied' : 'Copy entire message'}
      aria-label={copied ? 'Message copied' : 'Copy entire message'}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </motion.button>
  ) : null;

  if (isUser) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="flex flex-col items-end my-1"
      >
        {msg.attachment && (
          <div className="mb-2 max-w-[75%] rounded-2xl overflow-hidden border border-white/10 shadow-lg bg-[#141518]">
            {msg.attachment.type === 'image' ? (
              <img 
                src={msg.attachment.url} 
                alt="" 
                onClick={() => onImageClick?.(msg.attachment!.url, msg.content)}
                className="w-full max-h-56 object-cover rounded-2xl cursor-pointer hover:opacity-90 transition-opacity" 
              />
            ) : msg.attachment.type === 'video' ? (
              <video src={msg.attachment.url} controls className="w-full max-h-56 object-cover rounded-2xl" />
            ) : (
              <div className="p-3 bg-white/[0.04] flex items-center gap-2 text-xs font-semibold text-zinc-300">
                <FileText size={16} />
                <span>{msg.attachment.name}</span>
              </div>
            )}
          </div>
        )}
        <div className="flex items-center justify-end gap-1.5 max-w-full">
          {copyAction}
          <div
            role="button"
            tabIndex={0}
            onClick={revealCopyAction}
            onKeyDown={handleMessageKeyDown}
            title="Click to show copy button"
            className="max-w-[75%] bg-[#28292f] hover:bg-[#2e2f36] border border-white/[0.12] text-zinc-100 rounded-2xl rounded-br-sm px-3.5 py-2.5 text-[12.5px] sm:text-[13px] leading-relaxed shadow-sm transition-colors cursor-pointer select-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E7C477]/60"
          >
            {msg.content}
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="flex gap-2.5 items-start my-1"
    >
      <div className="flex-shrink-0 w-7 h-7 rounded-lg overflow-hidden bg-white/[0.06] border border-white/10 flex items-center justify-center shadow-sm mt-0.5">
        {persona.referenceImage || persona.avatar ? (
          <PersonaAvatar src={persona.avatar || persona.referenceImage} alt={persona.name} className="w-full h-full object-cover" />
        ) : (
          <Bot size={13} className="text-zinc-400" />
        )}
      </div>

      <div className="max-w-[78%] space-y-1">
        {msg.type === 'text' && (
          <div className="flex items-center gap-1.5 max-w-full">
            <div
              role="button"
              tabIndex={0}
              onClick={revealCopyAction}
              onKeyDown={handleMessageKeyDown}
              title="Click to show copy button"
              className="bg-[#1c1d22] border border-white/[0.08] text-zinc-100 rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-[12.5px] sm:text-[13px] leading-relaxed shadow-sm cursor-pointer select-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E7C477]/60"
            >
              {textToShow}
              {shouldType && !done && (
                <span className="inline-block w-0.5 h-3 bg-zinc-400 ml-1 animate-pulse rounded-sm" />
              )}
            </div>
            {copyAction}
          </div>
        )}

        {msg.type === 'voice_note' && (
          <VoiceNoteBubble
            audioUrl={msg.audioUrl || msg.content}
            duration={msg.duration}
            transcript={msg.transcript || msg.content}
            senderName={persona.name}
            isPersona={true}
          />
        )}

        {msg.type === 'loading' && (
          <GeneratingProgressBubble 
            msgId={msg.id}
            label={msg.content} 
            onCancel={onCancelGeneration} 
          />
        )}

        {msg.type === 'image' && (
          <div className="rounded-2xl rounded-tl-sm overflow-hidden border border-white/[0.12] max-w-[340px] sm:max-w-[380px] bg-[#141822] shadow-xl group">
            <div 
              className="relative cursor-pointer overflow-hidden bg-black/40"
              onClick={() => onImageClick?.(msg.content, msg.prompt)}
              title="Open Media Studio"
            >
              <img
                src={msg.content}
                alt="Generated photoshoot"
                className="h-[260px] w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.01] sm:h-[300px]"
                onError={e => { (e.target as HTMLImageElement).alt = 'Failed to load image'; }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center p-4">
                <span className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-black/85 text-white text-xs font-bold backdrop-blur-md shadow-2xl border border-[#E7C477]/40 transform group-hover:scale-105 transition-transform">
                  <Maximize2 size={14} className="text-[#F2D58D]" /> Open Media Studio
                </span>
              </div>
            </div>
            <div className="bg-[#10141D] px-3 py-2 flex items-center justify-between gap-1.5 border-t border-white/[0.08] flex-wrap">
              {/* Set as Persona Primary Reference Button */}
              {onSetAsPrimaryReference && (
                <button
                  type="button"
                  onClick={() => onSetAsPrimaryReference(msg.content)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-sm active:scale-95 ${
                    persona.referenceImage === msg.content || persona.avatar === msg.content
                      ? 'bg-[#E7C477]/25 border border-[#E7C477]/70 text-[#F2D58D]'
                      : 'bg-[#E7C477]/10 hover:bg-[#E7C477]/25 text-[#F2D58D] border border-[#E7C477]/30 hover:border-[#E7C477]/60'
                  }`}
                  title="Set this image as the persona's primary reference photo"
                >
                  <Sparkles size={10} className="text-[#E7C477]" />
                  <span>
                    {persona.referenceImage === msg.content || persona.avatar === msg.content ? '👑 Primary Lock' : 'Set as Primary'}
                  </span>
                </button>
              )}

              <button
                onClick={() => onImageClick?.(msg.content, msg.prompt)}
                className="flex items-center gap-1 text-[#F2D58D] hover:text-white bg-white/5 hover:bg-white/10 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border border-white/10"
                title="Open the full Media Studio"
              >
                <Maximize2 size={11} className="text-[#E7C477]" />
                <span>Fullscreen</span>
              </button>

              <button
                type="button"
                onClick={() => onImageClick?.(msg.content, msg.prompt, 'edit')}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 hover:border-amber-500/40 text-amber-200 text-xs font-semibold transition-all cursor-pointer active:scale-95"
                title="Modify this image in Media Studio"
              >
                <Wand2 size={10} />
                <span>Modify</span>
              </button>

              <button
                type="button"
                onClick={() => onImageClick?.(msg.content, msg.prompt, 'upscale')}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 hover:border-amber-500/40 text-amber-200 text-xs font-semibold transition-all cursor-pointer active:scale-95"
                title="Create a separate HD-upscaled version"
              >
                <ArrowUpCircle size={10} />
                <span>Upscale HD</span>
              </button>

              <button
                type="button"
                onClick={() => onImageClick?.(msg.content, msg.prompt, 'animate')}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 hover:border-amber-500/40 text-amber-200 text-xs font-semibold transition-all cursor-pointer active:scale-95"
                title="Animate this image with the selected video model"
              >
                <Film size={10} />
                <span>Animate</span>
              </button>

              <button
                type="button"
                onClick={() => onCopyImage?.(msg)}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 hover:border-amber-500/40 text-amber-200 text-xs font-semibold transition-all cursor-pointer active:scale-95"
                title="Copy this image, then paste it into the prompt to modify it"
                aria-label="Copy generated image"
              >
                <Copy size={10} />
                <span>Copy</span>
              </button>

              <button
                onClick={() => onGenerateTalkingVideo?.(msg)}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold transition-all cursor-pointer shadow-sm active:scale-95"
                title="Create a talking avatar using this photo and the persona's selected voice"
              >
                <Mic size={10} className="text-amber-400" />
                <span>Talking Avatar</span>
              </button>

              <button
                onClick={() => onSaveToVault(msg)}
                disabled={isSaving || isSaved}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  isSaved ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                  'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 border border-white/[0.08]'
                }`}
              >
                {isSaving ? <Loader2 size={10} className="animate-spin" /> : isSaved ? <Check size={10} /> : <Bookmark size={10} />}
                {isSaved ? 'Saved' : 'Save'}
              </button>

              <button
                type="button"
                onClick={() => onDeleteImage?.(msg)}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 hover:border-rose-500/40 text-rose-300 text-xs font-semibold transition-all cursor-pointer active:scale-95"
                title="Delete this image from the conversation"
                aria-label="Delete generated image"
              >
                <Trash2 size={10} />
                <span>Delete</span>
              </button>
            </div>
          </div>
        )}

        {msg.type === 'video' && (
          <div className="rounded-2xl rounded-tl-sm overflow-hidden border border-white/[0.08] max-w-sm bg-[#16171b] shadow-md">
            <video src={msg.content} controls autoPlay loop muted playsInline className="w-full max-h-[380px]" />
            <div className="bg-[#121316] px-3.5 py-2 flex items-center justify-between gap-2 border-t border-white/[0.06]">
              <div className="flex items-center gap-1.5">
                <Video size={12} className="text-zinc-400" />
                <span className="text-[11px] font-medium text-zinc-400">Generated Clip</span>
              </div>
              <button
                onClick={() => onSaveToVault(msg)}
                disabled={isSaving || isSaved}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                  isSaved ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                  'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 border border-white/[0.08]'
                }`}
              >
                {isSaving ? <Loader2 size={10} className="animate-spin" /> : isSaved ? <Check size={10} /> : <Bookmark size={10} />}
                {isSaved ? 'Saved' : 'Save to Vault'}
              </button>
            </div>
          </div>
        )}

        {msg.type === 'error' && (
          <div className="flex items-center gap-1.5 max-w-full">
            <div
              role="button"
              tabIndex={0}
              onClick={revealCopyAction}
              onKeyDown={handleMessageKeyDown}
              title="Click to show copy button"
              className="bg-rose-500/10 border border-rose-500/20 rounded-2xl rounded-tl-sm px-4 py-2.5 flex items-start gap-2 cursor-pointer select-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60"
            >
              <AlertCircle size={14} className="text-rose-400 mt-0.5 flex-shrink-0" />
              <span className="text-xs text-rose-300">{msg.content}</span>
            </div>
            {copyAction}
          </div>
        )}
      </div>
    </motion.div>
  );
}
