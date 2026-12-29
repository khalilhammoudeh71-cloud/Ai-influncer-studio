import {useEffect, useRef, useState} from 'react';
import {Settings, X} from 'lucide-react';
import type {CallPreferences} from '../../shared/voiceCallPreferences';
import type {GrokNativeCall} from '../utils/grokNativeCall';
import {GrokDeliveryControls} from './GrokDeliveryControls';

type ListeningProps = {
  preferences: CallPreferences;
  holdToSpeak: boolean;
  updatePreferences: (next: CallPreferences) => void;
};

export function GrokListeningControls({preferences, holdToSpeak, updatePreferences}: ListeningProps) {
  return <>
    <label className="block text-sm text-zinc-300">Microphone sensitivity
      <select className="mt-2 w-full rounded-xl border border-white/15 bg-zinc-800 px-3 py-2.5 text-sm text-white" value={preferences.grokMicSensitivity ?? 'normal'}
        onChange={event => updatePreferences({...preferences, grokMicSensitivity: event.target.value as CallPreferences['grokMicSensitivity']})}>
        <option value="high">High · soft speech</option>
        <option value="normal">Normal · everyday speech</option>
        <option value="low">Low · noisy rooms</option>
      </select>
    </label>
    <p className="text-xs text-zinc-400">{preferences.nearMic && !holdToSpeak
      ? 'Background speech filtering turns off automatic microphone gain.'
      : 'Automatic microphone gain requested. High sensitivity can also pick up nearby voices.'}</p>
    <label className="block text-sm text-zinc-300">Pause before replying · {((preferences.grokPauseMs ?? 500) / 1000).toFixed(2)} s
      <input type="range" min={500} max={1500} step={50} value={preferences.grokPauseMs ?? 500}
        aria-label="Pause before replying" aria-valuetext={String(preferences.grokPauseMs ?? 500) + ' milliseconds'}
        className="block w-full accent-[#E7C477]" onChange={event => updatePreferences({...preferences, grokPauseMs: event.target.valueAsNumber})}/>
      <span className="block text-xs text-zinc-400">Increase this if Grok interrupts you mid-sentence.</span>
    </label>
  </>;
}

type Props = Omit<ListeningProps, 'updatePreferences'> & {
  session: GrokNativeCall;
  save: (next: CallPreferences) => boolean;
};

export function LiveGrokSettings({session, preferences, holdToSpeak, save}: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(preferences);
  const [state, setState] = useState<'idle'|'pending'|'saved'|'failed'|'temporary'>('idle');
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const revision = useRef(0);
  const awaitingProvider = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => {
    revision.current++;
    window.clearTimeout(timer.current);
  }, [session]);

  function close() {
    setOpen(false);
    trigger.current?.focus({preventScroll:true});
  }

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); close(); }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open]);

  function change(next: CallPreferences) {
    session.setTone(next.grokDelivery?.tone);
    setDraft(next);
    setState('pending');
    const current = ++revision.current;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      const localOnly = !awaitingProvider.current &&
        next.grokMicSensitivity === preferences.grokMicSensitivity && next.grokPauseMs === preferences.grokPauseMs &&
        next.grokDelivery?.speed === preferences.grokDelivery?.speed &&
        next.grokDelivery?.reasoning === preferences.grokDelivery?.reasoning &&
        next.grokDelivery?.style === preferences.grokDelivery?.style;
      awaitingProvider.current = !localOnly;
      const confirmed = localOnly || await session.updateSettings(next);
      if (current !== revision.current) return;
      if (!confirmed) { session.setTone(preferences.grokDelivery?.tone); setState('failed'); return; }
      awaitingProvider.current = false;
      setState(save(next) ? 'saved' : 'temporary');
    }, 200);
  }

  return <div ref={root}>
    <button ref={trigger} type="button" title="Live voice settings" aria-label="Live voice settings"
      aria-expanded={open} onClick={()=>setOpen(!open)}
      className="inline-flex size-11 items-center justify-center rounded-xl hover:bg-white/10 aria-expanded:bg-white/10">
      <Settings size={18} className={state === 'failed' ? 'text-amber-300' : 'text-emerald-300'}/>
    </button>
    {open && <section aria-label="Live Grok settings"
      className="absolute right-2 top-full z-30 mt-1 flex max-h-[50dvh] w-[min(23rem,95%)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#1c1d22] text-sm shadow-2xl">
      <div className="shrink-0 border-b border-white/10 px-4 pb-3">
        <div className="flex items-center justify-between">
          <strong>Live voice settings</strong>
          <button type="button" aria-label="Close live settings" className="grid size-11 place-items-center" onClick={close}><X size={17}/></button>
        </div>
        <div role="status" className="text-xs text-zinc-300">
          {state === 'idle' && 'Changes apply automatically to upcoming replies.'}
          {state === 'pending' && 'Applying changes…'}
          {state === 'saved' && <span className="text-emerald-300">Settings saved · reply style is a suggestion</span>}
          {state === 'temporary' && 'Applied to this call. Couldn’t save for future calls.'}
          {state === 'failed' && <span className="text-amber-300">Grok didn’t confirm these changes. <button type="button" className="underline" onClick={()=>change(draft)}>Retry</button></span>}
        </div>
      </div>
      <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-3">
        <GrokDeliveryControls live value={draft.grokDelivery} onChange={grokDelivery=>change({...draft,grokDelivery})}/>
        <GrokListeningControls preferences={draft} holdToSpeak={holdToSpeak} updatePreferences={change}/>
      </div>
    </section>}
  </div>;
}
