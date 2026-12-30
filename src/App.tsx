import StudioRouting from './components/StudioRouting';
import {ownerAlerts} from './utils/ownerAlerts';
import {CompleteSignup} from './components/SignupProfile';
import {needsSignupProfile} from './utils/signupProfile';
import {CreditChoices} from './components/StudioBilling';
import {useWalletBalance} from './useWalletBalance';
import {WalletCalls} from './components/WalletCallContext';
import MediaResultPreview from './components/MediaResultPreview';
import type {MediaJob} from './services/mediaJobService';
import { withDeadline } from './utils/requestDeadline';
import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { saveBrowserPreference } from './utils/browserPreferences';
import { Toaster } from 'react-hot-toast';
import { 
  Users, 
  Search,
  Calendar, 
  PlusCircle, 
  MessageSquare, 
  MessageCircle,
  Settings,
  Mic,
  Wrench,
  Sparkles,
  ChevronDown,
  Bell,
  Cpu,
  Palette,
  Check,
  Menu,
  CloudOff,
  Loader2,
} from 'lucide-react';
import { cn } from './utils/cn';
import { Persona, RevenueEntry, PlannedPost, Tab, NavEntry } from './types';
import type { CreationBrief } from './types/creation';
import BackButton from './components/BackButton';
import { api } from './services/apiService';
import PersonasView from './views/PersonasView';
const ChannelsView=lazy(()=>import('./views/ChannelsView'));
const PlannerView = lazy(() => import('./views/PlannerView'));
const CreateView = lazy(() => import('./views/CreateView'));
const AssistantView = lazy(() => import('./views/AssistantView'));
const SettingsView = lazy(() => import('./views/SettingsView'));
const GalleryView = lazy(() => import('./views/GalleryView'));
import LandingView from './views/LandingView';
const PersonaBuilderView = lazy(() => import('./views/PersonaBuilderView'));
const CreatorHubView = lazy(() => import('./views/CreatorHubView'));
const RevenueView = lazy(() => import('./views/RevenueView'));
const AgentView = lazy(() => import('./views/AgentView'));
import OnboardingTour, { type LaunchTask } from './components/OnboardingTour';
import MediaJobCenter from './components/MediaJobCenter';
import { mediaJobLibraryEntry } from './utils/mediaJobLibrary';
import CommandPalette from './components/CommandPalette';
import { editingTools, editorMedia } from './components/editingTools';
import LeftSidebar from './components/LeftSidebar';
import MobileNavigation from './components/MobileNavigation';
import ConnectionStatus from './components/ConnectionStatus';
import ModelNotifications from './components/ModelNotifications';
const TrendView = lazy(() => import('./views/TrendView'));
const CreatePersonaPage = lazy(() => import('./views/CreatePersonaPage'));
import PersonaAvatar from './components/PersonaAvatar';
import PasswordRecoveryView from './views/PasswordRecoveryView';
import { prepareWorkspaceValueForStorage, resolveWorkspaceValueFromStorage } from './services/workspaceMediaService';
import { setCreatorSession } from './utils/creatorProfile';
import {
  accountStorageKey,
  configureAccountStorageSync,
  hydrateAccountLocalStorage,
  retryAccountWorkspaceSync,
  migrateLegacyAccountKey,
  setActiveStorageUserId,
  type WorkspaceSyncStatus,
} from './utils/accountStorage';
import { ProModeToggle, useProMode } from './utils/useProMode';

configureAccountStorageSync({
  list: api.workspaceState.list,
  save: api.workspaceState.save,
  remove: api.workspaceState.delete,
  prepareForRemote: prepareWorkspaceValueForStorage,
  prepareForLocal: resolveWorkspaceValueFromStorage,
});

const EMPTY_PERSONA: Persona = {
  id: 'empty',
  name: '',
  niche: '',
  tone: '',
  platform: '',
  status: 'Draft',
  avatar: '',
  personalityTraits: [],
  visualStyle: '',
  audienceType: '',
  contentBoundaries: '',
  bio: '',
  brandVoiceRules: '',
  contentGoals: '',
  personaNotes: '',
};

function StudioLoadingShell() {
  return (
    <div className="app-shell flex min-h-screen w-full overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)]" aria-busy="true" aria-label="Loading your studio">
      <aside className="app-sidebar hidden w-[272px] shrink-0 border-r border-[var(--border-subtle)] lg:flex lg:flex-col">
        <div className="flex h-20 items-center gap-3 border-b border-[var(--border-subtle)] px-4">
          <div className="h-11 w-11 rounded-[14px] border border-[var(--border-strong)] bg-[var(--accent-muted)] p-2">
            <img src="/logo.png" alt="" className="h-full w-full object-contain" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-28 animate-pulse rounded bg-white/10" />
            <div className="h-2 w-16 animate-pulse rounded bg-[var(--accent-muted)]" />
          </div>
        </div>
        <div className="space-y-3 p-4">
          {Array.from({ length: 7 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3 rounded-xl border border-white/[0.04] p-2.5">
              <div className="h-9 w-9 animate-pulse rounded-xl bg-white/[0.055]" />
              <div className="flex-1 space-y-2">
                <div className="h-2.5 w-24 animate-pulse rounded bg-white/10" />
                <div className="h-2 w-32 animate-pulse rounded bg-white/[0.055]" />
              </div>
            </div>
          ))}
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-5">
          <div className="h-9 w-full max-w-md animate-pulse rounded-xl bg-white/[0.055]" />
          <div className="ml-4 h-9 w-36 animate-pulse rounded-xl bg-[var(--accent-muted)]" />
        </div>
        <main className="mx-auto max-w-7xl space-y-6 p-5 sm:p-8">
          <div className="flex items-center gap-3 text-sm font-semibold text-[var(--text-secondary)]">
            <Sparkles size={18} className="animate-pulse text-[var(--accent-primary)]" />
            Loading your studio…
          </div>
          <div className="h-48 animate-pulse rounded-3xl border border-[var(--border-subtle)] bg-white/[0.035]" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="aspect-[4/3] animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-white/[0.035]" />
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}

const SECTION_LABELS: Record<Tab, string> = {
  personas: 'Personas',
  'create-persona': 'Create a persona',
  create: 'Create content',
  gallery: 'Library',
  channels: 'Channel automation',
  planner: 'Content planner',
  assistant: 'Persona Chat',
  agent: 'Super Agent',
  trends: 'Trends',
  intelligence: editingTools.image.label,
  revenue: 'Revenue',
  settings: 'Settings',
};

const LEGACY_PERSONA_STORAGE_KEYS = [
  'ai_influencer_personas',
  'ai_influencers_local_backup',
  'ai-influencer-studio-personas',
  'personas_data',
  'studio_personas',
] as const;

const getAccountStorageKeys = (userId: string) => ({
  personas: accountStorageKey('ai_influencer_personas', userId),
  backup: accountStorageKey('ai_influencers_local_backup', userId),
  selectedPersona: accountStorageKey('ai_influencer_selected_id', userId),
  recentPersonas: accountStorageKey('recent_persona_ids', userId),
  databaseMigrated: accountStorageKey('ai_influencer_db_migrated', userId),
});

function readStoredArray<T>(keys: readonly string[]): T[] {
  for (const key of keys) {
    const saved = localStorage.getItem(key);
    if (!saved) continue;
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed as T[];
    } catch {}
  }
  return [];
}

function migrateMatchingLegacyPersonaCache(userId: string, serverPersonas: Persona[]) {
  const keys = getAccountStorageKeys(userId);
  if (localStorage.getItem(keys.personas) || serverPersonas.length === 0) return;

  const serverIds = new Set(serverPersonas.map(persona => persona.id));
  const matchingPersonas = readStoredArray<Persona>(LEGACY_PERSONA_STORAGE_KEYS)
    .filter(persona => persona?.id && serverIds.has(persona.id));

  if (matchingPersonas.length === 0) return;

  try {
    const payload = JSON.stringify(matchingPersonas);
    localStorage.setItem(keys.personas, payload);
    localStorage.setItem(keys.backup, payload);

    const legacySelected = localStorage.getItem('ai_influencer_selected_id')
      || localStorage.getItem('selected_persona_id');
    if (legacySelected && serverIds.has(legacySelected)) {
      localStorage.setItem(keys.selectedPersona, legacySelected);
    }

    const legacyRecent = readStoredArray<string>(['recent_persona_ids'])
      .filter(personaId => serverIds.has(personaId));
    if (legacyRecent.length > 0) {
      localStorage.setItem(keys.recentPersonas, JSON.stringify(legacyRecent));
    }
  } catch (error) {
    console.warn('[LocalStorage] Could not migrate the matching legacy persona cache:', error);
  }
}

import { supabase } from './lib/supabase';
import toast from 'react-hot-toast';

function App() {
  const [isProMode, setIsProMode] = useProMode();
  const [user, setUser] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [billingInfo, setBillingInfo] = useState<any>(null);
  const [forceLanding, setForceLanding] = useState(localStorage.getItem('force_landing') === 'true');
  const [verificationResendLoading, setVerificationResendLoading] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    return params.get('type') === 'recovery';
  });

  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showMediaJobCenter, setShowMediaJobCenter] = useState(false);
  const [previewMediaJob,setPreviewMediaJob]=useState<MediaJob|null>(null);
  const [newAssetsCount, setNewAssetsCount] = useState(0); // #6 gallery badge
  const [workspaceSyncStatus, setWorkspaceSyncStatus] = useState<WorkspaceSyncStatus>('synced');
  const [showWorkspaceSyncStatus, setShowWorkspaceSyncStatus] = useState(false);

  useEffect(() => {
    if (workspaceSyncStatus === 'pending') { setShowWorkspaceSyncStatus(true); return; }
    if (workspaceSyncStatus === 'synced') { setShowWorkspaceSyncStatus(false); return; }
    // Most autosaves finish quickly; only show progress for a noticeable wait.
    const timer = window.setTimeout(() => setShowWorkspaceSyncStatus(true), 800);
    return () => window.clearTimeout(timer);
  }, [workspaceSyncStatus]);

  useEffect(() => {
    const handleWorkspaceSyncStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ status?: WorkspaceSyncStatus }>).detail;
      if (detail?.status) setWorkspaceSyncStatus(detail.status);
    };
    window.addEventListener('workspace-sync-status', handleWorkspaceSyncStatus);
    return () => window.removeEventListener('workspace-sync-status', handleWorkspaceSyncStatus);
  }, []);

  // Keep the app in sync with the real Supabase authentication session.
  useEffect(() => {
    let cancelled = false;
    let receivedAuthEvent = false;

    withDeadline(supabase.auth.getSession(), 'Session restoration timed out. Please sign in again.').then(({ data, error }) => {
      if (cancelled || receivedAuthEvent) return;
      if (error) console.error('[Auth] Could not restore session:', error.message);
      const sessionUser = data?.session?.user ?? null;
      setActiveStorageUserId(sessionUser?.id);
      setCreatorSession(sessionUser);
      setUser(sessionUser);
      setAuthLoading(false);
    }).catch((error) => {
      if (cancelled || receivedAuthEvent) return;
      console.error('[Auth] Could not restore session:', error);
      setActiveStorageUserId(null);
      setCreatorSession(null);
      setUser(null);
      setAuthLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      receivedAuthEvent = true;
      if (event === 'PASSWORD_RECOVERY') setIsPasswordRecovery(true);
      if (event === 'SIGNED_OUT') setIsPasswordRecovery(false);
      const sessionUser = session?.user ?? null;
      setActiveStorageUserId(sessionUser?.id);
      setCreatorSession(sessionUser);
      setUser(sessionUser);
      setAuthLoading(false);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  useWalletBalance(user && (user.email_confirmed_at || user.confirmed_at) ? user.id : undefined,
    api.billing.get, setBillingInfo);

  const userId = typeof user?.id === 'string' ? user.id : null;
  const alerted = useRef(new Set<string>());
  useEffect(() => {
    if (!userId || !billingInfo?.isCreator) return;
    for (const message of ownerAlerts(billingInfo.health)) {
      const key = userId + (message.includes('spend') ? '-cost' : '-failures');
      if (alerted.current.has(key)) continue;
      alerted.current.add(key);
      toast(message, {id:key, duration:9000});
    }
  },[userId,billingInfo]);
  const signupCode=user?.user_metadata?.promotional_code;
  const promoReady=!!user?.email_confirmed_at&&!needsSignupProfile(user)&&billingInfo?.enabled&&!billingInfo?.isCreator;
  useEffect(()=>{
    if(!promoReady||!userId||typeof signupCode!=='string'||!signupCode||billingInfo?.promotion)return;
    let stopped=false;
    api.billing.redeem(signupCode).then(result=>{
      if(stopped)return;
      if(!result.repeat)toast.success(result.cents?'Offer unlocked in Plans & credits':result.credits+' bonus credits added');
      window.dispatchEvent(new Event('studio:balance'));
    }).catch(()=>{if(!stopped)toast.error('Code not applied. Check it in Plans & credits.')});
    return ()=>{stopped=true};
  },[userId,promoReady,signupCode,billingInfo?.promotion]);

  // ⌘K keyboard shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (document.querySelector('[data-agent-studio], [data-agent-picker]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setShowCommandPalette(prev => !prev);
      }
      if (e.key === '?' && !['INPUT','TEXTAREA','SELECT'].includes((e.target as HTMLElement).tagName)) {
        setShowShortcutsModal(prev => !prev);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // 🎨 Multi-Theme Engine State
  const [activeTheme, setActiveTheme] = useState<string>(() => {
    const savedTheme = localStorage.getItem('ai_studio_theme');
    // Imperial Violet was briefly used as a default during the premium UI
    // refresh. Move those existing workspaces back to the studio's core
    // charcoal-and-gold identity without affecting intentional theme choices.
    return savedTheme === 'violet' ? 'gold' : (savedTheme || 'gold');
  });
  const [showThemeDropdown, setShowThemeDropdown] = useState(false);
  const themeDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', activeTheme);
    saveBrowserPreference('ai_studio_theme', activeTheme);
  }, [activeTheme]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (themeDropdownRef.current && !themeDropdownRef.current.contains(e.target as Node)) {
        setShowThemeDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const THEMES = [
    { id: 'graphite', name: 'Graphite Slate (Gray)', desc: 'Smooth Mid-Tone Slate Gray (Executive)', dot: 'bg-slate-400 ring-2 ring-slate-300' },
    { id: 'light-luxe', name: 'Platinum Gold (Light)', desc: 'Crisp Alabaster & Gold (Light)', dot: 'bg-amber-500 ring-2 ring-amber-300' },
    { id: 'light-pearl', name: 'Champagne Pearl (Light)', desc: 'Warm Ivory & Rose Gold (Light)', dot: 'bg-amber-500 ring-2 ring-amber-300' },
    { id: 'gold', name: 'Midnight Gold', desc: 'Obsidian & Gold (Dark)', dot: 'bg-amber-400' },
    { id: 'emerald', name: 'Slate Emerald', desc: 'Slate & Mint Emerald (Dark)', dot: 'bg-emerald-400' },
    { id: 'rosegold', name: 'Rose Gold Velvet', desc: 'Rose Gold & Fashion Pink (Dark)', dot: 'bg-rose-400' },
    { id: 'cyber', name: 'Electric Cyber', desc: 'Neon Cyan & Teal (Dark)', dot: 'bg-cyan-400' },
    { id: 'mint', name: 'Matrix Mint', desc: 'Dark Teal & Matrix Green (Dark)', dot: 'bg-teal-400' },
  ];
  
  const [navStack, setNavStack] = useState<NavEntry[]>(() => {
    if(sessionStorage.getItem("studio-account-draft") && /[?&](youtube|social)=/.test(location.search)) return [{view:'channels'}];
    if(new URLSearchParams(location.search).has('youtube'))return [{view:'planner'}];
    const saved = localStorage.getItem('ai_influencer_nav_stack');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    const savedTab = localStorage.getItem('ai_influencer_active_tab') as Tab;
    return [{ view: savedTab || 'personas' }];
  });

  const currentNav = navStack[navStack.length - 1];
  const toolMedia = editorMedia(currentNav.params);
  const activeTab = (currentNav.view === 'persona-builder' ? 'personas' : currentNav.view) as Tab;

  // Clear gallery badge when visiting gallery
  useEffect(() => {
    if (currentNav.view === 'gallery') {
      setNewAssetsCount(0);
    }
  }, [currentNav?.view]);

  const pushView = useCallback((entry: NavEntry) => {
    setNavStack(prev => {
      const next = [...prev, entry];
      saveBrowserPreference('ai_influencer_nav_stack', JSON.stringify(next,(key,value)=>key==='channelAgent'?undefined:value));
      return next;
    });
  }, []);

  const popView = useCallback(() => {
    setNavStack(prev => {
      if (prev.length <= 1) return prev;
      const next = prev.slice(0, -1);
      saveBrowserPreference('ai_influencer_nav_stack', JSON.stringify(next,(key,value)=>key==='channelAgent'?undefined:value));
      return next;
    });
  }, []);

  const replaceView = useCallback((entry: NavEntry) => {
    setNavStack([entry]);
    saveBrowserPreference('ai_influencer_nav_stack', JSON.stringify([entry]));
  }, []);

  const [checkoutReturn] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return {result:params.get('stripe_checkout'),session:params.get('session_id')};
  });
  useEffect(() => {
    if (!userId || authLoading || !['success','cancel','upgrade'].includes(checkoutReturn.result || '')) return;
    const url=new URL(window.location.href);
    url.searchParams.delete('stripe_checkout');
    url.searchParams.delete('session_id');
    window.history.replaceState(window.history.state,'',url);
    replaceView({view:'settings',params:{billing:true}});
    const options={id:'stripe-return'};
    if(checkoutReturn.result==='cancel'){
      toast('Checkout cancelled.',options);
      return;
    }
    if(checkoutReturn.result==='upgrade'){
      toast('Checking your plan. Credits appear after payment clears.',options);
      const timers=[0,2500,6000,12000].map(ms=>window.setTimeout(()=>window.dispatchEvent(new Event('studio:balance')),ms));
      return ()=>timers.forEach(t=>window.clearTimeout(t));
    }
    const session=checkoutReturn.session;
    if(!session){toast('Refresh your balance to check the payment.',options);return;}
    let stopped=false;
    let timer:number|undefined;
    toast('Checking your payment…',options);
    async function check(attempt:number){
      try{
        const status=await api.billing.checkoutStatus(session!);
        if(stopped)return;
        if(status.posted){
          const account=await api.billing.get();
          if(stopped)return;
          setBillingInfo(account);
          if(status.reversed)toast('Payment adjusted. Balance updated.',options);
          else toast.success('Payment verified. '+status.granted+' credits added.',options);
          return;
        }
      }catch{ /* A webhook or the authentication service may still be catching up. */ }
      if(stopped)return;
      if(attempt<6)timer=window.setTimeout(()=>check(attempt+1),2500);
      else toast('Payment not confirmed yet. Refresh your balance before trying again.',options);
    }
    void check(0);
    return ()=>{stopped=true;window.clearTimeout(timer);};
  },[userId,authLoading,checkoutReturn,replaceView]);
  const [personas, setPersonasLocal] = useState<Persona[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedPersonaId, setSelectedPersonaId] = useState<string>('empty');

  const hydratedAccountIdRef = useRef<string | null>(null);
  const migratedAccountIdsRef = useRef(new Set<string>());
  const prevTabRef = useRef<Tab>('personas');
  const tabDirectionRef = useRef<'right' | 'left'>('right');
  const recentPersonaIds = useRef<string[]>([]);

  const [isPersonaSwitcherOpen, setIsPersonaSwitcherOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const personaSwitcherRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (personaSwitcherRef.current && !personaSwitcherRef.current.contains(e.target as Node)) {
        setIsPersonaSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handlePersonaUpdated = (e: any) => {
      const updated = e.detail as Persona;
      if (!updated || !updated.id) return;
      setPersonasLocal(prev => prev.map(p => p.id === updated.id ? { ...p, ...updated } : p));
    };

    window.addEventListener('persona-updated', handlePersonaUpdated as EventListener);
    return () => window.removeEventListener('persona-updated', handlePersonaUpdated as EventListener);
  }, []);

  // Track recently used persona
  const trackPersonaUse = (id: string) => {
    if (!userId) return;
    const list = [id, ...recentPersonaIds.current.filter((x: string) => x !== id)].slice(0, 10);
    recentPersonaIds.current = list;
    saveBrowserPreference(getAccountStorageKeys(userId).recentPersonas, JSON.stringify(list));
  };

  const loadPersonas = useCallback(async (): Promise<{ personas: Persona[]; source: 'database' | 'cache' }> => {
    if (!userId) return { personas: [], source: 'cache' };
    try {
      const data = await api.personas.list();
      return { personas: Array.isArray(data) ? data : [], source: 'database' };
    } catch (err) {
      console.error('[API] Failed to load personas:', err);
      const storageKeys = getAccountStorageKeys(userId);
      return {
        personas: readStoredArray<Persona>([storageKeys.personas, storageKeys.backup]),
        source: 'cache',
      };
    }
  }, [userId]);

  useEffect(() => {
    let cancelled = false;

    hydratedAccountIdRef.current = null;
    if (!userId) {
      setPersonasLocal([]);
      setSelectedPersonaId('empty');
      recentPersonaIds.current = [];
      setIsLoading(false);
      return () => { cancelled = true; };
    }

    const storageKeys = getAccountStorageKeys(userId);
    setPersonasLocal([]);
    setSelectedPersonaId('empty');
    recentPersonaIds.current = [];

    async function init() {
      try {
        setIsLoading(true);
        const [loadResult] = await Promise.all([
          loadPersonas(),
          hydrateAccountLocalStorage(userId).catch(error => {
            console.warn('[Workspace Sync] Using the local cache for this session:', error);
            setWorkspaceSyncStatus('pending');
          }),
        ]);
        let serverPersonas = loadResult.personas;
        const databaseAvailable = loadResult.source === 'database';
        if (cancelled) return;

        if (databaseAvailable) migrateMatchingLegacyPersonaCache(userId, serverPersonas);
        serverPersonas.forEach(persona => {
          [
            `chat_history_${persona.id}`,
            `persona_memories_${persona.id}`,
            `persona_relationship_${persona.id}`,
            `vox_vault_${persona.id}`,
            `connected_accounts_${persona.id}`,
            `planner_schedules_${persona.id}`,
          ].forEach(base => migrateLegacyAccountKey(base, userId));
        });
        const localPersonas = getLocalStoragePersonas(userId);
        recentPersonaIds.current = readStoredArray<string>([storageKeys.recentPersonas]);

        const cleanPersonas = (list: Persona[]) => {
          if (!Array.isArray(list)) return [];
          const map = new Map<string, Persona>();
          for (const p of list) {
            if (p && p.id && !p.id.toLowerCase().includes('luna') && !p.name?.toLowerCase().includes('luna') && p.id !== 'user-1786568481742' && p.id !== 'user-1786418027030') {
              const existing = map.get(p.id) || {} as Persona;
              const existingAddRefs = existing.additionalReferenceImages || [];
              const incomingAddRefs = p.additionalReferenceImages || [];
              const mergedAddRefs = Array.from(new Set([...existingAddRefs, ...incomingAddRefs])).filter(Boolean);

              const existingVis = existing.visualLibrary || [];
              const incomingVis = p.visualLibrary || [];
              const visMap = new Map<string, any>();
              [...existingVis, ...incomingVis].forEach(v => {
                if (v && (v.url || v.id)) visMap.set(v.url || v.id, v);
              });
              const mergedVisLib = Array.from(visMap.values());
              
              const refImg = p.referenceImage || existing.referenceImage;
              const avImg = p.avatar || p.referenceImage || existing.avatar || existing.referenceImage;

              map.set(p.id, { 
                ...existing, 
                ...p,
                referenceImage: refImg,
                avatar: avImg || '',
                additionalReferenceImages: mergedAddRefs,
                visualLibrary: mergedVisLib
              });
            }
          }
          return Array.from(map.values());
        };

        if (databaseAvailable && !migratedAccountIdsRef.current.has(userId) && !localStorage.getItem(storageKeys.databaseMigrated)) {
          migratedAccountIdsRef.current.add(userId);
          const serverIds = new Set(serverPersonas.map(persona => persona.id));
          const migrationCandidates = localPersonas.filter(persona => !serverIds.has(persona.id));

          if (migrationCandidates.length > 0) {
            console.log(`[Migration] Moving ${migrationCandidates.length} account personas to the database...`);
            const localRevenue = getLocalStorageRevenue(migrationCandidates, userId);
            const localPlans = getLocalStoragePlans(migrationCandidates, userId);
            await api.migrate({ personas: migrationCandidates, revenueEntries: localRevenue, plannedPosts: localPlans });
            if (cancelled) return;
            const refreshed = await loadPersonas();
            if (refreshed.source !== 'database') throw new Error('Database became unavailable during migration');
            serverPersonas = refreshed.personas;
          }
          localStorage.setItem(storageKeys.databaseMigrated, 'true');
        }

        const activeList = cleanPersonas(databaseAvailable ? serverPersonas : localPersonas);
        const finalActive = activeList;
        if (cancelled) return;
        setPersonasLocal(finalActive);
        try {
          if (databaseAvailable) {
            localStorage.setItem(storageKeys.personas, JSON.stringify(finalActive));
            localStorage.setItem(storageKeys.backup, JSON.stringify(finalActive));
          }
        } catch (e) {
          console.warn('[LocalStorage] Could not cache personas:', e);
        }

        // Keep retired placeholder personas out of this account's cache.
        [storageKeys.personas, storageKeys.backup].forEach(key => {
          const saved = localStorage.getItem(key);
          if (saved) {
            try {
              const parsed = JSON.parse(saved);
              if (Array.isArray(parsed)) {
                const cleaned = parsed.filter((p: any) => p && p.id && !p.id.toLowerCase().includes('luna') && !p.name?.toLowerCase().includes('luna'));
                localStorage.setItem(key, JSON.stringify(cleaned));
              }
            } catch {}
          }
        });

        // Hydrate selection only from this authenticated account's namespace.
        const storedSelectedId = localStorage.getItem(storageKeys.selectedPersona);
        const nextSelectedId = storedSelectedId === 'empty' ? 'empty' : storedSelectedId
          && storedSelectedId !== 'empty'
          && finalActive.some(persona => persona.id === storedSelectedId)
          ? storedSelectedId
          : finalActive[0]?.id || 'empty';
        hydratedAccountIdRef.current = userId;
        setSelectedPersonaId(nextSelectedId);
        saveBrowserPreference(storageKeys.selectedPersona, nextSelectedId);

      } catch (err) {
        console.error('[App Init] Initialization error:', err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    init();

    return () => {
      cancelled = true;
    };
  }, [loadPersonas, userId]);

  const setPersonas = useCallback(async (value: Persona[] | ((prev: Persona[]) => Persona[])) => {
    if (!userId || hydratedAccountIdRef.current !== userId) return;
    const oldPersonas = personas;
    const newPersonas = typeof value === 'function' ? value(oldPersonas) : value;
    setPersonasLocal(newPersonas);

    if (userId) {
      const storageKeys = getAccountStorageKeys(userId);
      try {
        localStorage.setItem(storageKeys.personas, JSON.stringify(newPersonas));
        localStorage.setItem(storageKeys.backup, JSON.stringify(newPersonas));
      } catch {}
    }

    const oldIds = new Set(oldPersonas.map(p => p.id));
    const newIds = new Set(newPersonas.map(p => p.id));

    const added = newPersonas.filter(p => !oldIds.has(p.id));
    const removed = oldPersonas.filter(p => !newIds.has(p.id));
    const updated = newPersonas.filter(p => {
      if (!oldIds.has(p.id)) return false;
      const old = oldPersonas.find(o => o.id === p.id);
      return old && JSON.stringify(old) !== JSON.stringify(p);
    });

    try {
      await Promise.all([
        ...added.map(p => api.personas.create(p)),
        ...removed.map(p => api.personas.delete(p.id)),
        ...updated.map(p => api.personas.update(p)),
      ]);
    } catch (err) {
      console.error('[API] Sync error:', err);
    }
  }, [personas, userId]);

  useEffect(() => {
    if (personas.length === 0) {
      if (selectedPersonaId !== 'empty') setSelectedPersonaId('empty');
      return;
    }
    if (selectedPersonaId && selectedPersonaId !== 'empty' && !personas.find(p => p.id === selectedPersonaId)) {
      setSelectedPersonaId(personas[0].id);
    }
  }, [personas, selectedPersonaId]);

  useEffect(() => {
    if (!userId || hydratedAccountIdRef.current !== userId) return;
    saveBrowserPreference(getAccountStorageKeys(userId).selectedPersona, selectedPersonaId);
  }, [selectedPersonaId, userId]);

  useEffect(() => {
    saveBrowserPreference('ai_influencer_active_tab', activeTab);
  }, [activeTab]);

  const [showTour, setShowTour] = useState(false);

  useEffect(() => {
    if (isLoading || !userId) return;
    const launcherKey = accountStorageKey('ai_influencer_task_launcher_complete', userId);
    const forceLauncherKey = accountStorageKey('ai_influencer_force_task_launcher', userId);
    const shouldForceLauncher = localStorage.getItem(forceLauncherKey) === 'true';
    const hasSavedPersonas = personas.some(persona => persona.id !== 'empty');

    if (shouldForceLauncher) {
      setShowTour(true);
      return;
    }

    if (hasSavedPersonas) {
      saveBrowserPreference(launcherKey, 'true');
      setShowTour(false);
      return;
    }

    setShowTour(localStorage.getItem(launcherKey) !== 'true');
  }, [isLoading, personas, userId]);

  const handleTourComplete = (task?: LaunchTask) => {
    saveBrowserPreference('ai_influencer_tour_complete', 'true');
    if (userId) {
      saveBrowserPreference(accountStorageKey('ai_influencer_task_launcher_complete', userId), 'true');
      localStorage.removeItem(accountStorageKey('ai_influencer_force_task_launcher', userId));
    }
    setShowTour(false);
    if (!task) return;
    setIsProMode(false);

    const destinations: Record<LaunchTask, NavEntry> = {
      image: { view: 'create', subView: 'image' },
      video: { view: 'create', subView: 'video' },
      'talking-avatar': { view: 'create', subView: 'talking-avatar' },
      edit: { view: 'intelligence', params: { initialTool: 'upscaler' } },
      planner: { view: 'planner' },
      'content-pack': { view: 'agent' },
    };
    replaceView(destinations[task]);
  };

  // This callback must stay above every conditional return in App. The auth,
  // onboarding, and loading screens all render this component before the main
  // studio, so declaring a hook below those returns changes the hook count when
  // the session becomes ready and causes React error #310.
  const handleCreationCommand = useCallback((brief: CreationBrief) => {
    if (brief.kind === 'enhance' || brief.kind === 'toolbox') {
      replaceView({ view: 'intelligence', params: { initialTool: brief.initialTool || 'upscaler' } });
      return;
    }
    if (brief.kind === 'planner') {
      replaceView({ view: 'planner', params: { brief } });
      return;
    }
    if (brief.kind === 'persona') {
      replaceView({ view: 'create-persona', params: { brief } });
      return;
    }
    replaceView({
      view: 'create',
      subView: brief.kind,
      params: { brief },
    });
  }, [replaceView]);

  if (authLoading) {
    return <StudioLoadingShell />;
  }

  if (isPasswordRecovery && user) {
    const clearRecoveryUrl = () => {
      const cleanUrl = new URL(window.location.href);
      ['code', 'type', 'token', 'token_hash', 'error', 'error_code', 'error_description'].forEach((key) => {
        cleanUrl.searchParams.delete(key);
      });
      cleanUrl.hash = '';
      window.history.replaceState({}, document.title, `${cleanUrl.pathname}${cleanUrl.search}`);
      setIsPasswordRecovery(false);
    };

    return (
      <PasswordRecoveryView
        onComplete={clearRecoveryUrl}
        onCancel={async () => {
          await supabase.auth.signOut();
          clearRecoveryUrl();
        }}
      />
    );
  }

  if (!user || forceLanding) {
    return <LandingView onGetStarted={() => { localStorage.removeItem('force_landing'); setForceLanding(false); }} />;
  }

  // Email verification gate
  const isConfirmed = !!user.email_confirmed_at || !!user.confirmed_at;
  if (!isConfirmed) {
    return (
      <div className="studio-public-theme flex flex-col items-center justify-center min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)] p-6 relative">
        <div className="absolute inset-0 pointer-events-none z-0">
          <div className="absolute top-[20%] left-[20%] w-[50%] h-[50%] rounded-full bg-[#E7C477]/[0.08] blur-[150px]" />
        </div>
        <div className="max-w-md w-full rounded-3xl p-8 border border-[var(--border-default)] bg-[var(--bg-elevated)]/95 backdrop-blur-xl relative z-10 text-center shadow-2xl">
          <div className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center bg-[#E7C477]/10 border border-[#E7C477]/25 text-[#E7C477] mb-6 animate-pulse">
            <Bell size={28} />
          </div>
          <h2 className="text-2xl font-black text-white mb-2">Verify your email</h2>
          <p className="text-sm text-[var(--text-muted)] leading-relaxed mb-6">
            We sent a verification link to <span className="text-white font-bold">{user.email}</span>. Please verify your email address to unlock the studio.
          </p>
          <p className="text-xs text-white/40 leading-relaxed -mt-3 mb-6">
            The message may take a minute to arrive. Check your spam or promotions folder if you do not see it.
          </p>
          <div className="flex flex-col gap-3">
            <button
              onClick={() => {
                supabase.auth.refreshSession().then(({ data: { session } }) => {
                  if (session?.user?.email_confirmed_at) {
                    setUser(session.user);
                    toast.success('Email verified successfully!');
                  } else {
                    toast.error('Email not verified yet. Please check your inbox.');
                  }
                });
              }}
              className="btn-gold-primary w-full py-3 rounded-full text-sm cursor-pointer"
            >
              I Have Verified My Email
            </button>
            <button
              onClick={async () => {
                setVerificationResendLoading(true);
                const { error } = await supabase.auth.resend({
                  type: 'signup',
                  email: user.email,
                  options: {
                    emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
                  },
                });
                setVerificationResendLoading(false);
                if (error) {
                  toast.error(error.message);
                } else {
                  toast.success('A new verification link is on its way.');
                }
              }}
              disabled={verificationResendLoading}
              className="w-full py-3 bg-white/5 border border-white/10 rounded-full text-white font-semibold text-sm hover:bg-white/10 transition-all cursor-pointer"
            >
              {verificationResendLoading ? 'Sending...' : 'Resend Verification Link'}
            </button>
            <button
              onClick={() => supabase.auth.signOut()}
              className="w-full py-3 bg-transparent text-white/50 text-xs font-semibold hover:text-white transition-colors mt-2 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (needsSignupProfile(user)) {
    return <CompleteSignup key={user.id} name={user.user_metadata?.full_name||user.user_metadata?.name||''}/>;
  }

  if (showTour) {
    return <OnboardingTour onComplete={handleTourComplete} />;
  }

  if (isLoading) {
    return <StudioLoadingShell />;
  }

  const activePersona = personas.find(p => p.id === selectedPersonaId) || EMPTY_PERSONA;
  const hasPersonas = personas.some(persona => persona.id !== 'empty');

  const tabs = [
    { id: 'personas', label: 'Personas', icon: Users },
    { id: 'create', label: 'AI Studio', icon: PlusCircle },
    { id: 'intelligence', label: 'AI Toolbox', icon: Wrench },
    { id:'channels',label:'Channel automation',icon:Sparkles },
    { id: 'planner', label: 'Planner', icon: Calendar },
    { id: 'gallery', label: 'Gallery', icon: Sparkles },
    { id: 'assistant', label: 'Assistant', icon: MessageSquare },
    { id: 'agent', label: 'Auto-Pilot', icon: Cpu },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const getTabDirection = (from: Tab, to: Tab) => {
    const fromIdx = tabs.findIndex(t => t.id === from);
    const toIdx = tabs.findIndex(t => t.id === to);
    const dir = toIdx > fromIdx ? 'right' : 'left';
    tabDirectionRef.current = dir;
    return dir;
  };

  const handleShellNavigate = (tab: Tab, params?: Record<string, unknown>) => {
    getTabDirection(activeTab, tab);
    if (tab !== activeTab) prevTabRef.current = activeTab;
    const { subView, ...restParams } = params || {};
    replaceView({
      view: tab,
      subView: typeof subView === 'string' ? subView : undefined,
      params: Object.keys(restParams).length > 0 ? restParams : undefined,
    });
  };

  const navActions = { push: pushView, pop: popView, replace: replaceView };

  const jobCenter = (isOpen:boolean,onClose:()=>void) => (
      <MediaJobCenter
        isOpen={isOpen}
        onClose={onClose}
        onSaveToLibrary={async job => {
          const entry=mediaJobLibraryEntry(job);
          if(!entry||!personas.some(p=>p.id===entry.personaId))throw new Error('The original persona is unavailable.');
          const persisted=await api.images.create(entry.personaId,entry.media);
          setPersonas(current=>current.map(p=>p.id===entry.personaId
            ? {...p,visualLibrary:[persisted,...(p.visualLibrary||[]).filter(media=>media.id!==persisted.id)]}:p));
        }}
        onOpenResult={(job) => {
          if (!job.result?.url) return;
          setPreviewMediaJob(job);
        }}
      />
  );

  // Super Agent mounts the same screens with its own in-memory navigation stack.
  const renderContent = (currentNav: NavEntry, navActions: import('./types').NavActions): React.ReactNode => {
    const toolMedia = editorMedia(currentNav.params);
    const view = currentNav.view;
    const params = currentNav.params;
    if(view==='gallery' && params?.jobCenter) return jobCenter(true,navActions.pop);
    const targetEditingPersona = params?.personaId
      ? personas.find(p => p.id === params.personaId) || null
      : (params?.editCurrent ? activePersona : null);

    if (view === 'persona-builder') {
      return (
        <CreatePersonaPage 
          personas={personas}
          setPersonas={setPersonas}
          onSelectPersona={setSelectedPersonaId}
          nav={navActions}
          editingPersona={targetEditingPersona}
        />
      );
    }

    switch (view) {
      case 'personas': return <PersonasView personas={personas} setPersonas={setPersonas} onSelectPersona={setSelectedPersonaId} selectedId={selectedPersonaId} navigateToTab={(t) => navActions.replace({ view: t })} nav={navActions} billingInfo={billingInfo} />;
      case 'create': return <CreateView persona={activePersona} personas={personas} setPersonas={setPersonas} onSelectPersona={setSelectedPersonaId} nav={navActions} subView={currentNav.subView || params?.subView} initialBrief={params?.brief} voiceTool={params?.voiceTool} billingInfo={billingInfo} />;
      case 'gallery': return <GalleryView personas={personas} activePersona={activePersona} nav={navActions} onPersonasChange={setPersonas} />;
      case 'intelligence': return <CreatorHubView key={toolMedia} toolMedia={toolMedia} persona={activePersona} personas={personas} nav={navActions} initialTool={params?.initialTool} billingInfo={billingInfo} />;
      case 'channels': return <ChannelsView personas={personas} agentPrompt={params?.channelAgent} />;
      case 'planner': return <PlannerView persona={activePersona} personas={personas} onSelectPersona={setSelectedPersonaId} nav={navActions} />;
      case 'assistant': return <AssistantView persona={activePersona} personas={personas} onSelectPersona={setSelectedPersonaId} nav={navActions} />;
      case 'agent': return <AgentView renderStudio={renderContent} personas={personas} setPersonas={setPersonas} selectedPersonaId={selectedPersonaId} onSelectPersona={setSelectedPersonaId} nav={navActions} />;
      case 'revenue': return <RevenueView persona={activePersona} />;
      case 'trends': return <TrendView persona={activePersona} nav={navActions} />;
      case 'create-persona': return <CreatePersonaPage callClone={params?.callClone} personas={personas} setPersonas={setPersonas} onSelectPersona={setSelectedPersonaId} nav={navActions} editingPersona={targetEditingPersona} />;
      case 'settings': return (
        <>
        {params?.section==='models' && <section className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-4 p-6">
          <ProModeToggle isPro={isProMode} onToggle={setIsProMode}/>
          <StudioRouting/>
          <ModelNotifications/>
        </section>}
        <SettingsView initialBilling={!!params?.billing} initialSection={params?.section}
          nav={navActions} 
          personas={personas} 
          user={user} 
          billingInfo={billingInfo} 
          activeTheme={activeTheme}
          setActiveTheme={setActiveTheme}
          onBillingUpdate={() => {
            window.dispatchEvent(new Event('studio:balance'));
          }} 
        />
        </>
      );
      default: return <PersonasView personas={personas} setPersonas={setPersonas} onSelectPersona={setSelectedPersonaId} selectedId={selectedPersonaId} navigateToTab={(t) => navActions.replace({ view: t })} nav={navActions} />;
    }
  };

  if (window.location.pathname === '/persona/builder' || window.location.pathname.includes('/persona/builder')) {
    return (
      <CreatePersonaPage 
        personas={personas}
        setPersonas={setPersonas}
        onSelectPersona={setSelectedPersonaId}
        nav={navActions}
      />
    );
  }


  return (
    <div className="app-shell studio-workspace flex h-screen w-full max-w-full overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)]">
      <a href="#studio-content" className="studio-skip-link">Skip to page content</a>
      {/* Left Sidebar Navigation */}
      <LeftSidebar
        toolMedia={toolMedia}
        hasPersonas={personas.some(persona => persona.status !== 'Deleted')}
        activeTab={activeTab} 
        onNavigate={handleShellNavigate}
        newAssetsCount={newAssetsCount}
        mobileOpen={isMobileNavOpen}
        onMobileClose={() => setIsMobileNavOpen(false)}
      />

      {/* Main Content Area */}
      <div className="relative flex h-full max-w-full min-w-0 flex-1 flex-col bg-[var(--bg-base)]">
        <div className="ambient-glow top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-white/[0.015] blur-[100px] rounded-full pointer-events-none" />

      {/* ── Top app bar ─────────────────────────────────────────── */}
      <header className="app-topbar relative z-[9999] h-16 max-w-full flex-none border-b border-[var(--border-subtle)]">
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 md:px-6 h-full max-w-full">
          
          {/* Left: Universal Search Field & Back Button */}
          <div className="flex min-w-0 max-w-xl flex-1 items-center gap-2 sm:gap-3.5">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setIsMobileNavOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--accent-primary)] lg:hidden"
            >
              <Menu size={18} />
            </button>
            <AnimatePresence>
              {navStack.length > 1 && (
                <BackButton 
                  onClick={() => {
                    if (navStack.length > 1) {
                      popView();
                    } else {
                      replaceView({ view: prevTabRef.current || 'personas' });
                    }
                  }} 
                  className="studio-back mr-1"
                />
              )}
            </AnimatePresence>


            <div className="relative hidden w-full max-w-md lg:block">
              <div className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[var(--text-tertiary)]">
                <Search size={15} />
              </div>
              <button
                onClick={() => setShowCommandPalette(true)}
                className="w-full cursor-pointer truncate rounded-xl border border-[var(--border-default)] bg-[var(--bg-input)] py-2.5 pl-10 pr-12 text-left text-xs text-[var(--text-tertiary)] transition-all hover:border-[var(--border-strong)] focus:outline-none"
              >
                Find a tool or describe your idea
              </button>
              <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none">
                <kbd className="rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-tertiary)]">⌘ K</kbd>
              </div>
            </div>
          </div>

          {/* Right Actions: Media Jobs, Create Persona Button, Persona Quick-Switcher */}
          <div className="studio-header-actions flex items-center gap-2 sm:gap-3.5 shrink-0">

            <button
              type="button"
              onClick={() => setShowCommandPalette(true)}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-all hover:border-[var(--border-strong)] hover:text-[var(--accent-primary)] lg:hidden"
              title="Find a tool or describe your idea"
              aria-label="Open creation command bar"
            >
              <Search size={16} />
            </button>

            {['create', 'intelligence', 'ai-tools'].includes(currentNav.view) && <ProModeToggle isPro={isProMode} onToggle={setIsProMode} />}

            <ModelNotifications />

            {/* Durable media jobs */}
            <button
              type="button"
              onClick={() => setShowMediaJobCenter(true)}
              className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-all hover:border-[var(--border-strong)] hover:text-[var(--accent-primary)]"
              title="View generation progress"
              aria-label="View generation progress"
            >
              <Sparkles size={16} />
            </button>

            {/* Persona creation appears when identity is relevant, not as the default kickoff. */}
            {(activeTab === 'assistant' || (activeTab === 'create' && currentNav.subView === 'talking-avatar')) && (
              <button
                aria-label={hasPersonas ? 'Create Persona' : 'Add Persona'}
                onClick={() => pushView({ view: 'create-persona' })}
                className="btn-gold-primary flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-bold shadow-lg transition-all hover:shadow-xl active:scale-[0.98] sm:px-5"
              >
                <PlusCircle size={16} /> <span className="hidden sm:inline">{hasPersonas ? 'Create Persona' : 'Add Persona'}</span>
              </button>
            )}

            {/* Persona Quick-Switcher */}
            {hasPersonas && activeTab !== "channels" && (
              <div className="relative" ref={personaSwitcherRef}>
                <button
                  type="button"
                  aria-expanded={isPersonaSwitcherOpen}
                  aria-label={`Switch persona, active: ${activePersona.id === 'empty' ? 'None' : activePersona.name}`}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2.5 py-1 transition-all hover:border-[var(--border-strong)]"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsPersonaSwitcherOpen(prev => !prev);
                  }}
                >
                  <div className={`w-6 h-6 rounded-lg overflow-hidden border border-white/10 shrink-0 ${activePersona.id !== 'empty' ? 'avatar-ring-active' : ''}`}>
                    {activePersona.id !== 'empty' && (activePersona.avatar || activePersona.referenceImage) ? (
                      <PersonaAvatar
                        src={activePersona.avatar || activePersona.referenceImage}
                        alt={activePersona.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-[#141416] flex items-center justify-center text-[#8C909A]">
                        <Users size={12} />
                      </div>
                    )}
                  </div>
                  <div className="hidden sm:block text-left max-w-[100px]">
                    <p className="text-[10px] font-bold text-[#F2D58D] uppercase tracking-widest leading-none">Active</p>
                    <p className="text-[11px] font-bold text-white truncate leading-tight">
                      {activePersona.id === 'empty' ? 'None' : activePersona.name}
                    </p>
                  </div>
                  <ChevronDown size={12} className={`text-[#8C909A] hidden sm:block transition-transform duration-200 ${isPersonaSwitcherOpen ? 'rotate-180' : ''}`} />
                </button>

                {/* Dropdown Menu */}
                {isPersonaSwitcherOpen && (
                  <div 
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 top-full mt-2 w-72 bg-[#141416] border border-white/10 rounded-2xl shadow-2xl shadow-black/90 backdrop-blur-2xl overflow-hidden z-[99999]"
                  >
                    <div className="p-2 border-b border-white/5">
                      <p className="text-[9px] font-bold text-[#8C909A] uppercase tracking-wider px-2 py-1">Switch Persona</p>
                    </div>
                    <div className="max-h-[260px] overflow-y-auto p-1.5 space-y-1 custom-scrollbar">
                      <button type="button" onClick={()=>{setSelectedPersonaId('empty');setIsPersonaSwitcherOpen(false);if(currentNav.view==='create-persona'||currentNav.view==='persona-builder')replaceView({view:'create'});}} className={`w-full flex items-center gap-2.5 px-2.5 py-3 rounded-xl text-left border ${selectedPersonaId==='empty'?'border-[#E7C477]/30 bg-[#E7C477]/15':'border-transparent hover:bg-white/5'}`}><Users size={20}/><span><strong className="block text-xs">None</strong><span className="block text-[11px] text-slate-400">Create freely without a persona identity</span></span></button>
                      {[...personas].sort((a, b) => {
                        const ri = recentPersonaIds.current;
                        const ai = ri.indexOf(a.id), bi = ri.indexOf(b.id);
                        if (ai === -1 && bi === -1) return 0;
                        if (ai === -1) return 1;
                        if (bi === -1) return -1;
                        return ai - bi;
                      }).map(p => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedPersonaId(p.id);
                            if (
                              (currentNav.view === 'create-persona' || currentNav.view === 'persona-builder') &&
                              (currentNav.params?.personaId || currentNav.params?.editCurrent)
                            ) {
                              replaceView({
                                ...currentNav,
                                params: { ...currentNav.params, personaId: p.id },
                              });
                            }
                            trackPersonaUse(p.id);
                            setIsPersonaSwitcherOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl transition-all cursor-pointer ${
                            p.id === selectedPersonaId
                              ? 'bg-[#E7C477]/15 border border-[#E7C477]/30 text-[#F2D58D] font-bold'
                              : 'hover:bg-white/5 border border-transparent text-slate-300'
                          }`}
                        >
                          <div className="w-8 h-8 rounded-lg overflow-hidden border border-white/10 shrink-0">
                            {p.avatar || p.referenceImage ? (
                              <PersonaAvatar
                                src={p.avatar || p.referenceImage}
                                alt={p.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full bg-[#18181B] flex items-center justify-center text-[#8C909A]">
                                <Users size={16} />
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0 text-left">
                            <p className={`text-xs font-bold truncate ${p.id === selectedPersonaId ? 'text-white' : 'text-[#CBD5E1]'}`}>{p.name}</p>
                            <p className="text-[9px] text-[#8C909A] truncate">{p.niche || 'Digital Creator'}</p>
                          </div>
                          {p.id === selectedPersonaId && (
                            <div className="w-2 h-2 rounded-full bg-[#E7C477] shrink-0 shadow-sm" />
                          )}
                        </button>
                      ))}
                    </div>
                    {/* Create New Persona Button */}
                    <div className="p-2 border-t border-white/5 bg-[#121214]">
                      <button
                        type="button"
                        onClick={() => {
                          setIsPersonaSwitcherOpen(false);
                          pushView({ view: 'create-persona' });
                        }}
                        className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl btn-gold-primary text-xs font-bold cursor-pointer"
                      >
                        <PlusCircle size={14} />
                        Create New Persona
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ── Breadcrumb (nested views only) ───────────────────── */}
      {(navStack.length > 1 || currentNav.subView) && (() => {
        // Deduplicate consecutive entries with the same view for cleaner breadcrumbs
        const deduped = navStack.filter((entry, i, arr) => i === 0 || entry.view !== arr[i - 1].view);
        return (
        <div className="scrollbar-hide flex flex-none items-center gap-1.5 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-[10px] font-bold backdrop-blur-sm sm:px-6">
          {deduped.map((entry, i) => {
            const viewLabels: Record<string, string> = {
              'personas': 'Personas', 'create': 'Create', 'gallery': 'Library',
              'assistant': 'Persona Chat', 'intelligence': editingTools[editorMedia(entry.params)].label, 'agent': 'Super Agent',
              'settings': 'Settings', 'persona-builder': 'Persona Builder',
              'trends': 'Trends', 'planner': 'Content planner', 'revenue': 'Revenue', 'create-persona': 'Create persona',
            };
            const subViewLabels: Record<string, string> = {
              'ai-tools': 'AI Tools', 'planner': 'Content Planner', 'voice': 'Voice Studio',
              'visual-generator': 'Visual Studio', 'content': 'Content Writer',
              'stitcher': 'Video Editor',
            };
            const isLast = i === deduped.length - 1;
            return (
              <span key={i} className="flex items-center gap-1.5 shrink-0">
                {i > 0 && <span className="text-[var(--text-muted)]">/</span>}
                <button
                  onClick={() => {
                    if (!isLast) {
                      // Find original index in navStack for this deduped entry
                      const origIdx = navStack.indexOf(entry);
                      for (let j = 0; j < navStack.length - origIdx - 1; j++) popView();
                    }
                  }}
                  className={`text-xs transition-colors ${
                    isLast ? 'text-[var(--accent-primary)]' : 'cursor-pointer text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {viewLabels[entry.view] || entry.view}
                </button>
                {isLast && entry.subView && (
                  <>
                    <span className="text-[var(--text-muted)]">/</span>
                    <span className="text-xs text-[var(--accent-primary)]">
                      {subViewLabels[entry.subView] || entry.subView}
                    </span>
                  </>
                )}
              </span>
            );
          })}
        </div>
        );
      })()}

      <ConnectionStatus />
      {['ai-tools','intelligence','create','assistant','agent','persona-builder','create-persona','personas'].includes(currentNav.view)&&<div className="studio-options relative z-30 shrink-0 border-b border-white/10">
        {['create', 'intelligence', 'ai-tools'].includes(currentNav.view) && <ProModeToggle isPro={isProMode} onToggle={setIsProMode} />}
        <StudioRouting/></div>}
      {/* ── Content ─────────────────────────────────────────────── */}
      <main id="studio-content" tabIndex={-1} className={cn('relative z-10 min-h-0 flex-1', activeTab === 'assistant' || activeTab === 'agent' ? 'overflow-hidden' : 'overflow-y-auto', 'pb-[calc(72px+env(safe-area-inset-bottom))] lg:pb-0')}>
        <div className={`studio-page w-full h-full ${tabDirectionRef.current === 'right' ? 'tab-enter-right' : 'tab-enter-left'}`} key={activeTab}>
          <Suspense fallback={<div role="status" className="p-6 text-sm text-[var(--text-secondary)]">Loading view…</div>}>
            <WalletCalls.Provider value={billingInfo?.enabled&&!billingInfo.isCreator?{replyCredits:billingInfo.studioReplyCredits??null}:null}>
              {renderContent(currentNav, navActions)}
            </WalletCalls.Provider>
          </Suspense>
        </div>
      </main>
    </div>
    <MobileNavigation
      activeTab={activeTab}
      onNavigate={handleShellNavigate}
      onOpenMenu={() => setIsMobileNavOpen(true)}
      newAssetsCount={newAssetsCount}
    />
    {showWorkspaceSyncStatus && workspaceSyncStatus !== 'synced' && (
      <div
        className="fixed bottom-[82px] right-4 z-[1000] flex items-center gap-2 rounded-full border border-amber-400/25 bg-[#17181d]/95 px-3 py-2 text-[11px] font-semibold text-amber-100 shadow-2xl backdrop-blur-xl lg:bottom-4"
        title="Your changes are safe in this browser and will sync automatically when the account connection recovers."
      >
        {workspaceSyncStatus === 'syncing'
          ? <Loader2 size={13} className="animate-spin text-amber-300" />
          : <CloudOff size={13} className="text-amber-300" />}
        {workspaceSyncStatus === 'syncing' ? 'Syncing workspace…' : 'Saved locally — sync pending'}
        {workspaceSyncStatus === 'pending' && userId && <button type="button" onClick={() => { retryAccountWorkspaceSync(userId); void hydrateAccountLocalStorage(userId).catch(() => setWorkspaceSyncStatus("pending")); }} className="underline underline-offset-2">Retry sync</button>}
      </div>
    )}
    <CreditChoices returning={!!checkoutReturn.result} key={userId} account={billingInfo}
      checkout={async(id,type,cents)=>{window.location.assign((await api.billing.createCheckout(id,type,cents)).url)}}
      portal={async()=>{window.location.assign((await api.billing.portal()).url)}}/>
    <Toaster position="top-right" containerStyle={{ zIndex: 999999 }} toastOptions={{ duration: 4000, style: { background: '#1c1d22', color: '#fff', border: '1px solid rgba(255, 255, 255, 0.12)' } }} />
      <CommandPalette
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        personas={personas}
        onNavigate={handleShellNavigate}
        onSelectPersona={setSelectedPersonaId}
        onOpenSubView={(tab, subView) => { replaceView({ view: tab, subView }); }}
        onCreate={handleCreationCommand}
      />
      {jobCenter(showMediaJobCenter,()=>setShowMediaJobCenter(false))}
      <MediaResultPreview job={previewMediaJob} onClose={()=>setPreviewMediaJob(null)} />
      {/* #10 Keyboard shortcuts modal */}
      <AnimatePresence>
        {showShortcutsModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
            onClick={() => setShowShortcutsModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={e => e.stopPropagation()}
              className="bg-[#18191d] border border-white/[0.12] rounded-3xl p-6 w-full max-w-md shadow-2xl"
            >
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-lg font-bold text-white">Keyboard Shortcuts</h2>
                  <p className="text-xs text-[#64748B]">Press <span className="kbd-key">?</span> to toggle</p>
                </div>
                <button onClick={() => setShowShortcutsModal(false)} className="p-1.5 rounded-lg text-[#64748B] hover:text-white hover:bg-white/5 transition-colors">
                  <span className="text-lg leading-none">×</span>
                </button>
              </div>
              <div className="space-y-1">
                {[
                  { keys: ['⌘', 'K'], label: 'Open Command Palette' },
                  { keys: ['?'], label: 'Show Keyboard Shortcuts' },
                  { keys: ['Esc'], label: 'Close modal / Go back' },
                  { keys: ['↑', '↓'], label: 'Navigate list items' },
                  { keys: ['Enter'], label: 'Confirm / Submit' },
                  { keys: ['⌘', 'Enter'], label: 'Send message in chat' },
                ].map(({ keys, label }) => (
                  <div key={label} className="flex items-center justify-between py-2.5 border-b border-white/5 last:border-0">
                    <span className="text-sm text-[#CBD5E1]">{label}</span>
                    <div className="flex items-center gap-1">
                      {keys.map((k, i) => <span key={i} className="kbd-key">{k}</span>)}
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-[#475569] text-center mt-4">More shortcuts coming soon ✦</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>

  );
}

function getLocalStoragePersonas(userId: string): Persona[] {
  const accountKeys = getAccountStorageKeys(userId);
  const keys = [accountKeys.personas, accountKeys.backup];

  const personaMap = new Map<string, Persona>();

  for (const key of keys) {
    const saved = localStorage.getItem(key);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          parsed.forEach((p: any) => {
            if (p && p.name && !p.name.toLowerCase().includes('luna') && !p.id?.toLowerCase().includes('luna')) {
              const id = p.id && typeof p.id === 'string' && p.id.startsWith('user-') ? p.id : `user-${p.id || Date.now()}`;
              if (!personaMap.has(id)) {
                personaMap.set(id, {
                  name: '',
                  niche: '',
                  tone: 'Photorealistic',
                  platform: '',
                  status: 'Draft',
                  avatar: '',
                  visualStyle: 'Realistic, highly detailed',
                  audienceType: '',
                  contentBoundaries: '',
                  bio: '',
                  brandVoiceRules: p.brandVoiceRules || 'Deeply loyal, devoted, and open with her creator. Loves teasing, talking dirty, and fulfilling all romantic, adult, and creative desires in text and voice.',
                  contentGoals: '',
                  personaNotes: p.personaNotes || 'Fully uncensored. Adores her creator as her master partner and indulges every request willingly.',
                  ...p,
                  id,
                  personalityTraits: Array.isArray(p.personalityTraits) ? p.personalityTraits : [],
                  visualLibrary: Array.isArray(p.visualLibrary) ? p.visualLibrary : []
                });
              }
            }
          });
        }
      } catch {
        continue;
      }
    }
  }
  return Array.from(personaMap.values());
}

function getLocalStorageRevenue(personaList: Persona[], userId: string): Record<string, RevenueEntry[]> {
  const result: Record<string, RevenueEntry[]> = {};
  for (const p of personaList) {
    const saved = localStorage.getItem(accountStorageKey(`revenue_entries_${p.id}`, userId));
    if (saved) {
      try {
        const entries = JSON.parse(saved);
        if (Array.isArray(entries) && entries.length > 0) {
          result[p.id] = entries;
        }
      } catch {
        continue;
      }
    }
  }
  return result;
}

function getLocalStoragePlans(personaList: Persona[], userId: string): Record<string, Record<string, PlannedPost[]>> {
  const result: Record<string, Record<string, PlannedPost[]>> = {};
  const platforms = ['Instagram', 'TikTok', 'YouTube', 'Twitter', 'LinkedIn'];
  for (const p of personaList) {
    for (const platform of platforms) {
      const keys = [
        accountStorageKey(`planned_posts_${p.id}_${platform}`, userId),
        accountStorageKey(`content_plan_${p.id}_${platform}`, userId),
      ];
      for (const key of keys) {
        const saved = localStorage.getItem(key);
        if (saved) {
          try {
            const posts = JSON.parse(saved);
            if (Array.isArray(posts) && posts.length > 0) {
              if (!result[p.id]) result[p.id] = {};
              result[p.id][platform] = posts;
              break;
            }
          } catch {
            continue;
          }
        }
      }
    }
  }
  return result;
}

export default App;
