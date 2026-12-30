import { useEffect, useState } from 'react';
import type { SpokenImagePrice } from '../../shared/spokenImageCommand';

export type SpokenImageDraft = {
  id: string;
  prompt: string;
  model: string | null;
  confirm: (prices: SpokenImagePrice[]) => void;
};

export function createSpokenImageDraft(
  prompt: string,
  model: string | null,
  isCurrentCall: () => boolean,
  submit: (confirmationId: string, prices: SpokenImagePrice[]) => void,
): SpokenImageDraft {
  const confirmationId = crypto.randomUUID();
  let submitted = false;
  return {
    id: confirmationId, prompt, model,
    confirm: prices => {
      if (submitted || !prices.length || !isCurrentCall()) return;
      submitted = true;
      submit(confirmationId, prices);
    },
  };
}

type ReviewProps = {
  draft: SpokenImageDraft;
  dismiss: () => void;
  quote: (model: string | null, requireReferences: boolean, signal: AbortSignal) => Promise<SpokenImagePrice[]>;
  requireReferences?: boolean;
};

function ReviewImage({ draft, dismiss, quote, requireReferences = true }: ReviewProps) {
  const [prices, setPrices] = useState<SpokenImagePrice[]>([]);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setPrices([]);
    setError('');
    quote(draft.model, requireReferences, controller.signal).then(result => {
      if (!controller.signal.aborted) setPrices(result);
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Could not check image pricing.');
    });
    return () => controller.abort();
  }, [draft, quote, requireReferences, attempt]);

  return <div className="w-full max-w-sm shrink-0 rounded-xl border border-white/15 p-3 text-sm">
    <p className="break-words text-zinc-100">{draft.prompt}</p>
    <div role="status" className="mt-1 text-xs text-zinc-300">
      {error ? <p>Image not submitted. {error}</p> : !prices.length ? 'Checking image price…' :
        prices.map(({id, name, credits}, index) => <p key={id}>{index ? 'If unavailable, ' : ''}{name} · {credits} {credits === 1 ? 'credit' : 'credits'}</p>)}
    </div>
    <div className="mt-3 flex justify-end gap-2">
      <button type="button" onClick={dismiss} className="rounded-lg px-3 py-2 text-zinc-300">Dismiss</button>
      {error
        ? <button type="button" onClick={() => setAttempt(value => value + 1)} className="rounded-lg px-3 py-2 text-[#e7c477]">Check again</button>
        : <button type="button" disabled={!prices.length} onClick={() => draft.confirm(prices)} className="rounded-lg bg-[#e7c477] px-4 py-2 font-semibold text-black disabled:opacity-50">Generate</button>}
    </div>
  </div>;
}

export function SpokenImageCallHelp({ draft, ...props }: Omit<ReviewProps, 'draft'> & { draft: SpokenImageDraft | null }) {
  if (draft) return <ReviewImage key={draft.id} draft={draft} {...props} />;
  return <details className="w-full max-w-sm text-xs text-zinc-400">
    <summary className="cursor-pointer">Generate an image by voice</summary>
    <p className="mt-2">Say or type “Generate an image of a sunset by the sea,” then review the request and tap Generate.</p>
  </details>;
}
