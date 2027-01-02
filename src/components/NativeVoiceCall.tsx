import { VideoCallPhoto } from './call-avatar/VideoCallPhoto';
import { useCallVideo } from './call-avatar/useCallVideo';
import { CallButtons } from './call-avatar/CallButtons';
import { CallAvatar } from './call-avatar/CallAvatar';
import { CallClonePanel, type AgentCallClone } from './AgentCallClone';
import { requestedCallClone } from '../utils/agentCallClone';
import { callPortrait } from '../../shared/callPortrait';
import { hostedImageNotice } from '../utils/spokenImageStatus';
import { HostedReplySelect } from './HostedReplySelect';
import { GrokListeningControls, LiveGrokSettings } from './LiveGrokSettings';
import { GrokDeliveryControls } from './GrokDeliveryControls';
import {ActiveCallButton, type ChatCall} from './ActiveCallButton';
import {CallSettingsTabs,CloneOptions,tabQuestion,type CallTab} from './CallSettingsTabs';
import {WalletCalls,CallPrice} from '../components/WalletCallContext';
import { CallCloneOptions } from './CallCloneOptions';
import { cloneOnlyKey, allowsCall } from '../utils/cloneOnly';
import { EXPRESSIONS } from '../../shared/voiceCallPreferences';
import { GrokNativeCall } from '../utils/grokNativeCall';
import { GrokVoiceSetup } from './GrokVoiceSetup';
import { grokVoiceId, grokVoiceStorageKey } from '../../shared/grokVoice';
import { QwenNativeCall } from '../utils/qwenNativeCall';
import { QwenVoiceSetup, readQwenVoice } from './QwenVoiceSetup';
import type { QwenVoiceBinding } from '../../shared/qwenVoice';
import { ELEVENLABS_CALL_MODELS, hostedElevenLabsModel, elevenLabsCallModel } from '../../shared/elevenLabsCallModels';
import { PronunciationSettings } from './PronunciationSettings';
import { useContext, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { X, ChevronDown, Phone, Mic, MicOff, PhoneOff, Volume2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { HumeNativeCall } from '../utils/humeNativeCall';
import { GeminiNativeCall } from '../utils/geminiNativeCall';
import { ElevenLabsCall } from '../utils/elevenLabsCall';
import { GEMINI_LIVE_NAME, GEMINI_LIVE_VOICES, OPENAI_NATIVE_MODELS, OPENAI_NATIVE_VOICES, NATIVE_SCENARIOS, type NativeMessage, type NativeProvider } from '../../shared/nativeVoice';
import { callLanguageCode, CALL_MODES, CALL_DIALECTS, normalizeCallPreferences, type CallPreferences } from '../../shared/voiceCallPreferences';
import { OpenAINativeCall, type NativeCallCallbacks, type VoiceMetric } from '../utils/nativeVoiceCall';
import { getAuthHeaders } from '../services/apiService';
import { accountLocalStorage } from '../utils/accountStorage';
import { summarizeVoiceMetrics } from '../utils/voiceCallMetrics';

type Props = { agentFace?: import('./call-avatar/portraits').CallFace; callClone?: AgentCallClone; onPortrait?:(turn:string, current:()=>boolean)=>void; onChatCall?:(call:ChatCall|null)=>void; voiceLibrary?:import("../types").Persona[]; voiceSource?:import("../types").Persona; personaName?:string; studioPending?:boolean; onStudioTurbo?:()=>void; studioSettings?:(tab:CallTab)=>React.ReactNode; onClone?:(id:string)=>void; onStudioCall?(video: boolean):void; superAgent?: boolean; showSpokenImageNotice?: boolean; openRequest?:number;hideTrigger?:boolean;initialPreferences?:CallPreferences;initialModel?:string;personaId?: string; history: { id?: string; role: string; content: string; timestamp?:Date|string|number }[]; memories?: string[]; disabled?: boolean; onMessage(message: NativeMessage, callId: string): void; onPlan?(plan: any): void };
type VoiceOptions = { verifiedClone?: boolean; voice: string; voiceName: string; voiceAccent?: string; personaName?: string; model?: string; eviVersion?: string };
export function NativeVoiceCall({ agentFace, callClone, onPortrait, onChatCall, voiceLibrary, voiceSource, personaName, studioPending, onStudioTurbo, studioSettings, onClone, onStudioCall, superAgent = false, showSpokenImageNotice, openRequest=0,hideTrigger=false,initialPreferences,initialModel,personaId, history, memories = [], disabled, onMessage, onPlan }: Props) {
  const [open, setOpen] = useState(false), [status, setStatus] = useState('idle'), [error, setError] = useState(''), [muted, setMuted] = useState(false);
  const [tab,setTab]=useState<CallTab>('replies');
  const [enrollQwen,setEnrollQwen]=useState(false);
  const tabbed=!!studioSettings && !!voiceSource;
  const errorPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error && status === 'idle' && open) errorPanel.current?.scrollIntoView({block:'nearest'});
  }, [error, status, open]);
  const panel=useRef<HTMLDivElement>(null);
  useEffect(()=>{ if(!open)setTab('replies'); else if(studioPending)setTab('voice'); },[open,studioPending]);
  useEffect(()=>{if(panel.current)panel.current.scrollTop=0;},[tab]);
  const [pushToTalk, setPushToTalk] = useState(false);
  const [speechModel,setSpeechModel]=useState('eleven_flash_v2_5');
  const [openaiModel, setOpenaiModel] = useState<string>(superAgent ? OPENAI_NATIVE_MODELS[0].id : '');
  const [geminiVoice, setGeminiVoice] = useState<string>(GEMINI_LIVE_VOICES[0]);
  const [grokVoice, setGrokVoice] = useState('');
  const personaGrokId = voiceSource?.voiceEngine === 'grok-tts' && voiceSource.id === personaId ? voiceSource.voiceId : '';
  useEffect(() => setGrokVoice(grokVoiceId(accountLocalStorage.getItem(grokVoiceStorageKey(personaId)) ?? personaGrokId)), [personaId, openRequest, personaGrokId]);
  const [qwenVoice, setQwenVoice] = useState<QwenVoiceBinding | null>(null);
  useEffect(() => setQwenVoice(readQwenVoice(personaId)), [personaId, openRequest]);
  const [provider, setProvider] = useState<NativeProvider>('elevenlabs');
  const replyKey='hosted-reply_'+(personaId || 'super-agent');
  const [replyModel,setReplyModel]=useState('gemini-3.8-flash');
  const cloneKey = 'call-eleven-clone_' + personaId;
  const [cloneId,setCloneId] = useState('');
  const lockKey = personaId && !superAgent ? cloneOnlyKey(personaId) : '';
  const [studioSelected,setStudioSelected] = useState(false);
  const routeKey = 'persona-call-route_' + personaId;
  const [locked, setLocked] = useState(false);
  useEffect(() => { setLocked(!!lockKey && accountLocalStorage.getItem(lockKey) === '1'); }, [lockKey, openRequest]);
  const walletCalls=useContext(WalletCalls);
  const studio = !!onStudioCall && (!!walletCalls||studioSelected) && !locked;
  const [catalog, setCatalog] = useState<readonly string[]>(GEMINI_LIVE_VOICES);
  const [catalogState, setCatalogState] = useState('loading');
  const [search, setSearch] = useState('');
  useEffect(() => {
    setSearch('');
    if (!open || studio || provider !== 'gemini' || locked) return;
    const controller = new AbortController();
    setCatalogState('loading');
    void (async () => {
      const response = await fetch('/api/native-voice/gemini/voices', { headers: await getAuthHeaders(), signal: controller.signal });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!Array.isArray(data.voices) || !data.voices.length) throw Error();
      if (!controller.signal.aborted) { setCatalog(data.voices); setCatalogState('ready'); }
    })().catch(() => {
      if (!controller.signal.aborted) { setCatalog(GEMINI_LIVE_VOICES); setCatalogState('limited'); }
    });
    return () => controller.abort();
  }, [open, provider, locked, studio]);
  const visibleVoices = catalog.filter(name => name.toLowerCase().includes(search.trim().toLowerCase()));
  const [options, setOptions] = useState<VoiceOptions | null>(null), [loading, setLoading] = useState(false);
  const [voice, setVoice] = useState('marin'), [label, setLabel] = useState(''), [liveText, setLiveText] = useState('');
  const [preferences, setPreferences] = useState<CallPreferences>(() => normalizeCallPreferences());
  const [draft, setDraft] = useState(''), [attempted, setAttempted] = useState(false);
  const [optionsRevision, setOptionsRevision] = useState(0);
  const [settingsMessage, setSettingsMessage] = useState('');
  const setupTouched = useRef(false);
  const providerStorageKey = superAgent ? 'native-call-provider_super-agent-direct' : `native-call-provider_${personaId || 'super-agent'}`;
  const modelStorageKey = superAgent ? 'super-agent-openai-realtime-model' : `native-openai-realtime-model_${personaId || 'persona-chat'}`;
  const openaiVoiceKey = superAgent ? 'super-agent-openai-voice' : `native-voice:openai:${personaId || 'super-agent'}`;
  const geminiVoiceStorageKey = superAgent ? 'super-agent-gemini-voice' : `native-gemini-voice_${personaId || 'persona-chat'}`;
  const [metrics, setMetrics] = useState<VoiceMetric[]>([]);
  const dialog = useRef<HTMLDivElement | null>(null), endButton = useRef<HTMLButtonElement | null>(null);
  const call = useRef<OpenAINativeCall | HumeNativeCall | ElevenLabsCall | GeminiNativeCall | QwenNativeCall | GrokNativeCall | null>(null);
  const directClone = superAgent ? callClone : undefined;
  const callVideo = useCallVideo(superAgent ? agentFace : voiceSource, superAgent);
  const cloning = directClone?.activeCall === 'native';
  useEffect(() => {
    if (cloning || status === 'idle' && !open) callVideo.select(false);
  }, [cloning, status, open, callVideo.select]);
  const [videoAuthorized, setVideoAuthorized] = useState(false);
  const typedTurn = useRef(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const props = useRef({ personaId, history, memories, onMessage, onPlan });
  props.current = { personaId, history, memories, onMessage, onPlan };
  const [checking, setChecking] = useState<string | null>(null);
  const stop = useCallback((preserveTranscript = true) => {
    directClone?.end('native');
    setChecking(null);
    setVideoAuthorized(false);
    const previous = call.current;
    if (!preserveTranscript) call.current = null;
    previous?.end(); call.current = null;
    setStatus('idle'); setMuted(false);
  }, []);
  const setTalkHeld = useCallback((held: boolean) => {
    const session = call.current;
    if (held && (session instanceof GrokNativeCall || session instanceof QwenNativeCall)) {
      session.takeTurn();
    } else {
      session?.mute(!held);
    }
    setMuted(!held);
  }, []);
  const pushToTalkAvailable = !superAgent && (provider === 'qwen' || provider === 'grok');
  const holdToSpeak = pushToTalkAvailable && pushToTalk;
  useEffect(() => {
    if (!holdToSpeak || status === 'idle') return;
    const release = () => setTalkHeld(false);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
    return () => {
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', release);
    };
  }, [holdToSpeak, status, setTalkHeld]);
  useEffect(()=>{
    if(!openRequest)return;
    setStudioSelected(!!onStudioCall && accountLocalStorage.getItem(routeKey) !== 'direct' && accountLocalStorage.getItem(lockKey) !== '1');
    setError(''); setLabel(''); setLiveText(''); setSettingsMessage(''); setAttempted(false);
    if(!setupTouched.current){
      if(initialPreferences)setPreferences(previous => ({ ...initialPreferences, expression: previous.expression, nearMic: previous.nearMic, grokMicSensitivity: previous.grokMicSensitivity, grokPauseMs: previous.grokPauseMs, grokDelivery: previous.grokDelivery, quickQwen: previous.quickQwen, quickOpenAI:previous.quickOpenAI, earlyVideoReply:previous.earlyVideoReply, callSpeed: previous.callSpeed }));
      let saved=accountLocalStorage.getItem(`native-speech-model_${personaId||'super-agent'}`);
      try{setSpeechModel(elevenLabsCallModel(saved||initialModel));}catch{setSpeechModel('eleven_flash_v2_5');}
    }
    setOpen(true);
  },[openRequest]);
  useEffect(() => {
    stop(false); setOpen(false); setError(''); setLabel(''); setLiveText(''); setOptions(null); setDraft(''); setAttempted(false);
    setupTouched.current = false; setSettingsMessage('');
    const savedProvider = accountLocalStorage.getItem(providerStorageKey) ||
      accountLocalStorage.getItem(`native-call-provider_${personaId || 'super-agent'}`);
    const requireClone = personaId && !superAgent && accountLocalStorage.getItem(cloneOnlyKey(personaId)) === '1';
    setReplyModel(accountLocalStorage.getItem(replyKey) || 'gemini-3.8-flash');
    setCloneId(!superAgent && personaId ? accountLocalStorage.getItem(cloneKey) || '' : '');
    setProvider(requireClone && savedProvider !== 'grok' && savedProvider !== 'elevenlabs' ? 'qwen' : savedProvider === 'hume' || savedProvider === 'openai' || savedProvider === 'gemini' || savedProvider === 'grok' || (savedProvider === 'qwen' && personaId && !superAgent) ? savedProvider : 'elevenlabs');
    setStudioSelected(!superAgent && !requireClone && accountLocalStorage.getItem(routeKey) !== 'direct');
    const storedModel = accountLocalStorage.getItem(modelStorageKey);
    setOpenaiModel(OPENAI_NATIVE_MODELS.find(model => model.id === storedModel)?.id || (superAgent ? OPENAI_NATIVE_MODELS[0].id : ''));
    const storedVoice = accountLocalStorage.getItem(geminiVoiceStorageKey);
    setGeminiVoice(storedVoice || GEMINI_LIVE_VOICES[0]);
    try { setSpeechModel(elevenLabsCallModel(accountLocalStorage.getItem(`native-speech-model_${personaId || 'super-agent'}`) || initialModel)); }
    catch { setSpeechModel('eleven_flash_v2_5'); }
    const saved = accountLocalStorage.getItem(openaiVoiceKey) || accountLocalStorage.getItem(`native-voice:openai:${personaId || 'super-agent'}`);
    setVoice((OPENAI_NATIVE_VOICES as readonly string[]).includes(saved || '') ? saved! : 'marin');
    try { setPreferences(normalizeCallPreferences(JSON.parse(accountLocalStorage.getItem(`voice-call-preferences_${personaId || 'super-agent'}`) || 'null'))); }
    catch { setPreferences(normalizeCallPreferences()); }
    return () => { directClone?.end('native'); const previous = call.current; call.current = null; previous?.end(); };
  }, [personaId, providerStorageKey, modelStorageKey, openaiVoiceKey, geminiVoiceStorageKey, stop, superAgent]);
  useEffect(() => { if (disabled) stop(); }, [disabled, stop]);
  useEffect(() => {
    let owner: string | undefined;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const next = session?.user.id;
      if (event === 'SIGNED_OUT' || (owner && owner !== next)) { stop(false); setOpen(false); setDraft(''); setPreferences(normalizeCallPreferences()); setOptions(null); }
      owner = next;
    });
    return () => subscription.unsubscribe();
  }, [stop]);
  useEffect(() => {
    if (!open) return;
    if (onChatCall && (checking || status !== 'idle')) return;
    const before = document.activeElement as HTMLElement;
    endButton.current?.focus({preventScroll:true});
    const key = (event: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (event.key === 'Escape') { event.preventDefault(); stop(); setOpen(false); }
      if (event.key === 'Tab') {
        const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),select:not(:disabled),input:not(:disabled),summary') || []).filter(item => item.getClientRects().length > 0);
        const first = items[0], last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); if (before?.isConnected) before.focus(); };
  }, [open, stop, onChatCall, checking, status !== 'idle']);
  useEffect(() => {
    if (!open || studio || provider === 'openai' || provider === 'gemini' || provider === 'qwen' || provider === 'grok') { setLoading(false); return; }
    // The direct video session verifies the very same voice and returns its
    // metadata. Settings and retries still need the standalone options check.
    if (provider === 'elevenlabs' && status !== 'idle' && callVideo.reactions.active()) return;
    const controller = new AbortController(); setError(''); setLoading(true); setOptions(null);
    const timeout = window.setTimeout(() => {
      controller.abort(); setLoading(false); setError('The provider voice check timed out. Retry the check when your connection is ready.');
    }, 20_000);
    void (async () => {
      const query = new URLSearchParams({ personaId: personaId || '' });
      if (provider === 'elevenlabs' && cloneId) query.set('cloneId',cloneId);
      const response = await fetch(`/api/native-voice/${provider}/options${provider === 'elevenlabs' ? `?${query}` : ''}`, { headers: await getAuthHeaders(), signal: controller.signal });
      const data = await response.json();
      if (!response.ok) {
        const failure = new Error(data.error || 'Voice setup is unavailable.') as Error & { status?: number };
        failure.status = response.status;
        throw failure;
      }
      if (!controller.signal.aborted) setOptions(data);
    })().catch(error => {
      if (controller.signal.aborted) return;
      setError(error.message || 'The provider voice could not be checked.');
    })
      .finally(() => { window.clearTimeout(timeout); if (!controller.signal.aborted) setLoading(false); });
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [open, provider, personaId, optionsRevision, studio, cloneId]);
  function rememberSetting(key: string, value: string) {
    setupTouched.current = true;
    try {
      accountLocalStorage.setItem(key, value);
      if (accountLocalStorage.getItem(key) !== value) throw new Error('Local storage unavailable');
      setSettingsMessage('Saved on this device. Applies when you start the next call.');
      return true;
    } catch { setSettingsMessage('Could not save on this device. Your choices remain here; retry Save settings.'); return false; }
  }
  function updatePreferences(next: CallPreferences) {
    setPreferences(next);
    return rememberSetting(`voice-call-preferences_${personaId || 'super-agent'}`, JSON.stringify(next));
  }
  function saveSettings() {
    const suffix = personaId || 'super-agent';
    // This action never starts or reconnects a provider session.
    const settings = [[providerStorageKey, provider], [`native-speech-model_${suffix}`, speechModel], [openaiVoiceKey, voice], [`voice-call-preferences_${suffix}`, JSON.stringify(preferences)]];
    settings.push([modelStorageKey, openaiModel], [geminiVoiceStorageKey, geminiVoice]);
    const saved = settings.map(([key, value]) => rememberSetting(key, value)).every(Boolean);
    if (!saved) setSettingsMessage('Could not save all settings on this device. Your choices remain here; retry Save settings.');
  }
  async function start(directVideo = false) {
    const verifyInSession = directVideo && provider === 'elevenlabs' && callVideo.reactions.active() && !studio && !walletCalls;
    if (status !== 'idle' || disabled || (!verifyInSession && !ready)) return;
    const requireClone = locked || Boolean(lockKey && accountLocalStorage.getItem(lockKey) === '1');
    if (!verifyInSession && requireClone && !allowsCall(true, provider, options?.verifiedClone)) {
      setLocked(true);
      return;
    }
    stop(); setError(''); setLiveText(''); setMetrics([]); setStatus('connecting'); setLabel(''); setAttempted(true);
    const context = { ...props.current };
    const callId = crypto.randomUUID();
    if (superAgent && !context.memories.length && context.personaId) {
      try {
        const notes = JSON.parse(accountLocalStorage.getItem(`persona_memories_${context.personaId}`) || '[]');
        if (Array.isArray(notes)) context.memories = notes.map(note => typeof note === 'string' ? note : note?.text).filter((text): text is string => typeof text === 'string').slice(0, 30);
      } catch {}
    }
    const selectedVoice = provider === 'openai' ? voice : provider === 'gemini' ? geminiVoice : provider === 'qwen' ? qwenVoice : provider === 'grok' ? grokVoice : options?.voice;
    let session: OpenAINativeCall | HumeNativeCall | ElevenLabsCall | GeminiNativeCall | QwenNativeCall | GrokNativeCall;
    const portraitTurns = new Set<string>();
    let recordingClone = false;
    const callbacks: NativeCallCallbacks = {
      grokDelivery: preferences.grokDelivery,
      grokInput: { grokMicSensitivity: preferences.grokMicSensitivity, grokPauseMs: preferences.grokPauseMs },
      nearMic: preferences.nearMic && !holdToSpeak,
      state: value => {
        if (call.current !== session) return;
        if (value === 'idle') { directClone?.end('native'); setMuted(false); setVideoAuthorized(false); }
        if (recordingClone && value === 'speaking') { session.interrupt(); return; }
        setStatus(value);
      },
      error: value => { if (call.current === session) setError(value); },
      attend: () => {
        if (call.current === session && !recordingClone && !mutedRef.current) callVideo.reactions.attend();
      },
      reaction: cue => {
        if (call.current === session && !recordingClone) callVideo.reactions.interpret(cue);
      },
      previewReaction: (text, caller) => {
        if (call.current === session && !recordingClone && !(caller && mutedRef.current)) {
          callVideo.reactions.preview(text, caller);
        }
      },
      preview: message => {
        if (call.current !== session || recordingClone) return;
        callVideo.reactions.preview(message.content, message.role === 'user');
        setLiveText(message.content);
      },
      message: message => { if (call.current === session) {
        if (recordingClone) return;
        const seen = context.history.some(item => item.id === message.id);
        if (directClone && !seen && message.role === 'user' && !typedTurn.current && !mutedRef.current) {
          directClone.start(message.content, 'native', () => {
            recordingClone = true;
            session.mute(true);
            session.interrupt();
            setLiveText('');
            return () => {
              recordingClone = false;
              if (call.current === session) session.mute(mutedRef.current);
            };
          });
        }
        if (!recordingClone) {
          if (!seen) {
            if (message.role === 'user') callVideo.reactions.listen(message.content, typedTurn.current);
            else if (!message.content.includes('\n[Voice reply interrupted')) callVideo.reactions.reply(message.content);
          }
          setLiveText(message.content);
        }
        context.history = seen
          ? context.history.map(item => item.id === message.id ? message : item)
          : [...context.history, message];
        if (session instanceof ElevenLabsCall && showSpokenImageNotice) {
          if (message.role === 'user' && onPortrait && callPortrait(message.content)) {
            if (!portraitTurns.has(message.id)) {
              portraitTurns.add(message.id);
              onPortrait(message.content, () => call.current === session && props.current.personaId === context.personaId);
            }
          } else {
            const notice = hostedImageNotice(message.role, message.content, replyModel);
            if (notice) toast(notice, {id: 'hosted-image-notice', duration: 8500});
          }
        }
        context.onMessage(message,callId);
      } },
      metric: metric => { if (call.current === session) setMetrics(previous => [...previous.slice(-199), metric]); },
      tool: async (name, args, signal) => {
        const parsed = JSON.parse(args);
        if (directClone && (recordingClone || requestedCallClone(String(parsed.request)))) {
          return {text:'The caller controls voice enrollment locally. Do not submit a second request.'};
        }
        const response = await fetch('/api/native-voice/agent', { method: 'POST', headers: { 'Content-Type': 'application/json', ...await getAuthHeaders() },
          body: JSON.stringify({ name, request: parsed.request, personaId: context.personaId, history: context.history }), signal });
        const data = await response.json(); if (!response.ok) throw new Error(data.error);
        if (signal.aborted || call.current !== session) return { error: 'Call ended' };
        context.onPlan?.(data);
        return { text: data.text, proposedSteps: data.suggestedSteps, execution: 'Not executed. Review proposed actions in the studio.' };
      },
    };
    session = provider === 'elevenlabs' ? new ElevenLabsCall(callbacks) : provider === 'openai' ? new OpenAINativeCall(callbacks) : provider === 'gemini' ? new GeminiNativeCall(callbacks) : provider === 'qwen' ? new QwenNativeCall(callbacks) : provider === 'grok' ? new GrokNativeCall(callbacks) : new HumeNativeCall(callbacks);
    call.current = session;
    if (holdToSpeak) setTalkHeld(false);
    try { await session.start(async (signal, sdp?: string) => {
      const setupAt = performance.now();
      const response = await fetch(`/api/native-voice/${provider}/session`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...await getAuthHeaders() },
        body: JSON.stringify({ personaId: context.personaId, history: context.history.map(({id, role, content, timestamp}) => ({id, role, content, timestamp})), memories: context.memories, voice: verifyInSession ? undefined : selectedVoice, ...(provider === 'elevenlabs' ? {replyModel, cloneOnly: requireClone, cloneId: cloneId || undefined} : {}), preferences: {
          ...preferences,
          videoCall: callVideo.reactions.active(),
          ...(provider === 'openai' ? {quickOpenAI:!holdToSpeak && preferences.quickOpenAI!==false} : {}),
        }, speechModel, ...(sdp ? { sdp } : {}), ...(provider === 'openai' && openaiModel ? { realtimeModel: openaiModel } : {}) }), signal });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Call setup failed.');
      if (!signal.aborted && call.current === session) {
        if (verifyInSession) {
          const { voice, voiceName, voiceAccent, personaName, verifiedClone } = data;
          setOptions({ voice, voiceName, voiceAccent, personaName, verifiedClone });
        }
        // Voice authorization and local mic permission have both succeeded.
        // Start LiveKit alongside the hosted connection, with input held
        // until the renderer has presented frames and attached reply audio.
        const waiting = callVideo.waiting();
        if (session instanceof ElevenLabsCall && waiting) {
          session.prepareVideo(waiting);
          setVideoAuthorized(true);
        }
        setLabel(`${data.personaName} · ${data.voiceName || data.voice}${data.modelName?' · '+data.modelName:''}`);
        setMetrics(previous => [...previous, { event: 'session_preparation', source: 'client-control', at: performance.now(), ms: performance.now() - setupAt }]);
      }
      return data;
    }); } catch (failure) {
      if (call.current === session) { stop(); setError(failure instanceof Error ? failure.message : 'Could not connect. Retry with your current settings.'); }
    }
  }
  const active = status !== 'idle';
  const inline = Boolean(onChatCall && active);
  const [voiceSignal, setVoiceSignal] = useState(false);
  useEffect(() => {
    const session = call.current;
    if (!inline || !(session instanceof ElevenLabsCall)) return;
    const timer = window.setInterval(() => setVoiceSignal(session.hasVoiceSignal()), 150);
    return () => { clearInterval(timer); setVoiceSignal(false); };
  }, [inline, provider]);
  async function restoreCallAudio() {
    const session = call.current;
    if (!(session instanceof ElevenLabsCall)) return;
    const result = await session.restoreAudio().catch(() => 'failed' as const);
    if (session !== call.current || result === 'ended' || result === 'busy') return;
    const notices = {
      alternate: 'Switched to Web Audio. Green means a voice signal is arriving. Tap again for standard playback.',
      playing: 'Standard playback restored. Green means a voice signal is arriving.',
      blocked: 'The browser blocked audio. Allow sound for this site and retry.',
      missing: 'Could not identify a live call audio stream. Reconnect the call.',
      failed: 'Could not restart playback. Check the output device and reconnect.',
    };
    toast(notices[result], {id: 'hosted-call-output'});
  }
  // A second local player would bypass the avatar's synchronized audio.
  const audioButton = status !== 'connecting' && !callVideo.enabled && call.current instanceof ElevenLabsCall &&
    <button type="button" title={voiceSignal ? 'Voice signal detected · Switch audio playback' : 'No sound? Switch audio playback'} aria-label="Switch audio playback" onClick={restoreCallAudio}
      className="inline-flex size-11 items-center justify-center rounded-xl hover:bg-white/10"><Volume2 size={17} className={voiceSignal ? 'text-emerald-400' : undefined}/></button>;
  const acceptsText = status === 'listening' || (provider === 'elevenlabs' && status === 'speaking');
  const avatar = active && (status !== 'connecting' || videoAuthorized) && !cloning && <CallAvatar callVideo={callVideo} speaking={status==='speaking'} agent={superAgent} persona={superAgent ? agentFace : voiceSource}
    callStatus={videoAuthorized && status === 'listening' && !liveText
      ? (muted ? 'Mic off · Type to start' : 'Ready · Say hello') : undefined}
    output={() => call.current?.avatarOutput()} muted={muted}
    onMute={holdToSpeak ? undefined : () => {call.current?.mute(!muted);setMuted(!muted);}}
    onInterrupt={() => call.current?.interrupt()} onEnd={() => {stop();setOpen(false);}}/>;
  useEffect(()=>{
    if (!inline || !onChatCall) return;
    const session=call.current;
    onChatCall({
      avatar, muted, remoteAudio:session instanceof ElevenLabsCall ? ()=>session.remoteAudio() : undefined,
      canType:provider!=='qwen', ready:acceptsText,
      send(text) {
        typedTurn.current = true;
        try { return Boolean(call.current?.sendText(text)); }
        catch { return false; }
        finally { typedTurn.current = false; }
      },
    });
    return ()=>onChatCall(null);
  },[inline,provider,status,onChatCall,muted,voiceSource,holdToSpeak,callVideo,videoAuthorized,Boolean(liveText)]);
  const humeArabicUnavailable = provider === 'hume' && !!options && options.eviVersion !== '4-mini' && (preferences.mode !== 'english' || preferences.allowLanguageSwitching);
  const providerName = { elevenlabs: 'ElevenLabs', openai: 'OpenAI', gemini: 'Gemini', hume: 'Hume', qwen: 'Qwen Omni', grok: 'Grok' }[provider];
  const ready = allowsCall(locked, provider, options?.verifiedClone) && !(provider === 'elevenlabs' && cloneId && (!options?.verifiedClone || options.voice !== cloneId)) && (provider !== 'gemini' || catalog.includes(geminiVoice)) && !loading && !humeArabicUnavailable && (provider === 'openai' || provider === 'gemini' || (provider === 'qwen' ? !!qwenVoice : provider === 'grok' ? !!grokVoice : !!options));
  const displayName = studio ? 'Studio' : providerName;
  const badge = studio ? 'S' : {openai:'AI', gemini:'✦', qwen:'Q', grok:'xAI', elevenlabs:'Ⅱ', hume:'H'}[provider];

  function chooseProvider(selected:string) {
    const value=(selected==='saved-elevenlabs'||selected.startsWith('clone:'))?'elevenlabs':selected.startsWith('grok:')?'grok':selected;
    if(selected.startsWith('grok:')){
      const id=grokVoiceId(selected.slice(5));
      if(!id || !rememberSetting(grokVoiceStorageKey(personaId),id))return;
      setGrokVoice(id);
    }
    if(value==='elevenlabs' && voiceSource && selected!=='saved-elevenlabs'){
      const id=selected.startsWith('clone:')?selected.slice(6):'';
      setCloneId(id);
      rememberSetting(cloneKey,id);
    }
    setStudioSelected(value==='studio');
    if(onStudioCall) rememberSetting(routeKey,value==='studio'?'studio':'direct');
    setEnrollQwen(false);
    if(value!=='studio'){
      setProvider(value as NativeProvider);
      rememberSetting(providerStorageKey,value);
    }
    // Reselecting a clone can leave the provider and clone ID unchanged.
    // Always renew the check when clearing the verified options.
    if (value === 'elevenlabs' || value === 'hume') setOptionsRevision(n=>n+1);
    setOptions(null); setError(''); setLabel(''); setAttempted(false); setLiveText('');
  }

  function dial(video: boolean) {
    if (disabled || active || open) return;
    if(walletCalls&&(!walletCalls.replyCredits||locked)){setOpen(true);return;}
    if (studio) return onStudioCall?.(video);
    callVideo.select(video);
    setError(''); setLabel(''); setLiveText(''); setSettingsMessage(''); setAttempted(false);
    setOpen(true);
    if (video && provider === 'elevenlabs' && !walletCalls) {
      setOptions(null);
      setLoading(false);
      void start(true);
    } else if (provider === 'elevenlabs' || provider === 'hume') {
      setOptions(null);
      setLoading(true);
      setChecking(providerStorageKey);
    } else if (provider === 'gemini' && !GEMINI_LIVE_VOICES.some(name => name === geminiVoice)) {
      setCatalogState('loading');
      setChecking(providerStorageKey);
    } else if (ready) {
      void start();
    } else {
      setError('Choose a voice to start your call.');
    }
  }

  useEffect(() => {
    if (!checking || checking !== providerStorageKey || !open || disabled || active || studio) return;
    if (loading || (provider === 'gemini' && catalogState === 'loading')) return;
    setChecking(null);
    if (ready && !error && !call.current) void start();
  }, [checking, providerStorageKey, open, disabled, active, studio, loading, provider, catalogState, ready, error]);

  const holdButton = <button
              type="button"
              disabled={status === 'connecting'}
              aria-pressed={!muted}
              onPointerDown={event => {
                if (event.button !== 0) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                setTalkHeld(true);
              }}
              onPointerUp={() => setTalkHeld(false)}
              onPointerCancel={() => setTalkHeld(false)}
              onLostPointerCapture={() => setTalkHeld(false)}
              onBlur={() => setTalkHeld(false)}
              onKeyDown={event => {
                if (event.key !== ' ' && event.key !== 'Enter') return;
                event.preventDefault();
                if (!event.repeat) setTalkHeld(true);
              }}
              onKeyUp={event => {
                if (event.key !== ' ' && event.key !== 'Enter') return;
                event.preventDefault();
                setTalkHeld(false);
              }}
              className="min-h-11 shrink-0 touch-none select-none rounded-xl bg-zinc-800 px-2 py-2 text-xs disabled:opacity-40"
            >{muted ? 'Hold to talk' : 'Release to mute'}</button>;
  if (inline || (onChatCall && checking)) return <ActiveCallButton allowMuteWhileConnecting={!checking && provider === 'elevenlabs' && callVideo.enabled} route={providerName} status={checking ? 'connecting' : status} muted={muted}
    settings={audioButton || (status !== 'connecting' && call.current instanceof GrokNativeCall &&
      <LiveGrokSettings session={call.current} preferences={preferences} holdToSpeak={holdToSpeak} save={updatePreferences}/>)}
    onMute={()=>{call.current?.mute(!muted);setMuted(!muted);}}
    onInterrupt={()=>call.current?.interrupt()} holdButton={holdToSpeak ? holdButton : null}
    onEnd={()=>{stop();setOpen(false);}}/>;
  const timingSummary = summarizeVoiceMetrics(metrics);
  const fieldClass = 'mt-2 w-full rounded-xl border border-white/15 bg-zinc-800 px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#E7C477] disabled:opacity-50';
  return <>
    {onStudioCall && <div className="flex items-stretch gap-1">
      <button type="button" disabled={disabled || open} aria-label={displayName + ' · Call settings'} title={displayName + ' · Change provider or voice'}
        onClick={()=>{setError('');setLabel('');setLiveText('');setAttempted(false);setSettingsMessage('');setOpen(true);}}
        className="flex min-h-11 items-center gap-1 rounded-xl border border-[#E7C477]/30 px-2 text-[#E7C477] hover:bg-white/10">
        <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-[#E7C477]/15 text-xs font-bold">{badge}</span>
        <span className="hidden text-xs font-medium xl:inline">{displayName}</span><ChevronDown size={13}/>
      </button>
      <CallButtons disabled={disabled || open} dial={dial} />
    </div>}
    {!hideTrigger&&<button type="button" disabled={disabled} onClick={() => setOpen(true)} className="flex min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E7C477]/30 text-[#E7C477] text-xs disabled:opacity-40"><Phone size={13} />Direct provider call</button>}
    {open && createPortal(<div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="voice-call-title" className="fixed inset-0 z-[10020] flex items-center justify-center bg-black/85 p-3 sm:p-6 text-white">
      <section className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col gap-3 overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 p-4 shadow-2xl sm:max-h-[calc(100dvh-3rem)] sm:p-5">
        <div className="flex shrink-0 items-center justify-between gap-2">
          <h2 id="voice-call-title" className="truncate text-xl font-semibold">{onStudioCall && !active && !checking ? 'Call settings' : personaName ? 'Call ' + personaName : 'Voice call'}</h2>
          {avatar}
          {!active && <button ref={endButton} type="button" aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full text-zinc-400 hover:bg-white/10" onClick={()=>{stop();setOpen(false);}}><X size={19}/></button>}
        </div>
        {tabbed && !active && !checking && <CallSettingsTabs value={tab} select={setTab}/>}
        <div ref={panel} role={tabbed&&!active&&!checking?'tabpanel':undefined} id="call-settings-panel" aria-labelledby={tabbed&&!active&&!checking?'call-tab-'+tab:undefined} className="min-h-0 overflow-y-auto overscroll-contain space-y-3 pr-1">
        {checking && <p role="status" className="text-sm text-zinc-300">Connecting to {providerName}…</p>}
        {!active && !checking && <>
        {tabbed && <h3 className="font-semibold">{tabQuestion(tab)}</h3>}
        {tabbed && !superAgent && !walletCalls && voiceSource && tab==='replies' && <VideoCallPhoto face={voiceSource}/>}
        {tabbed && tab==='replies' && !walletCalls && <label className="block text-sm text-zinc-300">Conversation type
          <select className={fieldClass} value={studio?'studio':provider==='elevenlabs'?'saved-elevenlabs':provider}
            onChange={e=>chooseProvider(e.target.value)}>
            <optgroup label="Speech → text → spoken reply">
              {!locked && <option value="studio">Studio · clones or presets</option>}
              <option value="saved-elevenlabs">ElevenLabs hosted call</option>
            </optgroup>
            <optgroup label="Speech to speech">
              <option value="qwen">Qwen Omni · clone a voice</option>
              <option value="grok">Grok · custom voice</option>
              {!locked && <option value="openai">OpenAI Realtime · presets only</option>}
              {!locked && <option value="gemini">Gemini Live · presets only</option>}
            </optgroup>
            {!locked && <optgroup label="Voice with a supporting language model">
              <option value="hume">Hume EVI · no cloning</option>
            </optgroup>}
          </select>
        </label>}
        {tabbed && <p className="text-xs leading-5 text-[#E7C477]">{studio?'Studio · Speech → text → spoken reply · Clones or presets':
          provider==='elevenlabs'?'ElevenLabs hosted call':
          provider==='hume'?'Hume EVI · Configured voice · No cloning here':
          providerName+' · Speech to speech · '+(provider==='qwen'?'Clone a voice':provider==='grok'?'Grok custom voice':'Presets only')}</p>}
        {tabbed && tab==='voice' && onClone && <CloneOptions direct={!studio} allowQwen={!walletCalls} choose={id=>{
          if(id==='qwen'){chooseProvider('qwen');setEnrollQwen(true);return;}
          setOpen(false);onClone(id);
        }}/>}
        {tabbed && voiceSource && tab==='voice' && !studio && !walletCalls && (provider==='elevenlabs'||provider==='grok') && <CallCloneOptions key={personaId+':'+provider} source={voiceSource} personas={voiceLibrary}
          language={callLanguageCode(preferences)}
          model={provider==='grok'?'grok-tts':hostedElevenLabsModel(speechModel,callLanguageCode(preferences)).id}
          voiceError={error} grok={grokVoice} selected={cloneId} provider={provider}
          value={provider==='grok' && grokVoice ? 'grok:'+grokVoice : provider==='elevenlabs' && cloneId ? 'clone:'+cloneId : provider}
          onSelect={chooseProvider}/>}
        {walletCalls ? <div><CallPrice/>{locked&&<p>Direct clones are unavailable on credit plans. Turn off the direct call filter to use Studio.</p>}</div> : tabbed ? null :
          <label className="block text-sm text-zinc-300">Call with
            <select value={provider} className={fieldClass} onChange={event=>chooseProvider(event.target.value)}>
              {personaId && !superAgent && <option value="qwen">Qwen Omni</option>}
              <option value="grok">Grok</option>
              {!locked && <>
                <option value="openai">OpenAI Realtime</option>
                <option value="gemini">Gemini Live</option>
                <option value="elevenlabs">ElevenLabs · persona voice</option>
                <option value="hume">Hume EVI</option>
              </>}
            </select>
          </label>}
        {lockKey && (!tabbed||tab==='replies') && (!walletCalls||locked) && <label className="block text-sm">
          <input type="checkbox" className="mr-2 accent-[#E7C477]" checked={locked} onChange={event => {
            const next = event.target.checked;
            if (rememberSetting(lockKey, next ? '1' : '0')) {
              setLocked(next);
              if(next){setStudioSelected(false);rememberSetting(routeKey,'direct');}
              if (provider !== 'elevenlabs' && !allowsCall(next, provider)) {
                setProvider('qwen');
                rememberSetting(providerStorageKey, 'qwen');
                setError(''); setLabel(''); setOptions(null);
              }
            }
          }} />Direct calls with clones only
          <span className="mt-1 block text-xs leading-5 text-zinc-400">{locked ? 'Turn this off to use Studio, including its saved clones.' : 'Limit calls to Qwen, Grok and ElevenLabs.'}</span>
        </label>}
        {studio ? studioSettings?.(tab) : walletCalls ? null : <>
        {(!tabbed||tab==='replies') && <>
        {provider==='elevenlabs' && <HostedReplySelect className={fieldClass} value={replyModel} onChange={id=>{
          setReplyModel(id); rememberSetting(replyKey,id);
        }}/>}
        <p className="text-sm leading-5 text-zinc-300">
          {provider === 'elevenlabs' ? 'Scribe transcribes your speech. Your selected reply model writes the response. ElevenLabs reads it in the selected voice.' + (onPortrait ? ' Say “Send me a selfie” to review a portrait in chat.' : '')
            : provider === 'hume' ? 'Hume EVI processes your voice with ' + (options?.model || 'its supporting language model') + '.'
            : 'Speech to speech · ' + providerName + ' listens and answers directly. A transcript can still appear.'}
        </p>
        {provider === 'openai' && <label className="block text-sm text-zinc-300">OpenAI Realtime model
          <select aria-label="OpenAI Realtime model" value={openaiModel} className={fieldClass} onChange={event => {
            setOpenaiModel(event.target.value); rememberSetting(modelStorageKey, event.target.value);
          }}>{!superAgent && <option value="">OpenAI server default</option>}{OPENAI_NATIVE_MODELS.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}</select>
        </label>}
        {tabbed && !ready && !loading && <button type="button" onClick={()=>setTab('voice')} className="min-h-11 text-sm text-[#E7C477]">Set up a voice →</button>}
        </>}
        <div hidden={tabbed && tab!=='voice'} className="space-y-3">
        {provider === 'grok' ? (!active && <GrokVoiceSetup manualOnly={Boolean(tabbed && voiceSource && !studio && !walletCalls)} key={grokVoice} personaId={personaId} onSave={setGrokVoice} />) : provider === 'qwen' ? (!active && personaId && <QwenVoiceSetup key={personaId} personaId={personaId} expanded={enrollQwen} onSave={v=>{setQwenVoice(v);setEnrollQwen(false);}} />) : provider === 'elevenlabs' ? <>
          {(locked || cloneId) && options && !options.verifiedClone && <p role="alert">Choose a verified ElevenLabs clone.</p>}

          <div className="rounded-xl border border-white/10 px-4 py-3 text-sm"><span className="text-zinc-400">Saved voice</span><p className="mt-1 font-medium">{loading ? 'Checking voice…' : options?.voiceName || 'Select an ElevenLabs voice in your persona’s Voice tab'}</p>{options?.voiceAccent && <p className="mt-1 text-xs text-zinc-400">{options.voiceAccent}</p>}</div>
        </> : provider === 'openai' ? <label className="block text-sm text-zinc-300">OpenAI voice · {OPENAI_NATIVE_VOICES.length} presets<select aria-label="OpenAI voice" disabled={active} value={voice} onChange={event => { setVoice(event.target.value); rememberSetting(openaiVoiceKey, event.target.value); }} className={fieldClass}>{OPENAI_NATIVE_VOICES.map(value => <option key={value}>{value}</option>)}</select></label>
          : provider === 'gemini' ? <div className="text-sm text-zinc-300">{GEMINI_LIVE_NAME} voice
            <input type="search" placeholder="Search Gemini voices" aria-label="Search Gemini voices" className={fieldClass} value={search} onChange={e => setSearch(e.target.value)} />
            <p role="status" className="text-xs mt-1">{catalogState === 'loading' ? 'Loading extended catalog…' : catalogState === 'limited' ? 'Extended catalog unavailable. Showing 30 standard voices.' : catalog.length + ' preset voices'}{search && ' · ' + visibleVoices.length + ' matches'}</p>
            <select aria-label="Gemini Live voice" value={geminiVoice} className={fieldClass} onChange={event => {
              setSearch(''); setGeminiVoice(event.target.value); rememberSetting(geminiVoiceStorageKey, event.target.value);
            }}>
              {!visibleVoices.includes(geminiVoice) && <option value={geminiVoice} disabled>{geminiVoice} (current)</option>}
              {visibleVoices.map(value => <option key={value}>{value}</option>)}</select>
            {!catalog.includes(geminiVoice) && catalogState !== 'loading' && <p>Saved voice unavailable. Choose a voice to continue.</p>}
          </div> : <p className="text-sm text-zinc-300">Hume voice: {options?.voiceName || (loading ? 'Checking voice…' : 'Setup required')}</p>}
        </div>
        {(!tabbed||tab==='delivery') && <>
        {provider==='elevenlabs' ?
          <><label className="block text-sm text-zinc-300">Speech model · how the voice sounds<select aria-label="ElevenLabs speech model" value={speechModel} onChange={event=>{setSpeechModel(event.target.value);rememberSetting(`native-speech-model_${personaId||'super-agent'}`,event.target.value);}} className={fieldClass}>{ELEVENLABS_CALL_MODELS.map(m=><option key={m.id} value={m.id}>{hostedElevenLabsModel(m.id,callLanguageCode(preferences)).name} · {m.id.includes('flash')?'Speed':m.id.includes('turbo')?'Balanced':'Expression'}</option>)}</select></label>
          {callLanguageCode(preferences)==='en' && <div className="space-y-1 text-sm text-zinc-300">
            <p>English hosted calls support v3 Conversational, Turbo 2 and Flash 2. Switching to Studio changes who writes the replies.</p>
            {onStudioTurbo && !locked && options?.voice === voiceSource?.voiceId && !!voiceSource?.voiceId &&
              <button type="button" className="min-h-11 text-[#E7C477] underline" onClick={()=>{
                chooseProvider('studio');
                onStudioTurbo();
                setTab('delivery');
              }}>Switch replies to Studio and use Turbo 2.5</button>}
          </div>}</>
          : tabbed && <p className="text-sm text-zinc-300">{providerName} handles speech delivery. Adjust the language and available speaking controls below.</p>}
        {humeArabicUnavailable && <p role="alert" className="text-sm text-amber-300">Arabic requires Hume EVI 4-mini. Choose another provider, or use English with switching off.</p>}
        <details open={tabbed || undefined} className="rounded-xl border border-white/10 p-3 text-sm text-zinc-200">
          <summary className="cursor-pointer">Voice & language <span className="ml-2 text-xs text-zinc-400">{CALL_MODES.find(m=>m.id===preferences.mode)?.label.split(' · ')[0]}{pushToTalkAvailable && preferences.expression ? ' · '+preferences.expression : ''}</span></summary>
          <div className="mt-3 space-y-4">
        {!active && (provider === 'openai' || (provider === 'elevenlabs' && speechModel !== 'eleven_v3_conversational')) &&
          <div className="space-y-1 text-sm text-zinc-300">
            <div className="flex items-center justify-between">
              <span>Voice speed · {preferences.callSpeed ? preferences.callSpeed.toFixed(2) + '×' : 'Default'}</span>
              <button type="button" className="text-[#E7C477] disabled:opacity-40" disabled={!preferences.callSpeed}
                onClick={() => updatePreferences({ ...preferences, callSpeed: undefined })}>Reset</button>
            </div>
            <input type="range" aria-label="Voice speed" className="w-full accent-[#E7C477]" min="0.7" max="1.2" step="0.05"
              value={preferences.callSpeed ?? 1} onChange={event => updatePreferences({ ...preferences, callSpeed: event.target.valueAsNumber })}/>
          </div>}
        {!active && !holdToSpeak && ['qwen','grok','openai','gemini'].includes(provider) &&
          <label className="flex items-start gap-3 text-sm text-zinc-300">
            <input type="checkbox" checked={!!preferences.nearMic}
              onChange={event => updatePreferences({ ...preferences, nearMic: event.target.checked })}/>
            <span>Reduce background speech
              <span className="block text-xs text-zinc-400">Can cut off quiet words. Turn off for soft speech.</span>
            </span>
          </label>}
        {!active && provider === 'grok' && <GrokListeningControls preferences={preferences} updatePreferences={updatePreferences} holdToSpeak={holdToSpeak}/>}
        {provider === 'elevenlabs' && !studio && !walletCalls &&
          <label className="flex items-start gap-3 text-sm text-zinc-300">
            <input type="checkbox" className="mt-1 accent-[#E7C477]" disabled={active}
              checked={!!preferences.earlyVideoReply}
              onChange={event=>updatePreferences({...preferences,earlyVideoReply:event.target.checked})}/>
            <span>Prepare video replies early
              <span className="block text-xs text-zinc-400">Start drafting during pauses in your speech. This can shorten the wait and may use more model credits.</span>
            </span>
          </label>}
        {!active && !holdToSpeak && provider==='openai' &&
          <label className="flex items-start gap-3 text-sm text-zinc-300">
            <input type="checkbox" checked={preferences.quickOpenAI!==false}
              onChange={event=>updatePreferences({...preferences,quickOpenAI:event.target.checked})}/>
            <span>Quick replies <span className="block text-xs text-zinc-400">Turn off if you often pause while speaking.</span></span>
          </label>}
        {personaId && provider === 'qwen' && <label className="flex items-start gap-3 text-sm text-zinc-300">
          <input type="checkbox" disabled={active} checked={!!preferences.quickQwen}
            onChange={event => updatePreferences({ ...preferences, quickQwen: event.target.checked })}/>
          Quick replies
        </label>}
        {personaId && pushToTalkAvailable && <label className="block text-sm text-zinc-300">Expression
          <select className={fieldClass} value={preferences.expression || ''} onChange={event => updatePreferences({
            ...preferences, expression: EXPRESSIONS.find(item => item === event.target.value)
          })}>
            <option value="">Persona default</option>
            {EXPRESSIONS.map(item => <option key={item}>{item}</option>)}
          </select>
        </label>}
        {!active && provider === 'grok' && <GrokDeliveryControls value={preferences.grokDelivery}
          onChange={grokDelivery => updatePreferences({...preferences, grokDelivery})}/>}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm text-zinc-300">Call language<select aria-label="Call language" disabled={active} value={preferences.mode} onChange={event => updatePreferences({ ...preferences, mode: event.target.value as CallPreferences['mode'] })} className={fieldClass}>{CALL_MODES.map(mode => <option key={mode.id} value={mode.id}>{mode.label}</option>)}</select></label>
          {preferences.mode.startsWith('english') ? <label className="block text-sm text-zinc-300">English accent<select aria-label="English accent" value={preferences.englishAccent || 'natural'} onChange={event => updatePreferences({...preferences,englishAccent:event.target.value as CallPreferences['englishAccent']})} className={fieldClass}>{['natural','american','british','australian','arabic'].map(value=><option key={value} value={value}>{value==='natural'?'Voice’s natural accent':value[0].toUpperCase()+value.slice(1)}</option>)}</select></label> :
          <label className="block text-sm text-zinc-300">Arabic dialect<select aria-label="Arabic dialect" disabled={active || (preferences.mode === 'english' && !preferences.allowLanguageSwitching)} value={preferences.dialect} onChange={event => updatePreferences({ ...preferences, dialect: event.target.value as CallPreferences['dialect'] })} className={fieldClass}>{CALL_DIALECTS.map(dialect => <option key={dialect.id} value={dialect.id}>{dialect.label}</option>)}</select></label>
          }
        </div>
        <label className="flex items-start gap-3 text-sm text-zinc-300"><input type="checkbox" disabled={active} checked={preferences.allowLanguageSwitching} onChange={event => updatePreferences({ ...preferences, allowLanguageSwitching: event.target.checked })} className="mt-1 accent-[#E7C477]" /><span>Switch language or accent by voice</span></label>
          {personaId && <PronunciationSettings personaId={personaId} futureCallOnly={false}/>}
          <button type="button" className="text-[#E7C477]" onClick={saveSettings}>Save settings</button>
          </div>
        </details>
        </>}
        {settingsMessage && <p role="status" className="text-xs text-zinc-400">{settingsMessage}</p>}
        </>}
        </>}
        {active && <p className="text-sm text-zinc-400">{providerName} · {CALL_MODES.find(mode => mode.id === preferences.mode)?.label}{(preferences.mode !== 'english' || preferences.allowLanguageSwitching) && ` · ${CALL_DIALECTS.find(dialect => dialect.id === preferences.dialect)?.label}`}</p>}
        {label && <p className="text-sm text-zinc-300">{label}</p>}
        {!cloning && <p aria-live="polite" className="text-sm text-[#E7C477]">{status === 'connecting' ? 'Connecting… First-time voice setup may take a moment.' : status === 'thinking' ? (muted ? 'Preparing a reply… Microphone muted.' : 'Preparing a reply… You can still speak to interrupt.') : status === 'speaking' ? 'Speaking — you can interrupt' : status === 'listening' ? (muted ? 'Microphone muted' : 'Listening…') : ''}</p>}
        {liveText && <p dir="auto" className="rounded-xl bg-white/5 p-4 text-sm leading-relaxed">{liveText}</p>}
        {active && personaId&&<PronunciationSettings personaId={personaId} futureCallOnly={active}/>}
        {error && <div ref={errorPanel} role="alert" className="space-y-2 rounded-xl border border-amber-300/25 p-3 text-sm text-amber-200">
          <p>Could not complete the {providerName} setup. Your voice, engine and language choices are still here.</p>
          {!active && tabbed && provider==='elevenlabs' && error.startsWith('ElevenLabs could not find the selected voice') ?
            tab!=='voice' && <button type="button" className="min-h-11 text-[#E7C477] underline" onClick={()=>setTab('voice')}>Choose another saved voice</button>
          : <p className="text-xs leading-relaxed">{/permission|unauthorized|forbidden|api.?key|401|403/i.test(error) ? 'Check this provider’s connection and permissions in Settings, then retry. You can also choose another provider above; it uses its own voice.' : 'Retry with your current settings, or choose another provider above.'}</p>}
          <p className="text-xs break-words">{error}</p>
          {!active && provider !== 'openai' && provider !== 'gemini' && provider !== 'qwen' && provider !== 'grok' && <button type="button" disabled={loading} onClick={() => setOptionsRevision(value => value + 1)} className="min-h-11 text-[#E7C477] underline disabled:opacity-40">{loading ? 'Checking…' : 'Retry provider check'}</button>}
        </div>}
        {(active || metrics.length>0 || error) && !studio && <details className="text-xs text-zinc-400"><summary className="cursor-pointer">Call diagnostics</summary>
          <p className="my-3">Timings measure different parts of a reply. Transcript-to-audio excludes recognition time; scheduled audio is not proof of playback. No microphone recording is stored in this log.</p>
          {timingSummary.length > 0 && <ul className="my-3 space-y-2">{timingSummary.map(item => <li key={`${item.source}:${item.event}`} className="break-words">{item.event.replace(/_/g, ' ')} ({item.source}): median {item.medianMs} ms · p95 {item.p95Ms} ms · {item.count} samples</li>)}</ul>}
          <ol className="list-decimal pl-5 space-y-2">{NATIVE_SCENARIOS.map(scenario => <li key={scenario}>{scenario}</li>)}</ol>
          <button type="button" className="mt-3 underline" onClick={() => {
            const url = URL.createObjectURL(new Blob([JSON.stringify({ provider, label, preferences, summary: timingSummary, metrics, notes: 'No raw audio recorded. Browser render and provider events are separately labeled.' }, null, 2)], { type: 'application/json' }));
            const link = document.createElement('a'); link.href = url; link.download = 'voice-call-timings.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}>Download timing log</button>
        </details>}
        </div>
        {!checking && <footer className="shrink-0 space-y-3 border-t border-white/10 pt-3">
        {!active && !walletCalls && !studio && (!tabbed||tab==='replies') && <p className="text-xs leading-5 text-zinc-400">{providerName} receives mic audio. Transcripts appear here. {showSpokenImageNotice ? provider === 'elevenlabs' && onPortrait ? 'Portraits require confirmation. Speaker Lock and speech checks require Studio.' : 'Images, Speaker Lock and speech checks require Studio.' : 'Studio speech checks are off.'}</p>}
        {!active && !walletCalls && !studio && pushToTalkAvailable && <label className="flex items-center gap-2 text-sm text-zinc-300">
          <input type="checkbox" checked={pushToTalk} onChange={event => setPushToTalk(event.target.checked)} /> Push to talk
        </label>}
        {active && directClone && <CallClonePanel clone={directClone} source="native"/>}
        {!cloning && <div className="flex flex-wrap gap-3">
          {!active ? <div className="flex flex-1 flex-wrap justify-end gap-2">
            <CallButtons expanded
              disabled={disabled || (studio && studioPending) || (walletCalls ? !studio || !walletCalls.replyCredits : !studio && !ready)}
              dial={video => {
                if (studio) { setOpen(false); onStudioCall?.(video); }
                else { callVideo.select(video); void start(); }
              }}
            />
            <span className="w-full text-right text-xs text-zinc-400">Video calls use paid avatar minutes. Your camera stays off.</span>
          </div> : <>
            {holdToSpeak ? holdButton : <button type="button" disabled={status === 'connecting'} onClick={() => { call.current?.mute(!muted); setMuted(!muted); }} className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-zinc-800 px-4 py-3 text-sm disabled:opacity-40">{muted ? <Mic size={16} /> : <MicOff size={16} />}{muted ? 'Unmute' : 'Mute'}</button>}
            <button type="button" disabled={status !== 'speaking'} onClick={() => call.current?.interrupt()} className="flex-1 rounded-xl bg-zinc-800 px-4 py-3 text-sm disabled:opacity-40">{provider === 'elevenlabs' ? 'Mute reply' : 'Stop speaking'}</button>
          </>}
        </div>}
        {active && !cloning && provider !== 'qwen' && <form onSubmit={event => {
          event.preventDefault();
          typedTurn.current = true;
          try {
            if (call.current?.sendText(draft)) { setDraft(''); setError(''); }
            else setError('Could not send yet. Your draft is still here.');
          }
          catch { setError('The message could not be sent. Your draft is still here; reconnect to try again.'); }
          finally { typedTurn.current = false; }
        }} className="space-y-2">
          <label htmlFor="call-typed-message" className="text-sm text-zinc-300">Type in this call</label>
          <div className="flex gap-2"><input id="call-typed-message" dir="auto" maxLength={4000} disabled={status === 'connecting'} value={draft} onChange={event => setDraft(event.target.value)} className={`${fieldClass} min-w-0 mt-0`} placeholder="Write a message…" /><button type="submit" disabled={!acceptsText || !draft.trim()} className="rounded-xl bg-[#E7C477] text-[#19160f] px-4 text-sm font-semibold disabled:opacity-40">Send</button></div>
          <p className="text-xs text-zinc-400">{provider === 'elevenlabs' ? 'Send a message to interrupt the current reply.' : 'Send when the call is listening.'} Typed messages stay in this conversation.</p>
        </form>}
        {active && <button ref={endButton} type="button" onClick={() => { stop(); setOpen(false); }} className={`w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold ${active ? 'bg-red-600 hover:bg-red-500' : 'border border-white/15 text-zinc-300 hover:bg-white/5'}`}>{active && <PhoneOff size={16} />}{active ? 'End call' : 'Close'}</button>}
        {active && <p className="text-center text-xs text-zinc-500">Press Escape to hang up.{provider === 'elevenlabs' ? ' Up to 15 minutes per call.' : ''}</p>}
        </footer>}
      </section>
    </div>, document.body)}
  </>;
}
