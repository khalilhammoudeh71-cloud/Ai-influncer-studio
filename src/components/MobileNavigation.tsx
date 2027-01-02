import { Radio, Home, Images, Menu, MessageCircle, Sparkles } from 'lucide-react';
import { Tab } from '../types';
import { cn } from '../utils/cn';

interface MobileNavigationProps {
  activeTab: Tab;
  onNavigate: (tab: Tab) => void;
  onOpenMenu: () => void;
  newAssetsCount: number;
}

const items: Array<{ label: string; tab: Tab; icon: typeof Home }> = [
  { label: 'Personas', tab: 'personas', icon: Home },
  { label: 'Create', tab: 'create', icon: Sparkles },
  { label: 'Channels', tab: 'channels', icon: Radio },
  { label: 'Chat', tab: 'assistant', icon: MessageCircle },
  { label: 'Library', tab: 'gallery', icon: Images },
];

export default function MobileNavigation({ activeTab, onNavigate, onOpenMenu, newAssetsCount }: MobileNavigationProps) {
  return (
    <nav aria-label="Mobile navigation" className="app-mobile-nav fixed inset-x-0 bottom-0 z-[9990] grid min-h-[68px] grid-cols-[1fr_1fr_1.12fr_.85fr_1fr_.8fr] border-t border-[var(--border-default)] px-2 pb-[env(safe-area-inset-bottom)] lg:hidden">
      {items.map((item) => {
        const active = activeTab === item.tab;
        const ItemIcon = item.icon;

        return (
          <button
            key={item.tab}
            type="button"
            aria-label={item.tab === 'channels' ? 'Channels · Create a channel and automate social posts' : undefined}
            onClick={() => onNavigate(item.tab)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex min-w-0 flex-col items-center justify-center gap-[4px] text-[11px] font-semibold transition-colors',
              active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-tertiary)]',
            )}
          >
            <span
              className={cn(
                'relative grid h-8 w-10 place-items-center rounded-xl transition-all',
                item.tab === 'channels' ? 'bg-amber-200 text-zinc-950' : active && 'bg-[var(--accent-subtle)]',
              )}
            >
              <ItemIcon size={18} strokeWidth={1.8} />
              {item.tab === 'gallery' && newAssetsCount > 0 && (
                <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--accent-primary)] px-1 text-[8px] font-bold text-[#15120b]">
                  {newAssetsCount}
                </span>
              )}
            </span>
            <span className={item.tab === 'channels' ? 'font-bold text-amber-200' : undefined}>{item.label}</span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={onOpenMenu}
        className="flex flex-col items-center justify-center gap-[4px] text-[11px] font-semibold text-[var(--text-tertiary)]"
      >
        <span className="grid h-[32px] w-[40px] max-w-full place-items-center rounded-xl">
          <Menu size={18} strokeWidth={1.8} />
        </span>
        <span>More</span>
      </button>
    </nav>
  );
}
