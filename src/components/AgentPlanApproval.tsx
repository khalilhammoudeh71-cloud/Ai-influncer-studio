import React, { useState } from 'react';
import { authFetch, fetchAllModelTypes } from '../services/imageService';
import { chooseShot, type Priority } from '../utils/agentWorkflow';
import { useMode } from './StudioRouting';
export type PlanApproval = { budgetCredits: number; visualReview: boolean; firstShotReview?: boolean };
export function AgentPlanApproval({
  steps,
  onApprove,
  fixed = false,
}: {
  steps: any[];
  onApprove: (approval: PlanApproval, steps: any[]) => void;
  fixed?: boolean;
}) {
  const mode = useMode();
  const [strategy, setStrategy] = useState<Priority | 'planned'>('planned');
  const [selected, select] = useState<any[]>([]);
  const [quote, setQuote] = useState<any>(null);
  const [quotedPlan, setQuotedPlan] = useState('');
  const [limit, setLimit] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fingerprint = JSON.stringify([steps, strategy, mode]);
  const current = quotedPlan === fingerprint ? quote : null;
  const allowance = Number(limit);
  const firstShotCredits = current?.steps[0]
    ? current.steps[0].credits - (current.providerChargesApply ? 0 : current.steps[0].reviewCredits)
    : 0;
  const valid = Number.isSafeInteger(allowance) && allowance >= 1 && allowance <= 100000;
  async function estimate() {
    setBusy(true);
    setError('');
    try {
      const catalog = strategy === 'planned' ? undefined : await fetchAllModelTypes();
      const chosen = steps.map((step) => {
        if (!catalog || strategy === 'planned') return step;
        const modelId = chooseShot(step, strategy, mode, catalog);
        if (!modelId) throw Error('No compatible alternative was found. Use the planned models.');
        return { ...step, params: { ...step.params, modelId } };
      });
      const response = await authFetch('/api/agent-runs/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ steps: chosen }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Estimate unavailable');
      setQuote(data);
      select(chosen);
      setQuotedPlan(fingerprint);
      setLimit(String(data.recommendedLimit));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Estimate unavailable');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="min-w-0 space-y-3 rounded-xl border border-white/15 p-3 text-sm text-zinc-300">
      {!fixed && (
        <label className="flex flex-wrap items-center justify-between gap-2">
          Model selection
          <select
            value={strategy}
            disabled={busy}
            onChange={(e) => {
              setStrategy(e.target.value as Priority | 'planned');
              setError('');
              setQuotedPlan('');
            }}
            className="min-h-10 max-w-full rounded-lg bg-zinc-800 px-2"
          >
            <option value="planned">Keep planned models</option>
            <option value="studio">Studio preference</option>
            <option value="economy">Lower cost</option>
            <option value="fast">Prefer fast models</option>
            <option value="premium">Prefer quality</option>
          </select>
        </label>
      )}
      {current && (
        <>
          <p className="font-medium text-zinc-100">Review this plan</p>
          {current.steps.map((s: any) => (
            <p className="break-all text-xs text-zinc-300" key={s.index}>
              {s.index + 1}. {s.model} · {s.usageCredits} credits
            </p>
          ))}
          <p>
            {current.providerChargesApply
              ? 'Creator account: no account credits charged. Provider charges still apply.'
              : `Estimated ${current.estimatedCredits} credits · Balance ${current.balance}`}
          </p>
          <p>
            Estimated provider generation cost:{' '}
            {Number.isFinite(current.estimatedProviderCostUsd)
              ? `$${current.estimatedProviderCostUsd.toFixed(3)} USD`
              : 'unavailable'}
            . Review, chat and retries are additional; final billing may differ.
          </p>
          <details className="text-xs">
            <summary className="cursor-pointer py-2">Cost by step</summary>
            {current.steps.map((s: any) => (
              <p key={s.index}>
                Step {s.index + 1}:{' '}
                {Number.isFinite(s.providerCostUsd)
                  ? `$${s.providerCostUsd.toFixed(3)} estimated generation · `
                  : ''}
                {s.usageCredits} credits, including {s.reviewCredits} for visual review (estimate)
              </p>
            ))}
          </details>
          <label className="block">
            Task allowance (credits)
            <input
              aria-label="Task allowance in credits"
              type="number"
              min={1}
              max={100000}
              step={1}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              className="mt-1 block min-h-11 w-full rounded-lg border border-white/15 bg-zinc-900 px-3 text-zinc-100 sm:max-w-48"
            />
          </label>
          <p className="text-xs text-zinc-400">
            Every attempt reserves from this limit, including refunded attempts. Image checks use 1 credit; AI
            repair analysis uses 3. The plan stops before starting work that exceeds your allowance. You can
            raise it later.
          </p>
          <p className="text-xs text-zinc-400">
            This limits studio credits for this plan, including on creator accounts. It is not a cap on
            provider invoices or earlier planning/chat usage.
          </p>
          <p className="text-xs text-zinc-400">
            Images are checked against your instructions. Uncertain results pause for your review. Videos
            require playback and your acceptance.
          </p>
          {!valid && (
            <p role="alert" className="text-amber-200">
              Choose a whole number from 1 to 100,000.
            </p>
          )}
          {valid && allowance < current.estimatedUsage && (
            <p className="text-amber-200">This is below the estimate. The plan may stop before finishing.</p>
          )}
          {current.insufficientCredits && (
            <p className="text-amber-200">Add account credits before starting.</p>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-xs text-amber-200">
          {error}. No generation was started.
        </p>
      )}
      {!current ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void estimate()}
          className="min-h-11 w-full rounded-lg bg-[#E7C477] px-4 py-2 text-sm text-black disabled:opacity-50"
        >
          {busy ? 'Checking cost…' : 'Review cost & allowance'}
        </button>
      ) : (
        <button
          type="button"
          disabled={!valid || current.insufficientCredits}
          onClick={() => onApprove({ budgetCredits: allowance, visualReview: true }, selected)}
          className="min-h-11 w-full rounded-lg bg-[#E7C477] px-4 py-2 text-sm text-black disabled:opacity-50"
        >
          Approve &amp; run plan
        </button>
      )}
      {current && steps.length > 1 && (
        <div className="space-y-1">
          <button
            type="button"
            disabled={!valid || firstShotCredits > current.balance}
            onClick={() =>
              onApprove({ budgetCredits: allowance, visualReview: true, firstShotReview: true }, selected)
            }
            className="min-h-11 w-full rounded-lg border border-[#E7C477]/50 px-4 py-2 text-sm text-[#E7C477] disabled:opacity-50"
          >
            Generate first shot and pause
          </button>
          <p className="text-xs text-zinc-400">
            Review the first result and approve it before the remaining steps start.
          </p>
        </div>
      )}
    </div>
  );
}
