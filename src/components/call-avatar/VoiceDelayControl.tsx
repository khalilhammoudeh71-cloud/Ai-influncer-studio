import { useId, useState, useSyncExternalStore } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { maxDelay } from './voiceDelay';
import { readAutoSync, readDelay, saveAutoSync, saveDelay, watchDelay } from './voiceDelaySetting';
import './CallAvatar.css';

const step = 5;

type Props = { testing?: boolean; floating?: boolean; onAdjust?: () => void; autoDelay?: number; toggleAuto?: () => void };

export function VoiceDelayControl({ testing, floating = false, onAdjust, autoDelay, toggleAuto }: Props) {
  const manual = useSyncExternalStore(watchDelay, readDelay);
  const preference = useSyncExternalStore(watchDelay, readAutoSync);
  const automatic = floating ? autoDelay !== undefined : preference;
  const ms = autoDelay ?? manual;
  const [open, setOpen] = useState(false);
  const id = useId();
  function adjust(value: number) {
    saveDelay(Math.max(0, Math.min(maxDelay, value)));
    onAdjust?.();
  }
  return (
    <div className={floating ? 'voice-delay floating' : 'voice-delay'}>
      {(!floating || open) && (
        <div className="voice-delay-panel">
          <label htmlFor={id}>
            <span>Voice delay</span>
            <strong>{ms} ms</strong>
          </label>
          <div className="voice-delay-steps">
            <button type="button" disabled={ms <= 0} onClick={() => adjust(ms - step)}
              aria-label="Decrease voice delay by 5 ms">−5</button>
            <input id={id} type="range" min={0} max={maxDelay} step={step} value={ms}
              aria-label="Voice delay" aria-valuetext={ms + ' milliseconds'}
              onChange={event => adjust(event.currentTarget.valueAsNumber)} />
            <button type="button" disabled={ms >= maxDelay} onClick={() => adjust(ms + step)}
              aria-label="Increase voice delay by 5 ms">+5</button>
          </div>
          <button type="button" disabled={testing} aria-pressed={automatic}
            onClick={toggleAuto || (() => saveAutoSync(!automatic))}>
            Auto sync {automatic ? 'on' : 'off'}
          </button>
          {!floating && <span>{automatic
            ? 'Moving the slider locks the delay for previews and calls.'
            : 'Fixed delay for previews and calls. Increase it if the voice comes first.'}</span>}
        </div>
      )}
      {floating && (
        <button type="button" aria-expanded={open} aria-label="Adjust lip sync" onClick={() => setOpen(!open)}>
          <SlidersHorizontal aria-hidden /> {open ? 'Done' : 'Sync'}
        </button>
      )}
    </div>
  );
}
