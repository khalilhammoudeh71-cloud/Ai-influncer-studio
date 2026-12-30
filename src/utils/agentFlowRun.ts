import type { Persona } from '../types';
import type { AppDraft } from '../../shared/agentApps';
import { actions, capability, workflowTitle, workflowProblem, type Product } from './agentWorkflow';
import type { ActionContext } from '../services/agentActions';

export type RunScope = { owner: string; project: string; persona: string; message: string };
export const flowKey = (scope: RunScope) =>
  JSON.stringify([scope.owner, scope.project, scope.persona, scope.message]);
export type FlowRun = {
  key: string;
  scope: RunScope;
  steps: AppDraft[];
  models: (string | undefined)[];
  source: File[];
  completed: Product[];
  attempts: Record<string, string>;
  status: 'running' | 'stopped' | 'failed' | 'done';
  stage: string;
  error?: string;
  updated: number;
};
export function requiresApproval(steps: AppDraft[]) {
  return steps.some((d) => !!capability(d)?.service);
}
export function canReconcile(run: FlowRun) {
  const step = run.steps[run.completed.length];
  return !Object.keys(run.attempts).length || ['voice-dub', 'voice-isolate', 'library'].includes(step?.appId);
}
export const interrupted = (r: FlowRun): FlowRun =>
  r.status === 'running'
    ? {
        ...r,
        status: 'failed',
        stage: 'Interrupted',
        error: 'Interrupted before this step was confirmed. Check existing jobs before any new submission.',
      }
    : r;

type Controls = {
  signal: AbortSignal;
  persona?: Persona;
  owner: () => string | null;
  confirmed: boolean;
  permission: boolean;
  report: (r: FlowRun) => void;
  persist: (r: FlowRun) => Promise<void>;
  perform: (d: AppDraft, p: Product, c: ActionContext) => Promise<Product>;
  inspect: (d: AppDraft, p: Product) => Promise<void>;
};
export async function executeFlow(initial: FlowRun, opt: Controls) {
  let run = initial;
  const check = () => {
    opt.signal.throwIfAborted();
    if (opt.owner() !== run.scope.owner) throw Error('Account changed. The workflow has stopped.');
  };
  const update = (patch: Partial<FlowRun>) => {
    run = { ...run, ...patch, updated: Date.now() };
    opt.report(run);
  };
  const checkpoint = async (patch: Partial<FlowRun>) => {
    const next = { ...run, ...patch, updated: Date.now() };
    // Preserve a checked output for download even if device storage runs out.
    // Do not report a dispatch or completion until its checkpoint is durable.
    if (patch.completed) update(patch);
    await opt.persist(next);
    run = next;
    opt.report(run);
  };
  check();
  if (run.status === 'done') return run;
  if ((opt.persona?.id || '') !== run.scope.persona) throw Error('Select the original persona.');
  if (!run.steps.length || !canReconcile(run))
    throw Error('Check the original submission in Studio before starting another.');
  if (requiresApproval(run.steps) && !opt.confirmed) throw Error('Review the workflow before starting.');
  if (run.steps.some((s) => actions.get(s.appId)?.permission) && !opt.permission)
    throw Error('Confirm permission for the recording.');
  const invalid = workflowProblem(run.steps, run.source, !!opt.persona);
  if (invalid) throw Error(invalid);
  let input: Product = run.completed.at(-1) || { files: run.source };
  try {
    for (let i = run.completed.length; i < run.steps.length; i++) {
      const d = run.steps[i];
      check();
      await checkpoint({ status: 'running', stage: workflowTitle(d), error: undefined });
      const attempts = { ...run.attempts };
      check();
      const out = await opt.perform(d, input, {
        source: run.source,
        signal: opt.signal,
        persona: opt.persona,
        model: run.models[i],
        check,
        attempts,
        progress: (stage) => {
          if (run.status === 'running' && run.completed.length === i && stage !== run.stage)
            update({ stage });
        },
        async submit(key, id) {
          check();
          if (!opt.confirmed || !capability(d)?.service || attempts[key])
            throw Error('Duplicate or unapproved submission prevented.');
          attempts[key] = id;
          await checkpoint({ attempts: { ...attempts } });
          check();
        },
      });
      update({ stage: 'Checking output' });
      await opt.inspect(d, out);
      input = out;
      // Even when stopped during an in-flight provider call, retain a verified
      // result. Never start the next step without checking cancellation again.
      await checkpoint({ completed: [...run.completed, out], attempts: {}, stage: 'Output checked' });
    }
    await checkpoint({ status: 'done', stage: 'Completed', source: [], error: undefined });
  } catch (e) {
    const stopped = opt.signal.aborted || opt.owner() !== run.scope.owner;
    update({
      status: stopped ? 'stopped' : 'failed',
      stage: stopped ? 'Stopped' : 'Needs attention',
      error: stopped
        ? 'Stopped before the next step. A submitted job may still finish.'
        : e instanceof Error
          ? e.message
          : 'The step did not finish.',
    });
    await opt.persist(run).catch(() => {
      update({
        error:
          'Unable to save progress on this device. Keep Studio open and check existing jobs before retrying.',
      });
    });
  }
  return run;
}
