import { useId, useState, useSyncExternalStore } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { maxDelay, speechLeadIn } from './voiceDelay';
import { maxPictureDelay } from './pictureDelay';
import { readAutoSync, readOffset, saveAutoSync, saveDelay, watchDelay } from './voiceDelaySetting';
import './CallAvatar.css';

const step = 5;

type Props = { testing?: boolean; floating?: boolean; onAdjust?: () => void; autoDelay?: number; toggleAuto?: () => void };

export function VoiceDelayControl({ testing, floating = false, onAdjust, autoDelay, toggleAuto }: Props) {
  const manual = useSyncExternalStore(watchDelay, readOffset);
  const preference = useSyncExternalStore(watchDelay, readAutoSync);
  const automatic = preference;
  const [videoAtZero, chooseVideo] = useState(false);
  const offset = automatic ? autoDelay ?? speechLeadIn : manual;
  const picture = offset < 0 || (!automatic && offset === 0 && videoAtZero);
  const ms = Math.abs(offset);
  const maximum = picture ? maxPictureDelay : maxDelay;
  const track = picture ? 'video' : 'voice';
  const [open, setOpen] = useState(false);
  const id = useId();
  function adjust(value: number, video = picture) {
    chooseVideo(video);
    const bounded = Math.max(0, Math.min(video ? maxPictureDelay : maxDelay, value));
    saveDelay(video && bounded ? -bounded : bounded);
    onAdjust?.();
  }
  return (
    <div className={floating ? 'voice-delay floating' : 'voice-delay'}>
      {(!floating || open) && (
        <div className="voice-delay-panel">
          <div className="sync-track" role="group" aria-label="Which track to delay">
            <button type="button" aria-pressed={!automatic && !picture} onClick={() => adjust(ms, false)}>Voice later</button>
            <button type="button" aria-pressed={picture} onClick={() => adjust(ms, true)}>Video later</button>
          </div>
          <label htmlFor={id}>
            <span>{picture ? 'Video delay' : 'Voice delay'}</span>
            <strong>{ms} ms</strong>
          </label>
          <div className="voice-delay-steps">
            <button type="button" disabled={ms <= 0} onClick={() => adjust(ms - step)}
              aria-label={'Decrease ' + track + ' delay by 5 ms'}>−5</button>
            <input id={id} type="range" min={0} max={maximum} step={step} value={ms}
              aria-label={picture ? 'Video delay' : 'Voice delay'} aria-valuetext={ms + ' milliseconds'}
              onChange={event => adjust(event.currentTarget.valueAsNumber)} />
            <button type="button" disabled={ms >= maximum} onClick={() => adjust(ms + step)}
              aria-label={'Increase ' + track + ' delay by 5 ms'}>+5</button>
          </div>
          <div className="sync-actions">
            <button type="button" disabled={testing} aria-pressed={automatic}
              onClick={toggleAuto || (() => saveAutoSync(!automatic))}>
              Auto sync {automatic ? 'on' : 'off'}
            </button>
            <button type="button" onClick={() => adjust(0)} title="Turn off auto sync and reset both delays">Zero</button>
          </div>
          {floating && automatic && autoDelay === undefined &&
            <small role="status">Lip tracking unavailable. Using the initial voice delay.</small>}
          {!floating && <span>{automatic
            ? 'Auto sync follows lip movement. Choose a track to set a fixed delay.'
            : picture ? 'If the lips move first, delay the video. The voice stays at zero.'
            : 'If the voice starts first, delay the voice. The video stays at zero.'}</span>}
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
