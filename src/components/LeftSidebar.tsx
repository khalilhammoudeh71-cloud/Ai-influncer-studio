import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Radio,
  BarChart3,
  Bot,
  CalendarDays,
  ChevronDown,
  Images,
  ImagePlus,
  MoreHorizontal,
  Settings,
  Sparkles,
  Users,
  Clapperboard,
  AudioLines,
  X,
} from 'lucide-react';
import { Tab } from '../types';
import { cn } from '../utils/cn';
import { editingTools, type ToolMedia } from './editingTools';

interface LeftSidebarProps {
  activeTab: Tab;
  toolMedia?: ToolMedia;
  onNavigate: (tab: Tab, params?: Record<string, unknown>) => void;
  newAssetsCount: number;
  hasPersonas?: boolean;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

interface NavigationItem {
  id: string;
  label: string;
  description: string;
  icon: typeof Users;
  tabTarget: Tab;
  toolMedia?: ToolMedia;
  badge?: number;
}

const primaryItems: NavigationItem[] = [
  { id: 'agent', label: 'Super Agent', description: 'Get help with multi-step tasks', icon: Bot, tabTarget: 'agent' },
  { id: 'personas', label: 'Personas', description: 'Your AI influencers', icon: Users, tabTarget: 'personas' },
  { id: 'create', label: 'Create content', description: 'Make photos, videos, and audio', icon: Sparkles, tabTarget: 'create' },
  { id: 'image-tools', ...editingTools.image, icon: ImagePlus, tabTarget: 'intelligence', toolMedia: 'image' },
  { id: 'video-tools', ...editingTools.video, icon: Clapperboard, tabTarget: 'intelligence', toolMedia: 'video' },
  { id: 'audio-tools', ...editingTools.audio, icon: AudioLines, tabTarget: 'intelligence', toolMedia: 'audio' },
  { id: 'channels', label: 'Create a channel', description: 'Automate social posts', icon: Radio, tabTarget: 'channels' },
  { id: 'library', label: 'Library', description: 'Find and download your creations', icon: Images, tabTarget: 'gallery' },
  { id: 'planner', label: 'Content planner', description: 'Plan and schedule content', icon: CalendarDays, tabTarget: 'planner' },
];

const secondaryItems: NavigationItem[] = [
  { id: 'analytics', label: 'Trends', description: 'Explore Instagram and TikTok ideas', icon: BarChart3, tabTarget: 'trends' },
];

export default function LeftSidebar({
  activeTab,
  toolMedia = 'image',
  onNavigate,
  newAssetsCount,
  hasPersonas = true,
  mobileOpen = false,
  onMobileClose,
}: LeftSidebarProps) {
  const isItemActive = (item: NavigationItem) =>
    item.tabTarget === activeTab && (!item.toolMedia || item.toolMedia === toolMedia);
  const hasActiveSecondaryItem = secondaryItems.some(isItemActive);
  const [moreOpen, setMoreOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 1023px)').matches);
  const navigationRef = useRef<HTMLDialogElement | null>(null);
  const NavigationContainer = isMobile ? 'dialog' : 'aside';

  useEffect(() => {
    const query = window.matchMedia('(max-width: 1023px)');
    const update = () => setIsMobile(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const dialog = navigationRef.current;
    if (!isMobile || !dialog) return;
    if (mobileOpen && !dialog.open) dialog.showModal();
    if (!mobileOpen && dialog.open) dialog.close();
    return () => { if (dialog.open) dialog.close(); };
  }, [isMobile, mobileOpen]);


  useEffect(() => {
    if (hasActiveSecondaryItem) setMoreOpen(true);
  }, [hasActiveSecondaryItem]);

  const handleNavigate = (tab: Tab, params?: Record<string, unknown>) => {
    onNavigate(tab, params);
    onMobileClose?.();
  };

  const renderNavigationItem = (item: NavigationItem) => {
    const active = isItemActive(item);
    const ItemIcon = item.icon;
    if (item.id === 'channels') {
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => handleNavigate(item.tabTarget)}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'channel-action flex w-full items-center gap-3 rounded-2xl border border-amber-200/40 px-3 py-3 text-left transition-colors',
            active ? 'bg-amber-200 text-zinc-950 hover:bg-amber-100' : 'bg-amber-200/10 text-amber-200 hover:bg-amber-200/20',
          )}
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-200 text-zinc-950">
            <ItemIcon size={21} />
          </span>
          <span>
            <span className="block text-sm font-bold">{item.label}</span>
            <span className="block text-xs leading-5">{item.description}</span>
          </span>
        </button>
      );
    }
    const badge = item.id === 'library' ? newAssetsCount : item.badge;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleNavigate(item.tabTarget, item.toolMedia ? { toolMedia: item.toolMedia } : undefined)}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'group relative flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all duration-200',
          active
            ? 'border-[var(--border-strong)] bg-[var(--accent-subtle)] text-[var(--text-primary)] shadow-[0_12px_30px_rgba(0,0,0,0.16)]'
            : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:bg-white/[0.035] hover:text-[var(--text-primary)]',
        )}
      >
        <span
          className={cn(
            'grid h-9 w-9 shrink-0 place-items-center rounded-[11px] border transition-colors',
            active
              ? 'border-[var(--border-strong)] bg-[var(--accent-muted)] text-[var(--accent-primary)]'
              : 'border-white/[0.055] bg-white/[0.025] text-[var(--text-tertiary)] group-hover:text-[var(--text-primary)]',
          )}
        >
          <ItemIcon size={17} strokeWidth={1.8} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold tracking-[-0.01em]">{item.label}</span>
          <span className="mt-0.5 block truncate text-[11px] text-[var(--text-muted)]">{item.description}</span>
        </span>
        {Boolean(badge) && (
          <span className="rounded-full border border-[var(--border-strong)] bg-[var(--accent-muted)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-primary)]">
            {badge}
          </span>
        )}
        {active && <span className="absolute right-0 top-1/2 h-6 w-0.5 -translate-y-1/2 rounded-full bg-[var(--accent-primary)]" />}
      </button>
    );
  };

  return (
    <>
      <NavigationContainer
        ref={(node) => { navigationRef.current = node as HTMLDialogElement | null; }}
        aria-label="Studio navigation"
        onCancel={(event) => { event.preventDefault(); onMobileClose?.(); }}
        onClick={(event) => { if (isMobile && event.target === event.currentTarget) onMobileClose?.(); }}
        className={cn(
          'app-sidebar fixed inset-y-0 left-0 z-[10001] flex h-full w-[292px] max-w-[88vw] shrink-0 select-none flex-col border-r border-[var(--border-subtle)] transition-transform duration-200 ease-out lg:static lg:z-50 lg:w-[272px] lg:max-w-none lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-20 items-center gap-3 border-b border-[var(--border-subtle)] px-4">
          <button
            type="button"
            onClick={() => handleNavigate('personas')}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 text-left transition-colors hover:bg-white/[0.035]"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[14px] border border-[var(--border-strong)] bg-[#090a0c] p-1.5 shadow-[0_8px_28px_rgba(0,0,0,0.35)]">
              <img src="/logo.png" alt="" className="h-full w-full object-contain" />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-sans text-[13px] font-bold tracking-[0.02em] text-[var(--text-primary)]">
                AI Influencer
              </span>
              <span className="mt-1 block text-xs font-medium tracking-normal text-[var(--accent-primary)]">
                Studio
              </span>
            </span>
          </button>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={onMobileClose}
            className="rounded-xl p-2 text-[var(--text-tertiary)] transition-colors hover:bg-white/5 hover:text-white lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <nav aria-label="Main navigation" className="custom-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
          <p className="mb-2 px-3 text-xs font-semibold tracking-normal text-[var(--text-muted)]">Workspace</p>
          <div className="space-y-1">{primaryItems.map(renderNavigationItem)}</div>

          <div className="my-4 h-px bg-[var(--border-subtle)]" />

          <button
            type="button"
            onClick={() => setMoreOpen((open) => !open)}
            aria-expanded={moreOpen}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all',
              hasActiveSecondaryItem
                ? 'border-[var(--border-strong)] bg-[var(--accent-subtle)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:bg-white/[0.035] hover:text-[var(--text-primary)]',
            )}
          >
            <span className="grid h-9 w-9 place-items-center rounded-[11px] border border-white/[0.055] bg-white/[0.025]">
              <MoreHorizontal size={17} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold">Explore more</span>
              <span className="mt-0.5 block truncate text-[11px] text-[var(--text-muted)]">Trends and insights</span>
            </span>
            <ChevronDown size={15} className={cn('transition-transform', moreOpen && 'rotate-180')} />
          </button>

          <AnimatePresence initial={false}>
            {moreOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="mt-1 space-y-1 border-l border-[var(--border-subtle)] pl-2">
                  {secondaryItems.map(renderNavigationItem)}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </nav>

        <div className="border-t border-[var(--border-subtle)] p-3">
          {!hasPersonas && <button type="button" onClick={() => handleNavigate('create-persona')} className="studio-sidebar-start"><Sparkles size={17} /><span>New to the studio?<small>Create your first AI influencer</small></span></button>}
          <button
            type="button"
            onClick={() => handleNavigate('settings')}
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all',
              activeTab === 'settings'
                ? 'border-[var(--border-strong)] bg-[var(--accent-subtle)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:bg-white/[0.035] hover:text-[var(--text-primary)]',
            )}
          >
            <span className="grid h-9 w-9 place-items-center rounded-[11px] border border-white/[0.055] bg-white/[0.025]">
              <Settings size={17} />
            </span>
            <span>
              <span className="block text-[13px] font-semibold">Settings</span>
              <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">Account, connections, and appearance</span>
            </span>
          </button>
        </div>
      </NavigationContainer>
    </>
  );
}
