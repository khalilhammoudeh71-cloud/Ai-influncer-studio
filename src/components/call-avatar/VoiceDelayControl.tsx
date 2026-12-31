import { useState, useSyncExternalStore } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { maxDelay } from './voiceDelay';
import { readDelay, saveDelay, watchDelay } from './voiceDelaySetting';
import './CallAvatar.css';

export function VoiceDelayControl({ floating = false, onAdjust }: { floating?: boolean; onAdjust?: () => void }) {
  const ms = useSyncExternalStore(watchDelay, readDelay);
  const [open, setOpen] = useState(false);
  return (
    <div className={floating ? 'voice-delay floating' : 'voice-delay'}>
      {(!floating || open) && (
        <div className="voice-delay-panel">
          <label>
            <span>Voice delay</span>
            <strong>{ms} ms</strong>
            <input type="range" min={0} max={maxDelay} step={20} value={ms}
              aria-label="Voice delay" aria-valuetext={ms + ' milliseconds'}
              onChange={event => { saveDelay(event.currentTarget.valueAsNumber); onAdjust?.(); }} />
          </label>
          <span>Increase if the voice comes first.</span>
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
