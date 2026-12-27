import {calendarFile,localDay,postTime,suggestedSlot} from '../utils/postCalendar';
import { authFetch } from '../services/imageService';
import { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  ChevronDown,
  CheckCircle2,
  Calendar,
  Target,
  Zap,
  Clock,
  BarChart3,
  Layers,
  Send,
  FileText,
  RotateCcw,
  Download,
  Plus,
  MoreHorizontal,
  ChevronRight,
  TrendingUp,
  MessageSquare,
  ShoppingBag,
  Award,
  Video,
  Image as ImageIcon,
  BookOpen,
  Loader2,
  Copy,
  ChevronUp,
  UserRound,
  Globe,
  Settings,
  EyeOff,
  Check,
  ExternalLink,
  CalendarDays,
  Trash2,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Persona, PlannedPost, NavActions } from '../types';
import { api, type SocialChannelAnalysisResponse, type SocialPlatform } from '../services/apiService';
import { accountLocalStorage } from '../utils/accountStorage';
import toast from 'react-hot-toast';

interface PlannerViewProps {
  persona: Persona;
  personas: Persona[];
  onSelectPersona: (id: string) => void;
  nav: NavActions;
}

type GoalType = 'Grow followers' | 'Boost engagement' | 'Promote offer' | 'Build authority' | 'Drive DMs';
type FrequencyType = '1 post/day' | '2 posts/day' | '3 posts/week' | 'Custom';
type PlannerScheduleStatus = 'Draft' | 'Scheduled' | 'Ready' | 'Published';
type PlannerSchedule = { status: PlannerScheduleStatus; date?: string; time?: string; caption?: string };
type PlannerImportedAsset = {
  url: string;
  title: string;
  platform: string;
  kind: 'video' | 'image';
  createdAt: string;
};

const PUBLIC_SOCIAL_CHANNELS: Array<{ label: 'Instagram' | 'TikTok'; platform: SocialPlatform }> = [
  { label: 'Instagram', platform: 'instagram' },
  { label: 'TikTok', platform: 'tiktok' },
];

const formatMetric = (value: number | null | undefined) => {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
};

const GOALS: GoalType[] = ['Grow followers', 'Boost engagement', 'Promote offer', 'Build authority', 'Drive DMs'];
const FREQUENCIES: FrequencyType[] = ['1 post/day', '2 posts/day', '3 posts/week', 'Custom'];

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// Posting window suggestions per platform
const POSTING_WINDOWS: Record<string, string> = {
  Instagram: '6:00 PM — 9:00 PM',
  TikTok: '7:00 PM — 11:00 PM',
  YouTube: '2:00 PM — 4:00 PM',
  'Twitter/X': '8:00 AM — 10:00 AM',
  Threads: '9:00 AM — 11:00 AM',
  OnlyFans: '8:00 PM — 11:00 PM',
};

// Content mix by platform
const CONTENT_MIX: Record<string, { reels: number; stories: number }> = {
  Instagram: { reels: 4, stories: 3 },
  TikTok: { reels: 6, stories: 1 },
  YouTube: { reels: 2, stories: 0 },
  'Twitter/X': { reels: 2, stories: 5 },
  Threads: { reels: 1, stories: 6 },
  OnlyFans: { reels: 5, stories: 2 },
};

const PREVIEW_IMAGES = [
  'https://images.unsplash.com/photo-1511512578047-dfb367046420',
  'https://images.unsplash.com/photo-1542751371-adc38448a05e',
  'https://images.unsplash.com/photo-1550745165-9bc0b252726f',
  'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe',
  'https://images.unsplash.com/photo-1601987177651-8edfe6c20009',
  'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5',
  'https://images.unsplash.com/photo-1563089145-599997674d42',
];

import ViralPredictorModal from '../components/ViralPredictorModal';
import { Flame } from 'lucide-react';

export default function PlannerView({ persona, personas, onSelectPersona, nav }: PlannerViewProps) {
  const [plan, setPlan] = useState<(PlannedPost & { id: string })[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [platform, setPlatform] = useState(persona.platform);
  const [goal, setGoal] = useState<GoalType>('Grow followers');
  const [frequency, setFrequency] = useState<FrequencyType>('1 post/day');
  const [activeStrategyTweaks, setActiveStrategyTweaks] = useState<string[]>([]);
  const [batchContent, setBatchContent] = useState<Record<string, { caption: string; imagePrompt: string; videoScript: string }>>({});
  const [batchLoading, setBatchLoading] = useState(false);
  const [draftPostIds, setDraftPostIds] = useState<Set<string>>(new Set());
  const [expandedCard, setExpandedCard] = useState<string | null>(null);

  // ── Viral Predictor Modal State ──
  const [viralModalOpen, setViralModalOpen] = useState(false);
  const [viralTargetPrompt, setViralTargetPrompt] = useState('');
  const [viralTargetCaption, setViralTargetCaption] = useState('');
  const [viralTargetPostId, setViralTargetPostId] = useState<string | null>(null);

  const handleOpenViralPredictor = (postId?: string, promptText?: string, captionText?: string) => {
    setViralTargetPostId(postId || null);
    setViralTargetPrompt(promptText || persona.visualStyle || '');
    setViralTargetCaption(captionText || '');
    setViralModalOpen(true);
  };

  const handleApplyEnhancedCaption = (newCaption: string) => {
    if (viralTargetPostId) {
      setPlan(prev => prev.map(item => item.id === viralTargetPostId ? { ...item, caption: newCaption } : item));
    }
  };

  // ── Tab State ──
  const [activeTab, setActiveTab] = useState<'roadmap' | 'feed'>('roadmap');

  // ── Public channel intelligence ──
  const [socialHandles, setSocialHandles] = useState<Record<SocialPlatform, string>>(() => {
    try {
      const saved = accountLocalStorage.getItem(`planner_social_handles_${persona.id}`);
      return saved ? JSON.parse(saved) : { instagram: '', tiktok: '' };
    } catch {
      return { instagram: '', tiktok: '' };
    }
  });
  const [channelAnalytics, setChannelAnalytics] = useState<Partial<Record<SocialPlatform, SocialChannelAnalysisResponse>>>({});
  const [channelAnalyticsLoading, setChannelAnalyticsLoading] = useState<Partial<Record<SocialPlatform, boolean>>>({});
  const [channelAnalyticsError, setChannelAnalyticsError] = useState<Partial<Record<SocialPlatform, string>>>({});
  const [importedAsset, setImportedAsset] = useState<PlannerImportedAsset | null>(null);

  useEffect(() => {
    try {
      const saved = accountLocalStorage.getItem(`planner_social_handles_${persona.id}`);
      setSocialHandles(saved ? JSON.parse(saved) : { instagram: '', tiktok: '' });
    } catch {
      setSocialHandles({ instagram: '', tiktok: '' });
    }
    setChannelAnalytics({});
    setChannelAnalyticsError({});
    try {
      const savedAsset = accountLocalStorage.getItem(`planner_pending_asset_${persona.id}`);
      setImportedAsset(savedAsset ? JSON.parse(savedAsset) : null);
    } catch {
      setImportedAsset(null);
    }
  }, [persona.id]);

  useEffect(() => {
    accountLocalStorage.setItem(`planner_social_handles_${persona.id}`, JSON.stringify(socialHandles));
  }, [socialHandles, persona.id]);

  const loadChannelAnalytics = async (socialPlatform: SocialPlatform, refresh = false) => {
    const handle = socialHandles[socialPlatform].trim().replace(/^@/, '');
    if (!handle) {
      setChannelAnalyticsError(prev => ({ ...prev, [socialPlatform]: 'Enter a public handle first.' }));
      return;
    }

    setChannelAnalyticsLoading(prev => ({ ...prev, [socialPlatform]: true }));
    setChannelAnalyticsError(prev => ({ ...prev, [socialPlatform]: '' }));
    try {
      const analysis = await api.social.getChannelAnalysis({ platform: socialPlatform, handle, refresh });
      setChannelAnalytics(prev => ({ ...prev, [socialPlatform]: analysis }));
    } catch (error) {
      setChannelAnalyticsError(prev => ({
        ...prev,
        [socialPlatform]: error instanceof Error ? error.message : 'Could not load public channel data.',
      }));
    } finally {
      setChannelAnalyticsLoading(prev => ({ ...prev, [socialPlatform]: false }));
    }
  };

  // ── Post Scheduling State ──
  // Key format: `${platform}_day_${post.day}`
  const [schedules, setSchedules] = useState<Record<string, PlannerSchedule>>(() => {
    try {
      const saved = accountLocalStorage.getItem(`planner_schedules_${persona.id}`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const schedulesPersonaRef = useRef(persona.id);
  const skipNextScheduleSaveRef = useRef(false);

  useEffect(() => {
    skipNextScheduleSaveRef.current = true;
    schedulesPersonaRef.current = persona.id;
    try {
      const saved = accountLocalStorage.getItem(`planner_schedules_${persona.id}`);
      setSchedules(saved ? JSON.parse(saved) : {});
    } catch {
      setSchedules({});
    }
  }, [persona.id]);

  // Save schedules when they change
  useEffect(() => {
    if (skipNextScheduleSaveRef.current) {
      skipNextScheduleSaveRef.current = false;
      return;
    }
    if (schedulesPersonaRef.current !== persona.id) return;
    accountLocalStorage.setItem(`planner_schedules_${persona.id}`, JSON.stringify(schedules));
  }, [schedules, persona.id]);

  // ── Scheduling Modal State ──
  const [schedulingPost, setSchedulingPost] = useState<(PlannedPost & { id: string }) | null>(null);
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [scheduleCaption, setScheduleCaption] = useState('');

  useEffect(() => {
    setPlatform(persona.platform);
  }, [persona.id]);

  useEffect(() => {
    let active=true;
    setIsLoading(true);
    setPlan([]);
    setSchedulingPost(null);
    setBatchContent({});
    setExpandedCard(null);
    api.plannedPosts.get(persona.id,platform).then(posts=>{
      if(!active || !posts?.length)return;
      const rows=posts.map(p=>({...p,id:JSON.stringify([persona.id,platform,p.day,p.hook])}));
      setPlan(rows);
      try {
        const saved=JSON.parse(accountLocalStorage.getItem('planner_drafts_'+JSON.stringify([persona.id,platform]))||'{}');
        setBatchContent(Object.fromEntries(rows.filter(p=>saved?.[p.id]?.caption).map(p=>[p.id,saved[p.id]])));
      } catch { toast.error('Saved drafts could not be read.'); }
    }).catch(()=>{if(active) toast.error('Could not load the weekly plan.');})
      .finally(()=>{if(active)setIsLoading(false);});
    return ()=>{active=false;};
  }, [persona.id, platform]);

  const draftsKey='planner_drafts_'+JSON.stringify([persona.id,platform]);
  const clearPlanExtras=()=>{
    accountLocalStorage.removeItem(draftsKey);
    setSchedules(prev=>Object.fromEntries(Object.entries(prev).filter(([key])=>!key.startsWith(platform+'_day_'))));
    setBatchContent({});
    setSchedulingPost(null);
  };

  const handleGenerate = async (tweaks: string[] = activeStrategyTweaks) => {
    if (plan.length > 0 && !window.confirm("Replace this plan with new ideas? Your current edits, scheduled entries and generated captions will be replaced only after the new plan is saved. Choose Cancel to keep them.")) return;
    setIsLoading(true);
    try {
      const tweakNote = tweaks.length > 0 ? ` Strategy tweaks to apply: ${tweaks.join(', ')}.` : '';
      const prompt = `You are a social media strategist. Create a 7-day content plan for an AI influencer persona.

Persona: ${persona.name}
Niche: ${persona.niche}
Tone: ${persona.tone}
Platform: ${platform}
Goal: ${goal}
Posting Frequency: ${frequency}${tweakNote}

Return ONLY a JSON array of exactly 7 objects (no markdown, no explanation), each with:
- day: number (1-7)
- type: string (e.g. "Reel", "Carousel", "Story", "Static Post", "Live")
- hook: string (attention-grabbing opening line, max 15 words)
- angle: string (content theme/angle, 1 sentence)
- cta: string (call to action, max 10 words)

Make hooks punchy, specific to the persona's voice and niche. Vary content types across the 7 days.`;

      const res = await authFetch('/api/planner-draft', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({kind:'week',prompt}),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
      const parsed: PlannedPost[] = data;
      const generated = parsed.slice(0, 7).map((p, i) => ({ ...p, day: i + 1, id: JSON.stringify([persona.id,platform,i+1,p.hook]) }));
      await api.plannedPosts.save(persona.id, platform, generated.map(({ day, type, hook, angle, cta }) => ({ day, type, hook, angle, cta })));
      setPlan(generated);
      clearPlanExtras();
      toast.success('New weekly plan saved');
    } catch (err: any) {
      console.error('[Planner] Generate error:', err);
      toast.error('Could not save a new plan. Your existing plan is unchanged.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm('Clear this weekly plan, calendar entries and generated captions? Choose Cancel to keep your work.')) return;
    setIsLoading(true);
    try {
      await api.plannedPosts.save(persona.id, platform, []);
      setPlan([]);
      clearPlanExtras();
      setActiveStrategyTweaks([]);
      toast.success('Plan cleared');
    } catch {
      toast.error('Could not clear the plan. Your work is unchanged.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleStrategyTweak = (label: string) => {
    setActiveStrategyTweaks(prev => {
      const next = prev.includes(label) ? prev.filter(t => t !== label) : [...prev, label];
      // Apply changed strategy only when the user requests regeneration.
      return next;
    });
  };

  const handleBatchGenerate = async () => {
    const targets = plan.filter(post => draftPostIds.has(post.id));
    if (!targets.length || batchLoading) return;
    if (!window.confirm(`Draft captions and prompts for ${targets.length} selected posts? This uses the configured text API; images and videos are not rendered.`)) return;
    setBatchLoading(true);
    try {
      const content: Record<string, { caption: string; imagePrompt: string; videoScript: string }> = {};

      const drafts = await Promise.allSettled(targets.map(async (post) => {
        const prompt = `You are writing content for an AI influencer persona named ${persona.name} (${persona.niche}, tone: ${persona.tone}).

Create content for this ${platform} post:
- Type: ${post.type}
- Hook: "${post.hook}"
- Theme: ${post.angle}
- CTA: ${post.cta}

Return ONLY valid JSON (no markdown) with exactly these keys:
{
  "caption": "<150-word ${platform} caption in ${persona.name}'s voice, with relevant hashtags>",
  "imagePrompt": "<detailed Stable Diffusion image generation prompt for a photo to accompany this post>",
  "videoScript": "<30-second video script with [SCENE] markers and spoken text>"
}`;

        const res = await authFetch('/api/planner-draft', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({kind:'post',prompt}),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        content[post.id] = data;
      }));

      const merged={...batchContent,...content};
      setBatchContent(merged);
      setDraftPostIds(new Set(targets.filter(post=>!content[post.id]).map(post=>post.id)));
      accountLocalStorage.setItem(draftsKey,JSON.stringify(merged));
      if(drafts.some(d=>d.status==="rejected")) toast.error(`Saved ${Object.keys(content).length} of ${targets.length} drafts. Retry unfinished posts.`);
      else toast.success(`Drafted captions and prompts for ${targets.length} selected posts.`);
    } catch (err: any) {
      toast.error('Batch generation failed');
    } finally {
      setBatchLoading(false);
    }
  };

  const handleExportPlan = () => {
    if (plan.length === 0) return;
    let text = `# ${persona.name} — ${platform} Content Plan\n`;
    text += `Goal: ${goal} | Frequency: ${frequency}\n\n`;
    plan.forEach((post, i) => {
      text += `## Day ${post.day} — ${DAYS[i]} — ${post.type}\n`;
      text += `Hook: ${post.hook}\n`;
      text += `Angle: ${post.angle}\n`;
      text += `CTA: ${post.cta}\n`;
      const bc = batchContent[post.id];
      const saved=schedules[platform+'_day_'+post.day];
      if(saved) text+= [saved.status,saved.date,saved.time].filter(Boolean).join(' ')+'\n';
      if (bc) {
        text += `\nCaption:\n${saved?.caption ?? bc.caption}\n`;
        text += `\nImage Prompt:\n${bc.imagePrompt}\n`;
        text += `\nVideo Script:\n${bc.videoScript}\n`;
      }
      text += '\n---\n\n';
    });
    const blob = new Blob([text], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${persona.name.replace(/\s+/g, '_')}_content_plan.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast.success('Plan exported!');
  };

  const handleConfirmSchedule = () => {
    if(!(postTime(scheduleDate,scheduleTime)>Date.now())) return toast.error('Choose a future date and time.');
    if(!scheduleCaption.trim())return toast.error('Add a caption first.');
    if (!schedulingPost) return;
    const scheduleKey = `${platform}_day_${schedulingPost.day}`;
    setSchedules(prev => ({
      ...prev,
      [scheduleKey]: {
        status: 'Scheduled',
        date: scheduleDate,
        time: scheduleTime,
        caption: scheduleCaption
      }
    }));
    setSchedulingPost(null);
    toast.success('Saved to your content calendar.');
  };

  const handleSaveReady = () => {
    if (!schedulingPost) return;
    const scheduleKey = `${platform}_day_${schedulingPost.day}`;
    setSchedules(prev => ({
      ...prev,
      [scheduleKey]: {
        status: 'Ready',
        caption: scheduleCaption,
      }
    }));
    setSchedulingPost(null);
    toast(`Official ${platform} authorization is required for direct publishing. Saved as ready to publish.`, { icon: '🔒' });
  };

  const getContentTypeIcon = (type: string) => {
    const t = type.toLowerCase();
    if (t.includes('reel') || t.includes('video') || t.includes('short')) return <Video size={12} />;
    if (t.includes('carousel')) return <Layers size={12} />;
    if (t.includes('story')) return <Zap size={12} />;
    if (t.includes('caption')) return <FileText size={12} />;
    return <ImageIcon size={12} />;
  };

  const getGoalIcon = (g: GoalType) => {
    switch (g) {
      case 'Grow followers': return <TrendingUp size={14} />;
      case 'Boost engagement': return <Zap size={14} />;
      case 'Promote offer': return <ShoppingBag size={14} />;
      case 'Build authority': return <Award size={14} />;
      case 'Drive DMs': return <MessageSquare size={14} />;
      default: return <Target size={14} />;
    }
  };

  return (
    <div className="min-h-full pr-2 pb-8 p-6 max-w-[1600px] mx-auto w-full select-none">
      {/* ── HEADER ── */}
      <header className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E7C477]/10 pb-4">
        <div>
          <h1 className="text-3xl md:text-4xl font-serif text-[#F5F1E8] tracking-tight flex items-center gap-3">
            Content Planner

          </h1>
          <p className="text-xs md:text-sm text-[#8C909A] mt-1 font-sans">
            Choose a persona, collect post ideas, and organize your publishing calendar.
          </p>
        </div>

        <div className="flex items-center gap-3 bg-[var(--bg-elevated)]/40 p-2 rounded-2xl border border-[var(--border-subtle)] backdrop-blur-md">
          <div className="flex items-center gap-3 px-3">
            <div className="relative">
              {persona.avatar ? (
                <img
                  src={persona.avatar}
                  className="w-10 h-10 rounded-xl object-cover ring-2 ring-amber-500/20"
                  alt="Persona"
                />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[var(--text-muted)] ring-2 ring-amber-500/20">
                  <UserRound className="w-5 h-5" />
                </div>
              )}
              <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-amber-500 rounded-full border-2 border-[#161618] flex items-center justify-center">
                <CheckCircle2 className="w-2.5 h-2.5 text-white" />
              </div>
            </div>
            <div>
              <p className="text-[10px] font-black text-amber-500 uppercase tracking-widest leading-none mb-1">Active Persona</p>
              <h3 className="text-sm font-bold text-white leading-none">{persona.name}</h3>
            </div>
          </div>

        </div>
      </header>

      {/* Secondary analytics stay available without displacing the planning workflow. */}
      <details className="premium-card group relative mb-6 overflow-hidden rounded-2xl">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gold-primary)]">
          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-[var(--gold-primary)]">
              <BarChart3 size={13} /> Public Channel Intelligence
            </h3>
            <p className="mt-1 text-[10px] text-[var(--text-muted)]">Optional public Instagram and TikTok analysis</p>
          </div>
          <ChevronDown size={16} className="text-[var(--text-muted)] transition-transform group-open:rotate-180" />
        </summary>
        <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse at top right, rgba(217,182,103,0.06) 0%, transparent 60%)' }} />
        <div className="relative z-10 space-y-4 border-t border-white/[0.06] p-5 pt-4">
          <p className="text-[10px] text-[var(--text-muted)]">
            Analyze real public Instagram and TikTok performance. This does not authorize direct publishing or private account insights.
          </p>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {PUBLIC_SOCIAL_CHANNELS.map(({ label, platform: socialPlatform }) => {
              const analysis = channelAnalytics[socialPlatform];
              const loading = channelAnalyticsLoading[socialPlatform];
              const error = channelAnalyticsError[socialPlatform];
              return (
                <div key={socialPlatform} className="rounded-2xl border border-white/10 bg-black/20 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="flex-1">
                      <label className="text-[9px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">{label} public handle</label>
                      <div className="mt-1 flex items-center rounded-xl border border-white/10 bg-black/30 px-3 focus-within:border-[var(--gold-border-active)]">
                        <span className="text-[var(--text-muted)] text-xs">@</span>
                        <input
                          value={socialHandles[socialPlatform]}
                          onChange={event => setSocialHandles(prev => ({ ...prev, [socialPlatform]: event.target.value }))}
                          onKeyDown={event => {
                            if (event.key === 'Enter') void loadChannelAnalytics(socialPlatform, Boolean(analysis));
                          }}
                          placeholder={`${label.toLowerCase()} handle`}
                          className="w-full bg-transparent px-1.5 py-2.5 text-xs text-white outline-none placeholder:text-[var(--text-muted)]"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadChannelAnalytics(socialPlatform, Boolean(analysis))}
                      disabled={loading}
                      className="sm:self-end px-4 py-2.5 rounded-xl border border-[var(--gold-border-active)] bg-[var(--gold-bg-subtle)] text-[var(--gold-primary)] text-[10px] font-black uppercase tracking-wider hover:bg-[var(--gold-bg-hover)] disabled:opacity-50"
                    >
                      {loading ? <Loader2 size={13} className="animate-spin" /> : analysis ? 'Refresh' : 'Analyze'}
                    </button>
                  </div>

                  {error && <p className="text-[10px] text-rose-400">{error}</p>}

                  {analysis && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[
                          ['Posts', analysis.postsAnalyzed],
                          ['Avg views', analysis.averageViews],
                          ['Avg likes', analysis.averageLikes],
                          ['Engagement', analysis.averageEngagementRate === null ? null : `${analysis.averageEngagementRate.toFixed(2)}%`],
                        ].map(([metricLabel, value]) => (
                          <div key={metricLabel as string} className="rounded-xl border border-white/5 bg-white/[0.03] p-2.5">
                            <span className="block text-[8px] uppercase tracking-widest text-[var(--text-muted)]">{metricLabel}</span>
                            <strong className="mt-1 block text-sm text-white">{typeof value === 'string' ? value : formatMetric(value as number | null)}</strong>
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[9px] text-[var(--text-muted)]">
                        <span>{analysis.cached ? 'Cached public data' : 'Live public data'} · {new Date(analysis.collectedAt).toLocaleString()}</span>
                        <a href={analysis.profileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--gold-primary)] hover:text-white">
                          Open profile <ExternalLink size={10} />
                        </a>
                      </div>
                      {analysis.insights[0] && <p className="text-[10px] leading-relaxed text-[var(--text-secondary)]">{analysis.insights[0]}</p>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5 text-[9px] leading-relaxed text-[var(--text-muted)]">
            <Globe size={13} className="mt-0.5 shrink-0 text-[var(--gold-primary)]" />
            <span>YouTube, X, Threads, OnlyFans, and direct posting remain manual until their official APIs are authorized. Planner will never claim a post is live without platform confirmation.</span>
          </div>
        </div>
      </details>

      {importedAsset && (
        <section className="premium-card p-5 rounded-2xl mb-6">
          <div className="flex flex-col md:flex-row gap-4 md:items-center">
            <div className="w-full md:w-44 aspect-video overflow-hidden rounded-xl border border-white/10 bg-black/30">
              {importedAsset.kind === 'video' ? (
                <video src={importedAsset.url} controls className="h-full w-full object-cover" />
              ) : (
                <img src={importedAsset.url} alt={importedAsset.title} className="h-full w-full object-cover" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[9px] font-black uppercase tracking-widest text-[var(--gold-primary)]">Imported Planner Draft</span>
              <h3 className="mt-1 truncate text-sm font-bold text-white">{importedAsset.title}</h3>
              <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                From {importedAsset.platform} · saved {new Date(importedAsset.createdAt).toLocaleString()}
              </p>
              <p className="mt-2 text-[10px] text-[var(--text-secondary)]">Draft only · not published</p>
            </div>
            <button
              type="button"
              onClick={() => {
                accountLocalStorage.removeItem(`planner_pending_asset_${persona.id}`);
                setImportedAsset(null);
                toast.success('Planner draft cleared.');
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/20 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-rose-300 hover:bg-rose-500/10"
            >
              <Trash2 size={12} /> Clear
            </button>
          </div>
        </section>
      )}

      {/* ── SETUP ROW ── */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <div className="premium-card p-4 rounded-2xl relative group">
          <label className="text-[9px] uppercase font-black text-[var(--text-muted)] mb-2 block tracking-widest flex items-center gap-1.5">
            <Target size={10} className="text-amber-500" /> Goal
          </label>
          <div className="relative">
            <select
              value={goal}
              onChange={e => setGoal(e.target.value as GoalType)}
              className="w-full bg-transparent text-sm font-bold text-white outline-none appearance-none pr-8 cursor-pointer relative z-10"
            >
              {GOALS.map(g => (
                <option key={g} value={g} className="bg-[#161618]">{g}</option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-0 top-1/2 -translate-y-1/2 text-[var(--text-muted)] group-hover:text-amber-400 transition-colors pointer-events-none" />
          </div>
        </div>

        <div className="premium-card p-4 rounded-2xl relative group">
          <label className="text-[9px] uppercase font-black text-[var(--text-muted)] mb-2 block tracking-widest flex items-center gap-1.5">
            <Clock size={10} className="text-amber-500" /> Frequency
          </label>
          <div className="relative">
            <select
              value={frequency}
              onChange={e => setFrequency(e.target.value as FrequencyType)}
              className="w-full bg-transparent text-sm font-bold text-white outline-none appearance-none pr-8 cursor-pointer relative z-10"
            >
              {FREQUENCIES.map(f => (
                <option key={f} value={f} className="bg-[#161618]">{f}</option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-0 top-1/2 -translate-y-1/2 text-[var(--text-muted)] group-hover:text-amber-400 transition-colors pointer-events-none" />
          </div>
        </div>

        <div className="premium-card p-4 rounded-2xl relative group">
          <label className="text-[9px] uppercase font-black text-[var(--text-muted)] mb-2 block tracking-widest flex items-center gap-1.5">
            <Zap size={10} className="text-amber-500" /> Platform
          </label>
          <div className="relative">
            <select
              value={platform}
              onChange={e => setPlatform(e.target.value)}
              className="w-full bg-transparent text-sm font-bold text-white outline-none appearance-none pr-8 cursor-pointer relative z-10"
            >
              {['Instagram', 'TikTok', 'YouTube', 'Twitter/X', 'Threads', 'OnlyFans'].map(p => (
                <option key={p} value={p} className="bg-[#161618]">{p}</option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-0 top-1/2 -translate-y-1/2 text-[var(--text-muted)] group-hover:text-amber-400 transition-colors pointer-events-none" />
          </div>
        </div>

        <div className="premium-card p-4 rounded-2xl relative group">
          <label className="text-[9px] uppercase font-black text-[var(--text-muted)] mb-2 block tracking-widest flex items-center gap-1.5">
            <BarChart3 size={10} className="text-emerald-500" /> Strategy
          </label>
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white">Aggressive</span>
            <div className="flex gap-1">
              {[1, 2, 3].map(i => (
                <div key={i} className={`w-3 h-1 rounded-full ${i <= 2 ? 'bg-emerald-500' : 'bg-emerald-500/20'}`} />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8 items-start">
        {/* ── MAIN CALENDAR ── */}
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-400 border border-amber-500/20">
                <Calendar size={20} />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight">Weekly Roadmap</h2>
                <p className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-widest">7 Days · {frequency}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
              {/* Tab Toggles */}
              <div className="flex bg-[var(--bg-surface)] p-1 rounded-xl border border-[var(--border-subtle)] relative">
                {(['roadmap', 'feed'] as const).map(tabKey => (
                  <button
                    key={tabKey}
                    onClick={() => setActiveTab(tabKey)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all relative z-10 cursor-pointer ${
                      activeTab === tabKey ? 'text-[#19160f] bg-[#E7C477]' : 'text-[var(--text-muted)] hover:text-white'
                    }`}
                  >
                    {tabKey === 'roadmap' ? 'Roadmap View' : 'Feed Preview'}
                  </button>
                ))}
              </div>

              {plan.length > 0 && (
                <div className="flex gap-2">
                  <button disabled={isLoading || batchLoading} onClick={handleReset} className="px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer">
                    Reset
                  </button>
                  <button onClick={handleExportPlan} className="px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-[var(--bg-elevated)] text-white hover:bg-[var(--bg-overlay)] border border-white/5 transition-colors flex items-center gap-1.5 cursor-pointer">
                    <Download size={12} /> Export
                  </button>
                </div>
              )}
            </div>
          </div>

          {activeTab === 'roadmap' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
              {isLoading ? (
                Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="premium-card rounded-3xl p-5 h-[240px] flex flex-col justify-center items-center gap-4 animate-pulse bg-white/[0.02]">
                    <div className="w-12 h-12 rounded-2xl bg-white/5" />
                    <div className="space-y-2 w-full">
                      <div className="h-3 bg-white/5 rounded w-2/3 mx-auto" />
                      <div className="h-2 bg-white/5 rounded w-1/2 mx-auto" />
                    </div>
                  </div>
                ))
              ) : plan.length === 0 ? (
                // PLACEHOLDERS
                DAYS.map((day, i) => (
                  <div key={day} className="premium-card rounded-3xl p-5 min-h-[240px] flex flex-col border-dashed border-[var(--border-default)] group relative overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

                    <div className="flex justify-between items-start mb-4 relative z-10">
                      <div>
                        <span className="text-[9px] font-black text-amber-500/50 uppercase tracking-[0.2em]">{day}</span>
                        <div className="h-4 w-16 bg-white/5 rounded mt-1" />
                      </div>
                      <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-white/10">
                        <ImageIcon size={14} />
                      </div>
                    </div>

                    <div className="space-y-2 flex-1 relative z-10">
                      <div className="h-3 bg-white/5 rounded w-full" />
                      <div className="h-3 bg-white/5 rounded w-4/5" />
                      <div className="h-2 bg-white/5 rounded w-1/2 mt-4" />
                    </div>

                    <div className="mt-4 pt-4 border-t border-white/5 flex items-center justify-between relative z-10">
                      <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-full bg-white/10" />
                        <span className="text-[9px] font-bold text-white/20 uppercase">Pending</span>
                      </div>
                      <div className="w-6 h-6 rounded-full bg-white/5 flex items-center justify-center text-white/10">
                        <Plus size={12} />
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                // GENERATED PLAN
                plan.map((post, i) => {
                  const scheduleKey = `${platform}_day_${post.day}`;
                  const sched = schedules[scheduleKey];
                  return (
                    <motion.div
                      key={post.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="premium-card rounded-3xl p-5 min-h-[240px] flex flex-col group hover:border-amber-500/50 hover:shadow-2xl hover:shadow-zinc-500/5 transition-all relative overflow-hidden cursor-pointer"
                    >
                      {/* Thumbnail / Gradient Background */}
                      <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-amber-500/10 to-transparent opacity-40 group-hover:opacity-70 transition-opacity pointer-events-none" />

                      <div className="flex justify-between items-start mb-4 relative z-10">
                        <div>
                          <span className="text-[9px] font-black text-amber-500 uppercase tracking-[0.2em]">{DAYS[i]}</span>
                          <div className="flex items-center gap-2 mt-1">
                            <div className="px-2 py-0.5 rounded-md bg-white/10 border border-white/10 flex items-center gap-1">
                              {getContentTypeIcon(post.type)}
                              <span className="text-[9px] font-black text-white uppercase">{post.type}</span>
                            </div>
                          </div>
                        </div>
                        <button className="p-1.5 rounded-lg hover:bg-white/5 text-[var(--text-tertiary)] hover:text-white transition-colors">
                          <MoreHorizontal size={14} />
                        </button>
                      </div>

                      <div className="flex-1 relative z-10">
                        <h4 className="text-sm font-bold text-white leading-snug group-hover:text-amber-100 transition-colors">
                          “{post.hook}”
                        </h4>
                        <p className="text-[10px] text-[var(--text-tertiary)] mt-3 leading-relaxed line-clamp-2">
                          <span className="text-amber-500/80 font-bold uppercase tracking-widest text-[8px] mr-1">Theme:</span>
                          {post.angle}
                        </p>
                      </div>

                      <div className="mt-4 pt-4 border-t border-white/5 flex items-center justify-between relative z-10">
                        <div className="flex items-center gap-1.5">
                          {sched?.status === 'Published' ? (
                            <>
                              <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] animate-pulse" />
                              <span className="text-[9px] font-black uppercase tracking-widest text-emerald-400">Published</span>
                            </>
                          ) : sched?.status === 'Scheduled' ? (
                            <>
                              <div className="w-2 h-2 rounded-full bg-[var(--gold-primary)] shadow-[0_0_8px_rgba(217,182,103,0.5)] animate-pulse" />
                              <span className="text-[9px] font-black uppercase tracking-widest text-[var(--gold-primary)]">Scheduled ({sched.date} · {sched.time})</span>
                            </>
                          ) : sched?.status === 'Ready' ? (
                            <>
                              <div className="w-2 h-2 rounded-full bg-amber-400" />
                              <span className="text-[9px] font-black uppercase tracking-widest text-amber-300">Ready · manual publish</span>
                            </>
                          ) : (
                            <>
                              <div className={`w-2 h-2 rounded-full ${batchContent[post.id] ? 'bg-amber-500 shadow-[0_0_8px_rgba(231,196,119,0.5)]' : 'bg-white/20'}`} />
                              <span className={`text-[9px] font-bold uppercase tracking-widest ${batchContent[post.id] ? 'text-amber-400' : 'text-[var(--text-muted)]'}`}>
                                {batchContent[post.id] ? 'Content Ready' : 'Pending'}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenViralPredictor(post.id, post.angle, batchContent[post.id]?.caption || post.hook);
                            }}
                            className="px-2 py-0.5 rounded bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold flex items-center gap-1 transition-all"
                          >
                            <Flame size={11} /> Viral Reach
                          </button>
                          <button
                            onClick={() => setExpandedCard(expandedCard === post.id ? null : post.id)}
                            className="flex items-center gap-1 text-[var(--text-muted)] group-hover:text-amber-400 transition-colors"
                          >
                            <span className="text-[10px] font-bold">{expandedCard === post.id ? 'Collapse' : 'View'}</span>
                            {expandedCard === post.id ? <ChevronUp size={12} /> : <ChevronRight size={12} />}
                          </button>
                        </div>
                      </div>

                      {sched?.status==='Scheduled' && sched.date && sched.time && (
                        <button type="button" className="mt-3 text-xs underline" onClick={()=>{
                          const when=postTime(sched.date!,sched.time!);
                          if(!(when>Date.now()))return toast.error('Reschedule this post for a future time.');
                          const file=calendarFile(when,persona.name+' · '+platform,sched.caption||post.hook);
                          const a=document.createElement('a');
                          a.href=URL.createObjectURL(new Blob([file],{type:'text/calendar;charset=utf-8'}));
                          a.download='post-day-'+post.day+'.ics';a.click();
                          setTimeout(()=>URL.revokeObjectURL(a.href),30000);
                        }}>Add to calendar · 15 min reminder</button>
                      )}
                      {expandedCard === post.id && batchContent[post.id] && (
                        <div className="mt-3 pt-3 border-t border-white/5 space-y-3 relative z-10">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[8px] font-black text-amber-500 uppercase tracking-widest">Caption</span>
                              <button onClick={() => { navigator.clipboard.writeText(sched?.caption ?? batchContent[post.id].caption); toast.success('Caption copied!'); }} className="p-1 rounded hover:bg-white/5 text-[var(--text-muted)] hover:text-white transition-colors"><Copy size={10} /></button>
                            </div>
                            <p className="text-[10px] text-[var(--text-secondary)] leading-relaxed">{(sched?.caption ?? batchContent[post.id].caption)}</p>
                          </div>
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[8px] font-black text-amber-500 uppercase tracking-widest">Image Prompt</span>
                              <button onClick={() => { navigator.clipboard.writeText(batchContent[post.id].imagePrompt); toast.success('Prompt copied!'); }} className="p-1 rounded hover:bg-white/5 text-[var(--text-muted)] hover:text-white transition-colors"><Copy size={10} /></button>
                            </div>
                            <p className="text-[10px] text-[var(--text-secondary)] leading-relaxed">{batchContent[post.id].imagePrompt}</p>
                          </div>
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[8px] font-black text-amber-500 uppercase tracking-widest">Video Script</span>
                              <button onClick={() => { navigator.clipboard.writeText(batchContent[post.id].videoScript); toast.success('Script copied!'); }} className="p-1 rounded hover:bg-white/5 text-[var(--text-muted)] hover:text-white transition-colors"><Copy size={10} /></button>
                            </div>
                            <p className="text-[10px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">{batchContent[post.id].videoScript}</p>
                          </div>

                          {/* ── SCHEDULE TRIGGER BUTTON ── */}
                          <div className="mt-4 pt-3 border-t border-white/5 flex gap-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                const slot=suggestedSlot(POSTING_WINDOWS[platform] || '',post.day);
                                setScheduleCaption(sched?.caption ?? batchContent[post.id].caption);
                                setScheduleTime(sched?.time || slot.time);
                                setScheduleDate(sched?.date || slot.date);
                                setSchedulingPost(post);
                              }}
                              className="flex-1 py-2 bg-[var(--gold-primary)] hover:brightness-110 text-black rounded-xl text-[10px] font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-black/20"
                            >
                              <CalendarDays size={12} />
                              {sched?.status ? 'Reschedule Post' : 'Schedule Post'}
                            </button>

                            {sched?.status && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSchedules(prev => {
                                    const next = { ...prev };
                                    delete next[scheduleKey];
                                    return next;
                                  });
                                  toast.success('Scheduling cancelled');
                                }}
                                title="Cancel schedule / reset status"
                                className="px-2 py-2 bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 rounded-xl transition-colors cursor-pointer flex items-center justify-center"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </motion.div>
                  );
                })
              )}
            </div>
          ) : (
            // ─── VISUAL FEED PREVIEW ───
            <div className="w-full">
              {isLoading ? (
                <div className="flex items-center justify-center py-20">
                  <Loader2 className="animate-spin text-amber-500 w-8 h-8" />
                </div>
              ) : plan.length === 0 ? (
                <div className="premium-card rounded-3xl p-8 text-center space-y-4 max-w-md mx-auto relative overflow-hidden">
                  <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse at bottom left, rgba(231,196,119,0.06) 0%, transparent 60%)' }} />
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-400 mx-auto border border-amber-500/20 relative z-10">
                    <EyeOff size={20} />
                  </div>
                  <div className="relative z-10">
                    <h3 className="text-base font-bold text-white">No Feed Preview Available</h3>
                    <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">
                      Generate a Content Plan and create visual/textual assets to preview your feed aesthetics!
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Platform-specific feed previews */}
                  {(platform === 'Instagram' || platform === 'OnlyFans') && (
                    <div className="max-w-md mx-auto bg-[#06080d]/80 rounded-3xl border border-white/5 overflow-hidden shadow-2xl p-4">
                      {/* Instagram preview header */}
                      <div className="flex items-center justify-between pb-3 border-b border-white/5 mb-4">
                        <div className="flex items-center gap-2">
                          {persona.avatar ? (
                            <img src={persona.avatar} alt="" className="w-8 h-8 rounded-full object-cover" />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center"><UserRound size={12} /></div>
                          )}
                          <div>
                            <span className="text-xs font-bold text-white">{persona.name.replace(/\s+/g, '').toLowerCase()}</span>
                            <span className="text-[9px] text-[var(--text-muted)] block leading-none">AI Influencer</span>
                          </div>
                        </div>
                        <span className="text-[10px] font-black text-amber-500 bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 rounded-full uppercase tracking-wider">Feed Preview</span>
                      </div>

                      {/* 3-Column Image Grid */}
                      <div className="grid grid-cols-3 gap-1 bg-[#06080d] rounded-2xl overflow-hidden">
                        {plan.map((post, index) => {
                          const scheduleKey = `${platform}_day_${post.day}`;
                          const sched = schedules[scheduleKey];
                          const hasContent = !!batchContent[post.id];
                          const imageUrl = PREVIEW_IMAGES[index % PREVIEW_IMAGES.length] + '?auto=format&fit=crop&w=400&h=400&q=80';

                          return (
                            <div key={post.id} className="aspect-square relative group overflow-hidden bg-white/5 border border-white/5">
                              <img src={imageUrl} alt="" className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${hasContent ? 'opacity-100' : 'opacity-20 blur-[2px]'}`} />

                              {/* Hover Overlay */}
                              <div className="absolute inset-0 bg-[#161618]/85 backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-2 text-left">
                                <div className="text-[8px] font-bold text-white/50 uppercase leading-none">Day {post.day} · {post.type}</div>

                                <div className="my-1.5">
                                  <p className="text-[9px] text-white font-medium line-clamp-3 leading-snug">“{post.hook}”</p>
                                </div>

                                <div className="space-y-1.5">
                                  {sched?.status === 'Published' ? (
                                    <span className="text-[8px] font-black uppercase text-emerald-400 block">Published</span>
                                  ) : sched?.status === 'Scheduled' ? (
                                    <span className="text-[8px] font-black uppercase text-[var(--gold-primary)] block">Sched: {sched.time}</span>
                                  ) : sched?.status === 'Ready' ? (
                                    <span className="text-[8px] font-black uppercase text-amber-300 block">Ready · manual publish</span>
                                  ) : (
                                    <span className="text-[8px] font-black uppercase text-[var(--text-muted)] block">{hasContent ? 'Draft' : 'Pending Content'}</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(platform === 'TikTok' || platform === 'YouTube') && (
                    <div className="max-w-xl mx-auto bg-[#06080d]/80 rounded-3xl border border-white/5 overflow-hidden shadow-2xl p-4">
                      {/* Vertical video preview header */}
                      <div className="flex items-center justify-between pb-3 border-b border-white/5 mb-4">
                        <div className="flex items-center gap-2">
                          {persona.avatar ? (
                            <img src={persona.avatar} alt="" className="w-8 h-8 rounded-full object-cover" />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center"><UserRound size={12} /></div>
                          )}
                          <div>
                            <span className="text-xs font-bold text-white">@{persona.name.replace(/\s+/g, '_').toLowerCase()}</span>
                          </div>
                        </div>
                        <span className="text-[10px] font-black text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 rounded-full uppercase tracking-wider">Shorts Grid</span>
                      </div>

                      {/* 2-Column Vertical Aspect Grid (9:16) */}
                      <div className="grid grid-cols-2 gap-3 bg-[#06080d]">
                        {plan.map((post, index) => {
                          const scheduleKey = `${platform}_day_${post.day}`;
                          const sched = schedules[scheduleKey];
                          const hasContent = !!batchContent[post.id];
                          const imageUrl = PREVIEW_IMAGES[(index + 3) % PREVIEW_IMAGES.length] + '?auto=format&fit=crop&w=400&h=711&q=80';

                          return (
                            <div key={post.id} className="aspect-[9/16] relative group overflow-hidden bg-white/5 border border-white/5 rounded-2xl">
                              <img src={imageUrl} alt="" className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${hasContent ? 'opacity-100' : 'opacity-20 blur-[2px]'}`} />

                              {/* Bottom visual overlay */}
                              <div className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/60 text-[9px] font-bold text-white flex items-center gap-1 pointer-events-none group-hover:opacity-0 transition-opacity">
                                Preview only
                              </div>

                              {/* Hover Details overlay */}
                              <div className="absolute inset-0 bg-[#161618]/85 backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-3 text-left">
                                <div>
                                  <span className="text-[8px] font-black text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded uppercase tracking-wider">Day {post.day}</span>
                                  <p className="text-[10px] text-white font-bold mt-2 line-clamp-4 leading-normal">“{post.hook}”</p>
                                </div>

                                <div className="space-y-2">
                                  {sched?.status === 'Published' ? (
                                    <span className="text-[9px] font-black uppercase text-emerald-400 block">Published</span>
                                  ) : sched?.status === 'Scheduled' ? (
                                    <span className="text-[9px] font-black uppercase text-[var(--gold-primary)] block">Sched: {sched.time}</span>
                                  ) : sched?.status === 'Ready' ? (
                                    <span className="text-[9px] font-black uppercase text-amber-300 block">Ready · manual publish</span>
                                  ) : (
                                    <span className="text-[9px] font-black uppercase text-[var(--text-muted)] block">{hasContent ? 'Draft' : 'Pending Content'}</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(platform === 'Twitter/X' || platform === 'Threads') && (
                    <div className="max-w-xl mx-auto bg-[#06080d]/80 rounded-3xl border border-white/5 overflow-hidden shadow-2xl p-4 space-y-4">
                      {/* Text feed preview header */}
                      <div className="flex items-center justify-between pb-3 border-b border-white/5">
                        <span className="text-xs font-bold text-white">Latest Thread Posts</span>
                        <span className="text-[10px] font-black text-amber-500 bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 rounded-full uppercase tracking-wider">Twitter Mix</span>
                      </div>

                      <div className="space-y-3">
                        {plan.map((post, index) => {
                          const scheduleKey = `${platform}_day_${post.day}`;
                          const sched = schedules[scheduleKey];
                          const hasContent = !!batchContent[post.id];
                          const imageUrl = PREVIEW_IMAGES[(index + 5) % PREVIEW_IMAGES.length] + '?auto=format&fit=crop&w=800&h=450&q=80';

                          return (
                            <div key={post.id} className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.04] transition-colors relative group">
                              {/* Schedule indicator badge */}
                              <div className="absolute top-4 right-4">
                                {sched?.status === 'Published' ? (
                                  <span className="text-[8px] font-black uppercase text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded-full">Published</span>
                                ) : sched?.status === 'Scheduled' ? (
                                  <span className="text-[8px] font-black uppercase text-[var(--gold-primary)] bg-[var(--gold-bg-subtle)] border border-[var(--gold-border-active)] px-1.5 py-0.5 rounded-full">Scheduled ({sched.date} · {sched.time})</span>
                                ) : sched?.status === 'Ready' ? (
                                  <span className="text-[8px] font-black uppercase text-amber-300 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded-full">Ready · manual publish</span>
                                ) : (
                                  <span className="text-[8px] font-black uppercase text-[var(--text-muted)] bg-white/5 border border-white/5 px-1.5 py-0.5 rounded-full">Draft</span>
                                )}
                              </div>

                              <div className="flex gap-3">
                                {/* User Avatar */}
                                {persona.avatar ? (
                                  <img src={persona.avatar} alt="" className="w-9 h-9 rounded-full object-cover" />
                                ) : (
                                  <div className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center"><UserRound size={14} /></div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-white">{persona.name}</span>
                                    <span className="text-[10px] text-[var(--text-muted)]">@{persona.name.replace(/\s+/g, '').toLowerCase()}</span>
                                    <span className="text-[10px] text-[var(--text-muted)]">· Day {post.day}</span>
                                  </div>

                                  <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed whitespace-pre-wrap">
                                    {hasContent ? batchContent[post.id].caption : `“${post.hook}”\n\n${post.angle}`}
                                  </p>

                                  {/* Image attachment if it's an image/carousel type */}
                                  {hasContent && (post.type.toLowerCase().includes('image') || post.type.toLowerCase().includes('post') || post.type.toLowerCase().includes('carousel')) && (
                                    <div className="mt-3 rounded-xl overflow-hidden border border-white/5 aspect-video">
                                      <img src={imageUrl} alt="Attachment" className="w-full h-full object-cover" />
                                    </div>
                                  )}

                                  <div className="mt-4 text-[10px] text-[var(--text-muted)] font-bold">
                                    Preview only · no live engagement data
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ── CTA AREA ── */}
          <div className="bg-gradient-to-r from-amber-600/10 to-amber-600/10 rounded-3xl p-8 border border-white/5 text-center space-y-6">
            <div className="max-w-md mx-auto space-y-2">
              <h3 className="text-xl font-bold text-white">Plan your next week</h3>
              <p className="text-sm text-[var(--text-tertiary)]">
                Generate 7 days of post ideas, hooks, captions, and content angles tailored to your persona's voice and growth goals.
              </p>
            </div>

            {plan.length > 0 && <fieldset className="mb-4 flex flex-wrap justify-center gap-3"><legend className="mb-2 w-full text-center text-sm text-zinc-400">Select posts to draft captions, image prompts and video scripts</legend>{plan.map(post => <label key={post.id} className="flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-3 text-sm"><input type="checkbox" checked={draftPostIds.has(post.id)} disabled={batchLoading} onChange={event => setDraftPostIds(previous => {const next = new Set(previous); if(event.target.checked) next.add(post.id); else next.delete(post.id); return next;})} className="accent-[#E7C477]"/>Day {post.day}</label>)}</fieldset>}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <button
                onClick={() => handleGenerate()}
                disabled={isLoading || batchLoading}
                className="w-full sm:w-auto px-10 py-4 rounded-2xl bg-[#E7C477] hover:brightness-105 text-[#19160f] font-black text-sm uppercase tracking-[0.1em] shadow-xl shadow-zinc-500/20 active:scale-95 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
              >
                {isLoading ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
                {plan.length ? 'Regenerate weekly plan' : 'Generate weekly plan'}
              </button>

              {plan.length > 0 && (
                <button
                  onClick={handleBatchGenerate}
                  disabled={batchLoading || !plan.some(post => draftPostIds.has(post.id))}
                  className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-[#E7C477] hover:brightness-105 text-[#19160f] font-black text-sm uppercase tracking-[0.1em] shadow-xl shadow-amber-500/20 active:scale-95 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                >
                  {batchLoading ? <Loader2 size={18} className="animate-spin" /> : <Layers size={18} />}
                  {batchLoading ? 'Drafting...' : `Draft selected posts (${plan.filter(post => draftPostIds.has(post.id)).length})`}
                </button>
              )}


            </div>
          </div>
        </div>

        {/* ── STRATEGY SIDEBAR ── */}
        <aside className="space-y-6">
          <div className="premium-card rounded-3xl overflow-hidden p-6 relative">
            <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 blur-3xl rounded-full -mr-16 -mt-16" />

            <div className="flex items-center gap-3 mb-6">
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-400">
                <BarChart3 size={16} />
              </div>
              <h3 className="text-lg font-bold text-white">Plan Strategy</h3>
            </div>

            <div className="space-y-5">
              <div className="space-y-1.5">
                <label className="text-[9px] font-black text-[var(--text-tertiary)] uppercase tracking-widest">Platform Mix</label>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">{platform}</span>
                  <div className="flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
                    <div className="h-full bg-amber-500" style={{ width: '100%' }} />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[9px] font-black text-[var(--text-tertiary)] uppercase tracking-widest">Content Mix</label>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-white/5 p-2 rounded-xl border border-white/5">
                    <p className="text-[10px] text-[var(--text-muted)] font-bold mb-1">Reels</p>
                    <p className="text-sm font-bold text-white">{CONTENT_MIX[platform]?.reels ?? 3}</p>
                  </div>
                  <div className="bg-white/5 p-2 rounded-xl border border-white/5">
                    <p className="text-[10px] text-[var(--text-muted)] font-bold mb-1">Stories</p>
                    <p className="text-sm font-bold text-white">{CONTENT_MIX[platform]?.stories ?? 4}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[9px] font-black text-[var(--text-tertiary)] uppercase tracking-widest">Best Posting Window</label>
                <div className="flex items-center gap-2 text-amber-400">
                  <Clock size={14} />
                  <span className="text-sm font-bold">{POSTING_WINDOWS[platform] || '7:00 PM — 9:00 PM'}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[9px] font-black text-[var(--text-tertiary)] uppercase tracking-widest">Estimated Effort</label>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-white">High Intensity</span>
                  <div className="flex gap-0.5">
                    {[1, 2, 3, 4, 5].map(i => (
                      <div key={i} className={`w-2 h-2 rounded-full ${i <= 4 ? 'bg-orange-500' : 'bg-white/10'}`} />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-white/5 space-y-3">
              <p className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-widest">Strategy Tweaks</p>
              <p className="text-[9px] text-[var(--text-muted)] -mt-1">Click to toggle — auto-regenerates plan</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'More Reels', icon: <Video size={10} /> },
                  { label: 'Educational', icon: <BookOpen size={10} /> },
                  { label: 'Controversial', icon: <TrendingUp size={10} /> },
                  { label: 'Sales Focused', icon: <ShoppingBag size={10} /> },
                  { label: 'More Engagement', icon: <MessageSquare size={10} /> },
                  { label: 'Trend Riding', icon: <Zap size={10} /> },
                ].map(chip => {
                  const active = activeStrategyTweaks.includes(chip.label);
                  return (
                    <button
                      key={chip.label}
                      onClick={() => handleStrategyTweak(chip.label)}
                      className={`px-2.5 py-1 rounded-lg text-[9px] font-bold transition-all flex items-center gap-1.5 border ${
                        active
                          ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                          : 'bg-white/5 border-white/5 text-[var(--text-tertiary)] hover:text-white hover:border-amber-500/30'
                      }`}
                    >
                      {chip.icon}
                      {chip.label}
                      {active && <span className="text-amber-400">✓</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="premium-card p-6 rounded-3xl bg-gradient-to-br from-amber-600/20 to-transparent border-amber-500/20">
            <h4 className="text-xs font-black text-amber-400 uppercase tracking-widest mb-2">Pro Tip</h4>
            <p className="text-[11px] text-amber-100/70 leading-relaxed font-medium">
              Shorter scripts with a clear hook in the first 5 seconds generate 40% more engagement. Try the "Controversial" strategy tweak to boost reach.
            </p>
          </div>
        </aside>
      </div>

      {/* ── Scheduling Modal Overlay ── */}
      <AnimatePresence>
        {schedulingPost && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
            {/* Modal Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSchedulingPost(null)}
              className="absolute inset-0"
            />

            {/* Modal Container */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: 'spring', duration: 0.4 }}
              className="relative w-full max-w-xl bg-[#161618]/95 border border-[#3f3f46] rounded-[28px] overflow-hidden shadow-2xl p-6 md:p-8 z-10"
            >
              {/* Top ambient glow */}
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-24 bg-amber-500/10 blur-2xl rounded-full" />

              {/* Close Button */}
              <button
                onClick={() => setSchedulingPost(null)}
                className="absolute top-6 right-6 p-2 rounded-xl bg-white/5 border border-white/5 hover:bg-white/10 text-[var(--text-secondary)] hover:text-white transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>

              {/* Header */}
              <div className="flex items-center gap-3.5 mb-6">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500/15 to-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <CalendarDays size={20} />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white">Schedule Content</h3>
                  <p className="text-xs text-[var(--text-tertiary)] mt-0.5">
                    Prepare Day {schedulingPost.day} post for publication on {platform}
                  </p>
                </div>
              </div>

              {/* Form Fields */}
              <div className="space-y-5">
                {/* Publishing capability indicator */}
                <div>
                  <label className="text-[9px] font-black text-[var(--text-tertiary)] uppercase tracking-widest block mb-2">
                    Publishing Target
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-white">
                      <span className="w-2 h-2 rounded-full bg-[var(--gold-primary)]" />
                      Manual workflow · OAuth not connected
                    </span>
                  </div>
                  <p className="mt-2 text-[10px] leading-relaxed text-[var(--text-muted)]">
                    This saves a draft or calendar reminder only. Direct publishing requires an official {platform} authorization flow.
                  </p>
                </div>

                {/* Edit Caption */}
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-[var(--text-tertiary)] uppercase tracking-widest block">
                    Caption
                  </label>
                  <textarea
                    value={scheduleCaption}
                    onChange={(e) => setScheduleCaption(e.target.value)}
                    rows={4}
                    placeholder="Enter the post caption..."
                    className="w-full bg-[#06080d]/80 border border-[#3f3f46] rounded-2xl p-4 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all resize-none disabled:opacity-50 leading-relaxed"
                  />
                </div>

                {/* Date & Time Pickers */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-[var(--text-tertiary)] uppercase tracking-widest block">
                      Date
                    </label>
                    <input
                      type="date"
                      min={localDay(new Date())} value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      className="w-full bg-[#06080d]/80 border border-[#3f3f46] rounded-2xl px-4 py-3 text-xs text-white focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all disabled:opacity-50"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-[var(--text-tertiary)] uppercase tracking-widest block">
                      Time
                    </label>
                    <input
                      type="time"
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      className="w-full bg-[#06080d]/80 border border-[#3f3f46] rounded-2xl px-4 py-3 text-xs text-white focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all disabled:opacity-50"
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-8 pt-6 border-t border-white/5 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => setSchedulingPost(null)}
                  className="order-3 sm:order-1 w-full sm:w-auto px-5 py-3 bg-white/5 border border-white/5 hover:bg-white/10 text-white font-bold rounded-2xl text-xs transition-all cursor-pointer text-center"
                >
                  Cancel
                </button>

                <div className="order-2 flex-1 flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={handleSaveReady}
                    className="w-full py-3 border border-[var(--gold-border-active)] bg-[var(--gold-bg-subtle)] hover:bg-[var(--gold-bg-hover)] text-[var(--gold-primary)] font-bold rounded-2xl text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send size={14} />
                    Save as Ready
                  </button>

                  <button
                    type="button"
                    onClick={handleConfirmSchedule}
                    className="w-full py-3 bg-[var(--gold-primary)] hover:brightness-110 text-black font-bold rounded-2xl text-xs transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-black/20"
                  >
                    <Check size={14} />
                    Save Schedule
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ViralPredictorModal
        isOpen={viralModalOpen}
        onClose={() => setViralModalOpen(false)}
        prompt={viralTargetPrompt}
        caption={viralTargetCaption}
        platform={platform}
        personaName={persona.name}
        onApplyEnhancedCaption={handleApplyEnhancedCaption}
      />
    </div>
  );
}
