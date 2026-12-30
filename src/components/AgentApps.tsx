import { Component, Suspense, useEffect, useRef, useState, type ReactNode, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronRight, Grid2x2, Paperclip, Search, X } from 'lucide-react';
import {
  appShortcut,
  findStudioApp,
  readAppDraft,
  searchApps,
  studioApps,
  type AppDraft,
} from '../../shared/agentApps';
import type { NavActions, NavEntry } from '../types';
import { AgentBrief, type StudioBrief } from './AgentBrief';
import { actions, workflowTitle, workflowRequest } from '../utils/agentWorkflow';
import { getActiveStorageUserId } from '../utils/accountStorage';

export type StudioRenderer = (entry: NavEntry, nav: NavActions) => ReactNode;
export type AppSession = {
  id: string;
  owner: ReturnType<typeof getActiveStorageUserId>;
  brief: StudioBrief;
};
const action =
  'inline-flex shrink-0 items-center justify-center gap-2 min-h-10 rounded-xl px-3 text-sm font-semibold hover:bg-white/10 focus-visible:outline focus-visible:outline-amber-200';

export function AppCards({ drafts, open }: { drafts: unknown; open: (draft: AppDraft) => void }) {
  if (!Array.isArray(drafts)) return null;
  return (
    <div className="mt-3 grid gap-2">
      {drafts.map((item, i) => {
        const draft = readAppDraft(item);
        if (!draft) return null;
        const app = findStudioApp(draft.appId)!;
        return (
          <button
            key={i}
            type="button"
            onClick={() => open(draft)}
            aria-label={'Open ' + app.title}
            className="flex min-w-0 items-center gap-3 rounded-xl border border-[#E7C477]/30 bg-[#E7C477]/5 p-3 text-left transition-colors hover:bg-[#E7C477]/10"
          >
            <Grid2x2 className="shrink-0 text-[#E7C477]" size={18} />
            <span className="min-w-0 flex-1">
              <strong className="block text-sm text-[#E7C477]">{app.title}</strong>
              <span className="line-clamp-2 break-words text-xs text-zinc-300">
                {draft.prompt || app.summary}
              </span>
            </span>
            <ChevronRight className="shrink-0 text-[#E7C477]" size={16} />
          </button>
        );
      })}
    </div>
  );
}

export function StudioPicker({
  close,
  open,
  prompt,
  fileCount,
  review,
}: {
  close: () => void;
  open: (draft: AppDraft) => void;
  prompt: string;
  fileCount: number;
  review?: (steps: AppDraft[]) => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [building, build] = useState(false);
  const [steps, change] = useState<AppDraft[]>(() => workflowRequest(prompt) || []);
  const [query, search] = useState('');
  const [category, filter] = useState('All');
  const [brief, write] = useState(prompt);
  useEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const list = searchApps(query).filter(
    (app) => (!building || actions.has(app.id)) && (category === 'All' || app.category === category)
  );
  const append = (appId: string) => {
    change((prev) => [
      ...prev,
      { appId, prompt: appId === 'library' ? 'Save to Library' : !prev.length ? brief.trim() : '' },
    ]);
    search('');
    filter('All');
  };
  const shortcut = appShortcut(brief);
  return createPortal(
    <dialog
      data-agent-picker=""
      aria-labelledby="studio-picker-title"
      ref={modal}
      onCancel={close}
      className="m-auto flex h-[min(85dvh,720px)] w-[min(95vw,680px)] max-w-none flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#1B1B1E] text-left text-[#F5F1E8] shadow-2xl backdrop:bg-black/65"
    >
      <div className="flex items-center justify-between px-5 pt-3">
        <h2 id="studio-picker-title" className="flex items-center gap-2 text-lg font-semibold">
          <Grid2x2 size={18} className="text-[#E7C477]" />
          Studio apps
        </h2>
        <button type="button" className={action} onClick={close} aria-label="Close app list">
          <X size={18} />
        </button>
      </div>
      {review && (
        <div className="mx-4 mt-2 flex shrink-0 gap-1 rounded-xl bg-black/20 p-1">
          {['Open an app', 'Build workflow'].map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={building === !!i}
              className={
                action +
                ' flex-1 justify-center text-xs aria-pressed:bg-white/10 aria-pressed:text-amber-200 sm:text-sm'
              }
              onClick={() => {
                build(!!i);
                filter('All');
                search('');
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2 p-4">
        <label className="flex min-w-32 flex-1 items-center gap-2 rounded-xl border border-white/15 bg-black/20 px-3 focus-within:border-[#E7C477]">
          <Search size={16} />
          <input
            autoFocus
            type="search"
            aria-label="Search Studio apps"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Search apps or tasks"
            className="min-h-11 w-full min-w-0 bg-transparent text-sm outline-none"
          />
        </label>
        <select
          aria-label="App category"
          value={category}
          onChange={(e) => filter(e.target.value)}
          className="min-h-11 max-w-full rounded-xl border border-white/15 bg-[#252528] px-3 text-sm"
        >
          {[
            'All',
            ...new Set(studioApps.filter((app) => !building || actions.has(app.id)).map((a) => a.category)),
          ].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <ul
        key={query + category}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-y border-white/10 p-2"
      >
        {!list.length && (
          <li className="p-5 text-sm text-zinc-300">No matching apps. Try another name or category.</li>
        )}
        {list.map((app) => (
          <li key={app.id}>
            <button
              type="button"
              data-studio-app={app.id}
              disabled={
                building &&
                (steps.length >= 20 ||
                  steps.at(-1)?.appId === 'library' ||
                  (app.id === 'library' && !steps.length))
              }
              onClick={() =>
                building
                  ? append(app.id)
                  : open(shortcut?.appId === app.id ? shortcut : { appId: app.id, prompt: brief.trim() })
              }
              className="flex w-full items-center gap-2 rounded-xl p-3 text-left disabled:opacity-40 hover:bg-white/5 focus-visible:outline focus-visible:outline-amber-200"
            >
              <span className="min-w-0 flex-1">
                <strong className="block text-sm font-semibold">
                  {building && app.id === 'library' ? 'Save to Library' : app.title}
                </strong>
                <span className="block text-xs text-zinc-400">
                  {building && app.id === 'library'
                    ? 'Save the final images or videos to this persona.'
                    : app.summary}
                </span>
              </span>
              <span className="hidden text-xs text-[#E7C477] sm:inline">{app.category}</span>
              {building ? (
                <span className="text-sm font-medium text-amber-200">+ Add</span>
              ) : (
                <ChevronRight size={16} className="text-zinc-400" />
              )}
            </button>
          </li>
        ))}
      </ul>
      {building ? (
        <div className="grid max-h-[46%] shrink-0 grid-rows-[minmax(0,1fr)_auto] gap-2 p-3 text-sm">
          <div className="overflow-auto">
            {!steps.length && (
              <p className="p-2 text-zinc-300">
                Add tools in order. Each step uses the last result. You can choose your files at review.
              </p>
            )}
            {steps.map((step, i) => (
              <div
                key={i}
                className="mb-2 flex items-start gap-1 rounded-xl border border-white/10 bg-black/15 p-2"
              >
                <label className="min-w-0 flex-1 text-xs">
                  <span className="font-semibold text-amber-100">
                    {i + 1}. {workflowTitle(step)}
                  </span>
                  {step.appId !== 'library' && (
                    <textarea
                      rows={1}
                      aria-label={'Step ' + (i + 1) + ' instructions'}
                      maxLength={12000}
                      placeholder="Describe what to do"
                      className="mt-1 block w-full rounded-lg bg-black/30 px-2 py-2 text-sm"
                      value={step.prompt}
                      onChange={(e) =>
                        change(steps.map((old, j) => (i === j ? { ...old, prompt: e.target.value } : old)))
                      }
                    />
                  )}
                </label>
                <button
                  type="button"
                  className={action}
                  aria-label={'Remove step ' + (i + 1)}
                  onClick={() => change(steps.filter((_, j) => i !== j))}
                >
                  <X size={15} />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={!steps.length || steps[0]?.appId === 'library'}
            className="min-h-11 rounded-xl bg-[#E7C477] text-sm font-semibold text-black disabled:opacity-40"
            onClick={() => review?.(steps)}
          >
            Review workflow
            {steps.length ? ' · ' + steps.length + ' ' + (steps.length === 1 ? 'step' : 'steps') : ''}
          </button>
        </div>
      ) : (
        <label className="flex flex-col gap-2 p-4 text-xs text-zinc-300">
          Instructions for the app{fileCount ? ' · ' + fileCount + ' attached' : ''}
          <textarea
            value={brief}
            rows={2}
            onChange={(e) => write(e.target.value)}
            placeholder="Optional brief, topic or script"
            className="resize-none rounded-xl border border-white/15 bg-black/25 p-2 text-sm text-white"
          />
        </label>
      )}
    </dialog>,
    document.body
  );
}

function startEntry(brief: StudioBrief): NavEntry {
  const app = findStudioApp(brief.appId)!;
  const entry = app.entry;
  if (entry.view === 'channels') return { ...entry, params: { channelAgent: brief.prompt } };
  if (['image', 'video', 'avatar'].includes(brief.appId) && brief.prompt) {
    return {
      ...entry,
      params: {
        brief: { kind: entry.subView, title: app.title, description: app.summary, prompt: brief.prompt },
      },
    };
  }
  return entry;
}

class AppFailure extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="alert" className="p-6">
        This app couldn’t open. Return to Super Agent to try again. Check any pending jobs before
        resubmitting.
      </p>
    ) : (
      this.props.children
    );
  }
}

function accepts(input: HTMLInputElement, file: File) {
  return (
    !input.accept ||
    input.accept.split(',').some((raw) => {
      const t = raw.toLowerCase().trim();
      if (!t) return false;
      if (t.startsWith('.')) return file.name.toLowerCase().endsWith(t);
      return t.endsWith('/*') ? file.type.startsWith(t.slice(0, -1)) : t === file.type;
    })
  );
}

// File choosers that need a role (for example, which image is the outfit)
// offer original attachments at the point the user picks that role.
function FileChoice({
  input,
  files,
  close,
  browse,
}: {
  input: HTMLInputElement;
  files: File[];
  close: () => void;
  browse: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  function choose(selected: File[]) {
    if (input.isConnected && !input.disabled) {
      const data = new DataTransfer();
      selected.forEach((f) => data.items.add(f));
      input.files = data.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    close();
  }
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      aria-label="Choose an attachment"
      className="m-auto max-w-[94vw] rounded-2xl border border-white/10 bg-zinc-900 p-5 text-white backdrop:bg-black/60"
    >
      <p className="mb-3 text-sm font-semibold">Use a Super Agent attachment</p>
      {files.map((file, i) => (
        <button
          key={i}
          type="button"
          onClick={() => choose([file])}
          className="flex w-full items-center gap-2 rounded-lg p-3 text-sm hover:bg-white/10"
        >
          <Paperclip size={15} />
          <span className="truncate">{file.name}</span>
        </button>
      ))}
      {input.multiple && files.length > 1 && (
        <button type="button" className={action} onClick={() => choose(files)}>
          Use all {files.length}
        </button>
      )}
      <button type="button" className={action} onClick={browse}>
        Browse device
      </button>
      <button type="button" className={action} onClick={close}>
        Cancel
      </button>
    </dialog>
  );
}

export function StudioPanel({
  session,
  renderStudio,
  close,
}: {
  session: AppSession;
  renderStudio: StudioRenderer;
  close: () => void;
}) {
  const { brief, owner } = session;
  const app = findStudioApp(brief.appId)!;
  const [stack, setStack] = useState<NavEntry[]>(() => [startEntry(brief)]);
  const [chooser, setChooser] = useState<HTMLInputElement>();
  const browse = useRef(false);
  const back = useRef<HTMLButtonElement>(null);
  const entry = stack[stack.length - 1];
  const nav: NavActions = {
    push: (e) => (e.view === 'agent' ? close() : setStack((s) => [...s, e])),
    replace: (e) => (e.view === 'agent' ? close() : setStack((s) => [...s.slice(0, -1), e])),
    pop: () => (stack.length === 1 ? close() : setStack((s) => s.slice(0, -1))),
  };
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    back.current?.focus();
    return () => previous?.focus();
  }, []);
  function onPick(e: MouseEvent) {
    const input = e.target;
    if (
      browse.current ||
      !(input instanceof HTMLInputElement) ||
      input.type !== 'file' ||
      input.disabled ||
      !brief.files.some((f) => accepts(input, f))
    )
      return;
    e.preventDefault();
    setChooser(input);
  }
  if (owner !== getActiveStorageUserId()) return null;
  return createPortal(
    <section
      role="dialog"
      data-agent-studio=""
      aria-modal="true"
      aria-label={'Super Agent · ' + app.title}
      className="studio-workspace fixed inset-0 z-[80] flex flex-col bg-[var(--bg-base)] text-[var(--text-primary)]"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-white/10 bg-[#171719] px-3 py-2 text-zinc-100">
        <button type="button" ref={back} className={action + ' text-[#E7C477]'} onClick={nav.pop}>
          <ArrowLeft size={16} />
          {stack.length > 1 ? 'Back' : 'Super Agent'}
        </button>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{entry.label || app.title}</span>
        {brief.files.length > 0 && (
          <span
            className="flex items-center gap-1 text-xs text-zinc-300"
            title={brief.files.map((f) => f.name).join(', ')}
          >
            <Paperclip size={14} />
            {brief.files.length}
          </span>
        )}
        <button type="button" className={action} onClick={close} aria-label="Return to Super Agent">
          <X size={18} />
        </button>
      </header>
      {brief.prompt && (
        <details className="shrink-0 border-b border-white/10 bg-[#1c1c1f] px-5 text-sm text-zinc-300">
          <summary className="cursor-pointer truncate py-2 text-xs">
            <b className="text-[#E7C477]">Brief</b> · {brief.prompt}
          </summary>
          <p className="max-h-28 overflow-auto whitespace-pre-wrap break-words pb-3">{brief.prompt}</p>
        </details>
      )}
      <div
        className="min-h-0 flex-1 overflow-auto overscroll-contain"
        onClickCapture={onPick}
        key={stack.length + ':' + entry.view + ':' + entry.subView}
      >
        <AppFailure>
          <Suspense
            fallback={
              <p role="status" className="p-5">
                Opening {app.title}…
              </p>
            }
          >
            <AgentBrief.Provider value={stack.length === 1 ? brief : undefined}>
              {renderStudio(entry, nav)}
            </AgentBrief.Provider>
          </Suspense>
        </AppFailure>
      </div>
      {chooser && (
        <FileChoice
          input={chooser}
          files={brief.files.filter((f) => accepts(chooser, f))}
          close={() => setChooser(undefined)}
          browse={() => {
            setChooser(undefined);
            browse.current = true;
            try {
              chooser.click();
            } finally {
              browse.current = false;
            }
          }}
        />
      )}
    </section>,
    document.body
  );
}
