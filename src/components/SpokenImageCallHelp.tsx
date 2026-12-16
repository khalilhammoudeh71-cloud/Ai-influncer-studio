export type SpokenImageDraft = {
  prompt: string;
  model: string | null;
  confirm: () => void;
};

export function createSpokenImageDraft(
  prompt: string,
  model: string | null,
  isCurrentCall: () => boolean,
  submit: (confirmationId: string) => void,
): SpokenImageDraft {
  const confirmationId = crypto.randomUUID();
  let submitted = false;
  return {
    prompt, model,
    confirm: () => {
      if (submitted || !isCurrentCall()) return;
      submitted = true;
      submit(confirmationId);
    },
  };
}

export function SpokenImageCallHelp({ draft, dismiss }: { draft: SpokenImageDraft | null; dismiss: () => void }) {
  if (draft) return <div className="w-full max-w-sm shrink-0 rounded-xl border border-white/15 p-3 text-sm">
    <p className="break-words text-zinc-100">{draft.prompt}</p>
    <p className="mt-1 text-xs text-zinc-400">{draft.model || 'GPT Image 2.6 Flare · Seedream 5.5 if unavailable'} · Up to 2 credits</p>
    <div className="mt-3 flex justify-end gap-2">
      <button type="button" onClick={dismiss} className="rounded-lg px-3 py-2 text-zinc-300">Dismiss</button>
      <button type="button" onClick={draft.confirm} className="rounded-lg bg-[#e7c477] px-4 py-2 font-semibold text-black">Generate</button>
    </div>
  </div>;

  return <details className="w-full max-w-sm text-xs text-zinc-400">
    <summary className="cursor-pointer">Generate an image by voice</summary>
    <p className="mt-2">Say or type “Generate an image of a sunset by the sea,” then review the request and tap Generate.</p>
  </details>;
}
