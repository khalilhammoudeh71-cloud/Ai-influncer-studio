import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Loader2 } from 'lucide-react';
import { authFetch } from '../services/imageService';
import { api } from '../services/apiService';
import { checkSpokenClone } from '../services/spokenClones';
import { getActiveStorageUserId } from '../utils/accountStorage';
import { cloneCue, openCloneMic } from '../utils/agentCloneMic';
import {
  callEngines,
  cloneDecision,
  describeClone,
  requestedCallClone,
  sampleMinimum,
  type CallEngine,
} from '../utils/agentCallClone';

type Source = 'studio' | 'native' | 'pilot';
type Phase = 'intro' | 'recording' | 'prompt' | 'listening' | 'checking' | 'sending' | 'done';
export type CloneReceipt = { engine: CallEngine; operation: string };
type Notice = {
  polls?: number;
  source: Source;
  engine: CallEngine;
  phase: Phase;
  text: string;
  seconds?: number;
  operation?: string;
  message: string;
};
type Run = { source: Source; controller: AbortController; resume: () => void; approved: boolean };
const discarded = 'Voice cloning canceled. I discarded the sample.';
const unknown = 'I couldn’t confirm the result. Check your saved voices before trying again.';

async function answer(audio: string, signal: AbortSignal) {
  const response = await authFetch('/api/voice-recognition/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ surface: 'super-agent', audio }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  if (!response.ok) throw new Error('I couldn’t verify your reply.');
  return cloneDecision(await response.json());
}

export function useAgentCallClone(
  scope: string,
  report: (id: string, text: string, receipt?: CloneReceipt) => void
) {
  const run = useRef<Run | null>(null);
  const [activeCall, setActiveCall] = useState<Source>();
  const [notice, setNotice] = useState<Notice>();
  const checks = useRef(new Set<string>());
  const current = useRef(scope);
  const busy = () => !!run.current;

  // Hangup and navigation must not restart an old microphone or play late cues.
  function end(source?: Source) {
    const active = run.current;
    if (active && (!source || active.source === source)) {
      run.current = null;
      setActiveCall(undefined);
      active.controller.abort();
    }
    setNotice((prev) => (!source || prev?.source === source ? undefined : prev));
  }
  useEffect(() => {
    current.current = scope;
    return () => {
      current.current = '';
      end();
    };
  }, [scope]);
  useEffect(() => {
    if (activeCall || notice?.phase !== 'done' || !notice.operation || !notice.polls) return;
    const timer = setTimeout(
      () =>
        void refresh(
          notice.message,
          { engine: notice.engine, operation: notice.operation! },
          notice.polls! - 1
        ),
      5000
    );
    return () => clearTimeout(timer);
  }, [activeCall, notice]);

  function start(text: string, source: Source, pause: () => () => void) {
    const requested = requestedCallClone(text);
    if (!requested) return false;
    const engine: CallEngine = requested;
    if (run.current || current.current !== scope) return true;
    const owner = getActiveStorageUserId();
    const message = crypto.randomUUID();
    const provider = callEngines[engine];
    const active: Run = { source, controller: new AbortController(), approved: false, resume: () => {} };
    const signal = active.controller.signal;
    run.current = active;
    setActiveCall(source);
    const valid = () =>
      run.current === active &&
      current.current === scope &&
      getActiveStorageUserId() === owner &&
      !signal.aborted;
    const guard = () => {
      if (!valid()) throw new Error('This call has ended.');
    };
    function show(phase: Phase, text: string, seconds?: number, operation?: string, polls = 0) {
      guard();
      setNotice({ source, engine, phase, text, seconds, operation, message, polls });
    }
    async function finish(text: string, spoken = text, operation?: string, polls = 0) {
      show('done', text, undefined, operation, polls);
      report(message, text, operation ? { engine, operation } : undefined);
      await cloneCue(spoken, signal);
    }
    async function enroll() {
      if (!owner) {
        await finish('Sign in to clone your voice.');
        return;
      }
      const intro =
        'I’ll ask before sending your mic recording to ' + provider +
        '. Speak naturally for at least fifteen seconds, then pause for two seconds. Start now.';
      show('intro', intro);
      const mic = await openCloneMic(signal);
      let sample: string;
      try {
        guard();
        await cloneCue(intro, signal);
        show('recording', 'Speak now. Tell me about your day.', 0);
        sample = await mic.record('sample', (seconds, ready) => {
          if (!valid()) {
            active.controller.abort();
            return;
          }
          show(
            'recording',
            ready
              ? 'Pause for two seconds to finish, or keep talking.'
              : seconds
                ? 'Keep talking naturally. Only your voice should be audible.'
                : 'Speak now. Tell me about your day.',
            seconds
          );
        });
        for (let attempt = 0; attempt < 2; attempt++) {
          const prompt =
            (attempt ? 'I didn’t catch that. ' : '') +
            'Cloning may use credits or a voice slot. To send your own voice to ' +
            provider +
            ' for cloning, say “Yes, clone my voice” or “Cancel”.';
          show('prompt', prompt);
          await cloneCue(prompt, signal);
          show('listening', 'Say “Yes, clone my voice” or “Cancel”.');
          const reply = await mic.record('decision');
          show('checking', 'Checking your answer…');
          const decision = await answer(reply, signal);
          guard();
          if (decision === 'approve') {
            active.approved = true;
            break;
          }
          if (decision === 'cancel') break;
        }
      } finally {
        mic.close();
      }
      if (!active.approved) {
        await finish(discarded);
        return;
      }
      const name =
        'My voice · ' +
        new Date().toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit',
        });
      show('sending', 'Creating “' + name + '” with ' + provider + '…');
      report(
        message,
        'You approved a ' +
          provider +
          ' voice clone. Check your saved voices for “' +
          name +
          '” before retrying.'
      );
      const result = await api.voice.cloneFromCall(engine, name, sample, active.approved, {
        owner,
        signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
      });
      guard();
      const status = describeClone(engine, result);
      await finish(
        status.text,
        result.status === 'ready' && result.voiceId
          ? 'Your voice clone is ready. I’ve kept the current call voice.'
          : status.text,
        status.pending ? result.id : undefined,
        result.status === 'processing' ? 6 : 0
      );
    }
    void (async () => {
      try {
        active.resume = pause();
        await enroll();
      } catch (error) {
        if (!valid()) return;
        const failure = error as Error & { status?: number };
        const text = active.approved
          ? failure.status && failure.status >= 400 && failure.status < 500
            ? failure.message
            : unknown
          : (failure.name === 'NotAllowedError'
              ? 'Microphone access is blocked.'
              : failure.message?.startsWith('I ')
                ? failure.message
                : 'I couldn’t record your microphone.') + ' No clone was submitted.';
        await finish(text).catch(() => {});
      } finally {
        if (run.current === active) {
          const resume = current.current === scope && getActiveStorageUserId() === owner;
          run.current = null;
          setActiveCall(undefined);
          if (resume) active.resume();
        }
      }
    })();
    return true;
  }
  function cancel() {
    const active = run.current;
    if (!active || active.approved) return;
    run.current = null;
    active.controller.abort();
    setActiveCall(undefined);
    active.resume();
    if (notice && current.current === scope) {
      report(notice.message, discarded);
      setNotice({ ...notice, phase: 'done', text: discarded });
    }
  }
  async function refresh(message: string, receipt: CloneReceipt, polls = 0) {
    const owner = getActiveStorageUserId();
    if (!owner || !receipt.operation || checks.current.has(message) || current.current !== scope) return;
    checks.current.add(message);
    let text: string,
      pending = true;
    try {
      const { result } = await checkSpokenClone(receipt.engine, receipt.operation);
      ({ text, pending } = describeClone(receipt.engine, result));
      if (result.status !== 'processing') polls = 0;
    } catch {
      text = 'Status is unavailable. Check again later.';
      polls = 0;
    } finally {
      checks.current.delete(message);
    }
    if (current.current !== scope || owner !== getActiveStorageUserId()) return;
    setNotice((old) =>
      old?.message === message
        ? { ...old, text, polls, operation: pending ? receipt.operation : undefined }
        : old
    );
    report(message, text, pending ? receipt : undefined);
  }
  return { start, end, busy, activeCall, notice, cancel, refresh };
}

export type AgentCallClone = ReturnType<typeof useAgentCallClone>;
export function CallClonePanel({ clone, source }: { clone: AgentCallClone; source: Source }) {
  const item = clone.notice;
  if (item?.source !== source)
    return (
      <p className="text-center text-xs text-zinc-400">Say “Clone my voice” to record a fresh sample.</p>
    );
  const { phase, engine, text, seconds } = item;
  return (
    <section
      aria-label="Voice cloning"
      className="mx-auto w-full max-w-sm space-y-3 rounded-2xl border border-[#E7C477]/25 bg-zinc-900 p-4 text-left text-sm text-white"
    >
      <div className="flex items-center gap-2 font-semibold text-[#E7C477]">
        {phase === 'sending' || phase === 'checking' ? (
          <Loader2 aria-hidden size={17} className="animate-spin" />
        ) : (
          <AudioLines aria-hidden size={17} />
        )}
        Voice clone · {callEngines[engine]}
        {phase === 'recording' && (
          <span className="ml-auto text-xs tabular-nums text-white">{seconds}s / 60s</span>
        )}
      </div>
      <p role="status">{text}</p>
      {phase === 'recording' && (
        <>
          <progress
            aria-label="Sample duration"
            value={seconds}
            max={60}
            className="h-1.5 w-full accent-amber-200"
          />
          <p className="text-xs text-zinc-400">Aim for {sampleMinimum}–60 seconds in a quiet room.</p>
        </>
      )}
      {phase === 'prompt' || phase === 'listening' ? (
        <p className="text-xs text-zinc-400">
          ElevenLabs transcribes your answer. Confirm only if this is your own voice. Cloning may use credits
          or a voice slot.
        </p>
      ) : null}
      {phase === 'done' && item.operation && (
        <button
          type="button"
          className="rounded-lg bg-amber-200 px-3 py-2 font-medium text-black"
          onClick={() => void clone.refresh(item.message, { engine, operation: item.operation! })}
        >
          Check status
        </button>
      )}
      {phase !== 'done' && phase !== 'sending' && !item.operation && (
        <button type="button" onClick={clone.cancel} className="rounded-lg bg-white/10 px-3 py-2">
          Cancel recording
        </button>
      )}
    </section>
  );
}
