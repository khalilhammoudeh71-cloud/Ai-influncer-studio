import { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, LoaderCircle, X, ListChecks, Play, Square } from 'lucide-react';
import toast from 'react-hot-toast';
import type { Persona } from '../types';
import type { AppDraft } from '../../shared/agentApps';
import { AgentPlanApproval, type PlanApproval } from './AgentPlanApproval';
import {
  actions,
  capability,
  videoScale,
  editingPlan,
  selectModel,
  workflowTitle,
  workflowProblem,
  repairSuggestion,
  type Priority,
} from '../utils/agentWorkflow';
import { canReconcile, flowKey, requiresApproval, type FlowRun, type RunScope } from '../utils/agentFlowRun';
import {
  beginFlow,
  subscribeFlows,
  flowVersion,
  projectFlows,
  stopFlow,
  isLocalFlow,
  restoreFlows,
  forgetFlow,
} from '../services/agentFlowStore';
import { useMode } from './StudioRouting';
import { dubTargets } from './AgentBrief';
import { languageName } from '../../shared/dubbing';
import { fetchAllModelTypes } from '../services/imageService';

const btn =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold hover:bg-white/10 disabled:opacity-50';
const gold =
  'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#E7C477] px-4 text-sm font-semibold text-black hover:brightness-105 disabled:opacity-50';
export function useWorkflows(owner: string, project: string, persona: string) {
  useSyncExternalStore(subscribeFlows, flowVersion, flowVersion);
  useEffect(() => {
    void restoreFlows(owner, project, persona).catch(() =>
      toast.error('Could not restore device workflows.')
    );
  }, [owner, project, persona]);
  return projectFlows(owner, project, persona);
}
function DownloadFile({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <a className={btn + ' max-w-full text-amber-200'} href={url} download={file.name}>
      <Download size={14} />
      <span className="truncate">{file.name}</span>
    </a>
  );
}
function Result({ run }: { run: FlowRun }) {
  const active = run.status === 'running';
  const index = run.completed.length;
  return (
    <>
      <div className="flex items-center gap-2 text-sm" role="status">
        {active ? (
          <LoaderCircle size={15} className="animate-spin text-amber-200" />
        ) : run.status === 'done' ? (
          <Check size={16} className="text-emerald-300" />
        ) : null}
        {run.stage} · {index}/{run.steps.length}
        {active && isLocalFlow(run.key) && (
          <button className={btn + ' ml-auto'} onClick={() => stopFlow(run.key)}>
            <Square size={12} />
            Stop
          </button>
        )}
      </div>
      <progress
        aria-label="Workflow progress"
        className="h-1.5 w-full accent-[#E7C477]"
        max={run.steps.length}
        value={index}
      />
      {active && <p className="text-zinc-400">Keep this tab open. You can work elsewhere in Studio.</p>}
      {run.completed.map((p, i) => (
        <div key={i} className="space-y-2 border-t border-white/10 pt-2">
          <p className="text-zinc-200">{workflowTitle(run.steps[i])} · Checked</p>
          {p.note && <p>{p.note}</p>}
          {p.text && <p className="max-h-48 overflow-auto whitespace-pre-wrap break-words">{p.text}</p>}
          <div className="flex flex-wrap gap-2">
            {run.steps[i].appId !== 'library' && p.files.map((f, j) => <DownloadFile key={j} file={f} />)}
          </div>
        </div>
      ))}
      {run.error && (
        <div role="alert" className="space-y-2 text-amber-200">
          <p>{run.error}</p>
          <p>{repairSuggestion(run.error)}</p>
          {!canReconcile(run) && (
            <p>Check your previous submission first. This run won’t send a second request.</p>
          )}
        </div>
      )}
    </>
  );
}
type CardProps = {
  scope: RunScope;
  steps: AppDraft[];
  files: File[];
  persona?: Persona;
  run?: FlowRun;
  background?: (plan: any[], approval: PlanApproval, source: File) => void;
};
export function WorkflowCard({ scope, steps, files, persona, run, background }: CardProps) {
  const [authorized, permit] = useState(false);
  const [priority, choose] = useState<Priority>('studio');
  const [models, setModels] = useState<(string | undefined)[]>();
  const [modelError, fail] = useState('');
  const [selected, attach] = useState<File[]>([]);
  const inputs = selected.length ? selected : files;
  const problem = workflowProblem(steps, inputs, !!persona);
  const mode = useMode();
  const paid = requiresApproval(steps);
  const permission = steps.some((d) => actions.get(d.appId)?.permission);
  const needsModels = steps.some((d) =>
    ['Image editor', 'Video editor'].includes(actions.get(d.appId)?.service || '')
  );
  const signature = JSON.stringify(steps);
  useEffect(() => {
    if (run || !needsModels) return;
    let current = true;
    setModels(undefined);
    fail('');
    void fetchAllModelTypes()
      .then((data) => {
        if (!current) return;
        setModels(
          steps.map((d) => {
            if (!['Image editor', 'Video editor'].includes(actions.get(d.appId)?.service || '')) return;
            const model = selectModel(
              d.appId,
              mode,
              priority,
              d.appId === 'video-edit' ? data.videoModels : data.editModels
            );
            if (!model) throw Error();
            return model;
          })
        );
      })
      .catch(() => {
        if (current) fail('No compatible model is available. Check model settings or open the editor.');
      });
    return () => {
      current = false;
    };
  }, [signature, mode.quality, mode.adult, priority, needsModels, !!run]);
  const picks =
    run?.models ||
    steps.map((d, i) =>
      d.appId === 'upscaler' && !videoScale(d) ? selectModel(d.appId, mode, priority, []) : models?.[i]
    );
  const plan =
    !run && persona && background && !problem && inputs.length === 1 ? editingPlan(steps, picks) : undefined;
  const mayStart = !run || (['stopped', 'failed'].includes(run.status) && canReconcile(run));
  const buttonLabel = run
    ? Object.keys(run.attempts).length
      ? run.steps[run.completed.length]?.appId === 'library'
        ? 'Resume Library save'
        : 'Check existing job'
      : 'Resume workflow'
    : paid
      ? 'Approve & run'
      : 'Run now';
  return (
    <div className="mt-3 min-w-0 space-y-3 rounded-2xl border border-amber-200/25 bg-black/15 p-3 text-xs text-zinc-300">
      <ol className="space-y-2">
        {steps.map((d, i) => {
          const meta = capability(d);
          return (
            <li key={i} className="flex items-start gap-2">
              <span className="shrink-0 text-amber-200">
                {(run?.completed.length || 0) > i ? '✓' : i + 1}
              </span>
              <div className="min-w-0 flex-1 break-words">
                <strong className="text-sm text-zinc-100">{workflowTitle(d)}</strong>
                <p>
                  {picks[i] || meta?.service || 'On device'}
                  {d.appId === 'voice-dub'
                    ? ' · ' +
                      dubTargets(d.prompt)
                        .map((c) => languageName(c))
                        .join(', ')
                    : ''}
                </p>
                {videoScale(d) && <p>Resamples the video while keeping the aspect ratio and audio.</p>}
                {d.prompt && <p className="mt-1 whitespace-pre-wrap text-zinc-400">{d.prompt}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {run && <Result run={run} />}
      {mayStart && (
        <>
          {!run && capability(steps[0])?.input[0] !== 'text' && (
            <label className="block space-y-1">
              <span className="block break-words">
                {inputs.length ? inputs.map((f) => f.name).join(', ') : 'Choose input'}
              </span>
              <input
                className="block w-full text-xs file:mr-2 file:rounded-lg file:bg-white/10 file:p-2 file:text-zinc-200"
                aria-label="Workflow input"
                type="file"
                multiple
                accept={capability(steps[0])
                  ?.input.map((m) => m + '/*')
                  .join(',')}
                onChange={(e) => {
                  attach(Array.from(e.target.files || []));
                  permit(false);
                }}
              />
            </label>
          )}
          {!run && needsModels && (
            <label className="flex items-center justify-between gap-2">
              Model priority
              <select
                className="rounded-lg bg-zinc-800 p-2"
                value={priority}
                onChange={(e) => choose(e.target.value as Priority)}
              >
                <option value="studio">Studio · {mode.quality}</option>
                <option value="economy">Lower cost</option>
                <option value="fast">Speed</option>
                <option value="premium">Quality</option>
              </select>
            </label>
          )}
          {permission && (
            <label className="flex items-start gap-2">
              <input type="checkbox" checked={authorized} onChange={(e) => permit(e.target.checked)} />I have
              permission to process these recordings and use the voices in this workflow.
            </label>
          )}
          {plan && background ? (
            <div className="space-y-2">
              <p className="text-zinc-300">
                Runs on the server. After approval, you can leave Studio and check progress later.
              </p>
              <AgentPlanApproval
                key={inputs[0].name + inputs[0].size + inputs[0].lastModified}
                steps={plan}
                fixed
                onApprove={(approval, chosen) => background(chosen, approval, inputs[0])}
              />
            </div>
          ) : (
            <>
              {paid && (
                <p className="text-amber-100">
                  {steps.some((d) => d.appId !== 'library' && capability(d)?.service)
                    ? 'Provider charges or Studio credits may apply. '
                    : ''}
                  Approval covers the steps shown above.
                </p>
              )}
              <p className="text-zinc-400">
                Progress and results stay on this device. Keep this tab open while processing.
              </p>
              {!run && (problem || modelError) && <p className="text-amber-200">{problem || modelError}</p>}
              <button
                className={gold}
                disabled={
                  !scope.owner ||
                  isLocalFlow(flowKey(scope)) ||
                  (!run && (!!problem || !!modelError || (needsModels && !models))) ||
                  (permission && !authorized)
                }
                onClick={() =>
                  beginFlow({
                    scope,
                    steps,
                    models: picks,
                    files: inputs,
                    permission: authorized,
                    confirmed: true,
                    persona,
                    resume: run,
                  })
                }
              >
                <Play size={15} />
                {buttonLabel}
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}

export function WorkflowHistory({
  runs,
  persona,
  useFile,
}: {
  runs: FlowRun[];
  persona?: Persona;
  useFile: (f: File) => void;
}) {
  const [open, set] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) {
      const dialog = ref.current!;
      dialog.showModal();
      return () => dialog.close();
    }
  }, [open]);
  const active = runs.filter((r) => r.status === 'running').length;
  const [confirm, clear] = useState('');
  if (!runs.length) return null;
  return (
    <>
      <button className={btn + ' text-[#E7C477]'} aria-label="Workflow history" onClick={() => set(true)}>
        <ListChecks size={16} />
        {active ? active + ' running' : 'Runs'}
      </button>
      {open &&
        createPortal(
          <dialog
            ref={ref}
            data-agent-picker=""
            onCancel={() => set(false)}
            aria-label="Workflow history"
            className="m-auto max-h-[85dvh] w-[min(94vw,600px)] overflow-y-auto rounded-2xl border border-white/15 bg-[#18181b] p-5 text-zinc-100 backdrop:bg-black/70"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Workflows on this device</h2>
              <button className={btn} onClick={() => set(false)} aria-label="Close workflows">
                <X size={17} />
              </button>
            </div>
            {runs.map((run) => (
              <article key={run.key} className="mt-4 border-t border-white/10 pt-4">
                <p className="text-xs text-zinc-400">{new Date(run.updated).toLocaleString()}</p>
                <WorkflowCard
                  scope={run.scope}
                  steps={run.steps}
                  files={run.source}
                  persona={persona}
                  run={run}
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  {run.completed.at(-1)?.files.map((file, j) => (
                    <button
                      key={j}
                      className={btn}
                      onClick={() => {
                        set(false);
                        useFile(file);
                      }}
                    >
                      Use {file.name}
                    </button>
                  ))}
                  {run.status !== 'running' && (
                    <button
                      className={btn}
                      onClick={() => {
                        if (confirm !== run.key) {
                          clear(run.key);
                          return;
                        }
                        void forgetFlow(run).catch(() => toast.error('Could not remove this run.'));
                        clear('');
                      }}
                    >
                      {confirm === run.key ? 'Confirm removal' : 'Remove from device'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </dialog>,
          document.body
        )}
    </>
  );
}
