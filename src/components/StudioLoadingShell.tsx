import { Sparkles } from 'lucide-react';

export default function StudioLoadingShell() {
  return (
    <div className="app-shell flex min-h-screen w-full overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)]" aria-busy="true" aria-label="Loading your studio">
      <aside className="app-sidebar hidden w-[272px] shrink-0 border-r border-[var(--border-subtle)] lg:flex lg:flex-col">
        <div className="flex h-20 items-center gap-3 border-b border-[var(--border-subtle)] px-4">
          <div className="h-11 w-11 rounded-[14px] border border-[var(--border-strong)] bg-[var(--accent-muted)] p-2">
            <img src="/welcome/logo.webp" alt="" className="h-full w-full object-contain" />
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
