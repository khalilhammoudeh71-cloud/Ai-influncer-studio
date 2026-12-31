import { useId, useState, useSyncExternalStore } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { maxDelay } from './voiceDelay';
import { readDelay, saveDelay, watchDelay } from './voiceDelaySetting';
import './CallAvatar.css';

const step = 5;

type Props = { floating?: boolean; onAdjust?: () => void; autoDelay?: number; toggleAuto?: () => void };

export function VoiceDelayControl({ floating = false, onAdjust, autoDelay, toggleAuto }: Props) {
  const manual = useSyncExternalStore(watchDelay, readDelay);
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
          {toggleAuto ? <button type="button" aria-pressed={autoDelay !== undefined} onClick={toggleAuto}>
            Auto sync {autoDelay !== undefined ? 'on' : 'off'}
          </button> : <span>Auto sync uses this as the minimum delay. Adjust during playback to switch to manual.</span>}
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
