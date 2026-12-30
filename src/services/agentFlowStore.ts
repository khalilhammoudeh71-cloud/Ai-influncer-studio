import { executeFlow, flowKey, interrupted, type FlowRun, type RunScope } from '../utils/agentFlowRun';
import { getActiveStorageUserId } from '../utils/accountStorage';
import type { AppDraft } from '../../shared/agentApps';
import type { Persona } from '../types';
import { workflowTitle } from '../utils/agentWorkflow';
import toast from 'react-hot-toast';

const running = new Map<string, AbortController>();
const records = new Map<string, FlowRun>();
const listeners = new Set<() => void>();
let version = 0;
function changed() {
  version++;
  for (const f of listeners) f();
}
function publish(r: FlowRun) {
  records.set(r.key, r);
  changed();
}
export const flowVersion = () => version;
export function subscribeFlows(f: () => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}
export function projectFlows(owner: string, project: string, persona: string) {
  return [...records.values()]
    .filter((r) => r.scope.owner === owner && r.scope.project === project && r.scope.persona === persona)
    .sort((a, b) => b.updated - a.updated);
}

function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('studio-agent-workflows', 1);
    request.onupgradeneeded = () => {
      request.result
        .createObjectStore('workflow', { keyPath: 'key' })
        .createIndex('scope', ['scope.owner', 'scope.project', 'scope.persona']);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function storage<T>(action: (store: IDBObjectStore) => IDBRequest<T>, write = false) {
  const db = await database();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('workflow', write ? 'readwrite' : 'readonly');
      const op = action(tx.objectStore('workflow'));
      tx.oncomplete = () => resolve(op.result);
      tx.onerror = tx.onabort = () =>
        reject(tx.error || Error('Unable to store this workflow on the device.'));
    });
  } finally {
    db.close();
  }
}
const channel =
  typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('studio-workflow-state')
    : undefined;
channel?.addEventListener('message', async ({ data }) => {
  if (typeof data !== 'string' || running.has(data) || !getActiveStorageUserId()) return;
  const stored = await storage((store) => store.get(data)).catch(() => null);
  if (stored?.scope.owner === getActiveStorageUserId()) {
    if (stored.updated >= (records.get(data)?.updated || 0)) publish(stored);
  } else if (records.has(data)) {
    records.delete(data);
    changed();
  }
});
async function checkpoint(r: FlowRun) {
  await storage((store) => store.put(r), true);
  channel?.postMessage(r.key);
}
const lockName = (key: string) => 'studio-actions:' + key;
export async function restoreFlows(owner: string, project: string, persona: string) {
  if (!owner || !globalThis.indexedDB) return;
  const saved: FlowRun[] = await storage((store) => store.index('scope').getAll([owner, project, persona]));
  const held = await navigator.locks?.query().catch(() => undefined);
  for (const r of saved) {
    if (getActiveStorageUserId() !== owner || running.has(r.key) || r.key !== flowKey(r.scope)) continue;
    if ((records.get(r.key)?.updated || 0) > r.updated) continue;
    records.set(r.key, held?.held?.some((l) => l.name === lockName(r.key)) ? r : interrupted(r));
  }
  changed();
}
export function stopFlow(key: string) {
  running.get(key)?.abort();
}
export function isLocalFlow(key: string) {
  return running.has(key);
}
export async function forgetFlow(r: FlowRun) {
  if (r.status === 'running' || getActiveStorageUserId() !== r.scope.owner || running.has(r.key)) return;
  await navigator.locks.request(lockName(r.key), { ifAvailable: true }, async (lock) => {
    if (!lock) throw Error('This workflow is running in another tab.');
    const current = await storage((store) => store.get(r.key));
    if (current && current.updated !== r.updated)
      throw Error('The workflow changed. Refresh before removing it.');
    if (getActiveStorageUserId() !== r.scope.owner) return;
    await storage((store) => store.delete(r.key), true);
    records.delete(r.key);
    changed();
    channel?.postMessage(r.key);
  });
}
export function beginFlow(options: {
  scope: RunScope;
  steps: AppDraft[];
  models: (string | undefined)[];
  files: File[];
  persona?: Persona;
  permission: boolean;
  confirmed: boolean;
  resume?: FlowRun;
}) {
  const { scope, steps, models, files, permission, confirmed, resume } = options;
  const key = flowKey(scope);
  if (running.has(key)) return;
  const control = new AbortController();
  running.set(key, control);
  async function run() {
    if (scope.owner !== getActiveStorageUserId()) return;
    const saved: FlowRun | undefined = await storage((store) => store.get(key));
    if (saved && (!resume || saved.updated !== resume.updated || saved.status === 'done')) {
      publish(interrupted(saved));
      return;
    }
    if (resume && (!saved || resume.key !== key))
      throw Error('This workflow changed. Reopen it before continuing.');
    const current: FlowRun = saved || {
      scope,
      key,
      steps,
      models,
      source: files,
      completed: [],
      attempts: {},
      status: 'running',
      stage: 'Preparing',
      updated: Date.now(),
    };
    const { performAction, inspectProduct } = await import('./agentActions');
    const result = await executeFlow(current, {
      perform: performAction,
      inspect: inspectProduct,
      persist: checkpoint,
      report: publish,
      signal: control.signal,
      owner: getActiveStorageUserId,
      persona: options.persona,
      permission,
      confirmed,
    });
    if (scope.owner !== getActiveStorageUserId()) return;
    const name = workflowTitle(current.steps[0]);
    if (result.status === 'done') toast.success(name + ' complete. Results are in Super Agent.');
    else if (result.status === 'failed') toast.error(name + ' needs attention. Open Super Agent to review.');
  }
  // A run is owned by its originating turn, not a mounted React component.
  // Retain work across navigation and acquire a cross-tab lock before dispatch.
  const task = navigator.locks
    ? navigator.locks.request(lockName(key), { ifAvailable: true }, (lock) => (lock ? run() : undefined))
    : Promise.reject(Error('This browser cannot safely coordinate workflows across tabs.'));
  void task
    .catch((e) => {
      if (scope.owner === getActiveStorageUserId())
        toast.error(e instanceof Error ? e.message : 'Unable to start this workflow.');
    })
    .finally(() => {
      running.delete(key);
      changed();
    });
  changed();
}
