import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { startVideo } from './liveVideo';
import { SlidersHorizontal } from 'lucide-react';
import { maxDelay, speechLeadIn } from './voiceDelay';
import { phraseStartMs } from './phraseSync';
import { maxPictureDelay } from './pictureDelay';
import { nudgeOffset, readSyncMode, readOffset, saveSyncMode, saveDelay, watchDelay } from './voiceDelaySetting';
import { DownloadClip } from './DownloadClip';
import { recordPerformer } from './performerClip';
import type { PlaybackReport } from './playbackProbe';
import './CallAvatar.css';

const step = 1;

type LiveQuality = Pick<ReturnType<typeof startVideo>, 'videoStats' | 'setHD' | 'checkSync' | 'stream' | 'delay' | 'phraseStatus'>;
type Props = { quality?: LiveQuality; testing?: boolean; floating?: boolean; onAdjust?: () => void; autoDelay?: number };

function PlaybackDetails({ report }: { report: PlaybackReport }) {
  if (report.native) return <p>Original timing uses the browser player. No separate speaker measurement.</p>;
  const delay = (value?: number) => value == null ? 'Unclear' : value + ' ms';
  return <div className="sync-measures">
    <p><strong>Before Studio delay</strong> {report.incoming}</p>
    <dl>
      <div><dt>Voice delay set</dt><dd>{delay(Math.max(0, report.applied))}</dd></div>
      <div><dt>Voice delay measured</dt><dd>{delay(report.audioMs)}</dd></div>
      {report.applied < 0 && <div><dt>Picture delay measured</dt><dd>{delay(report.videoMs)}</dd></div>}
      {report.queueMs != null && <div><dt>Output queue estimate</dt><dd>{delay(report.queueMs)}</dd></div>}
    </dl>
    <p>Browser estimates. Headphone timing needs a listening test.</p>
  </div>;
}

function TimingCheck({ quality, pending, apply, undo, automatic }: {
  automatic: boolean;
  quality: LiveQuality; pending: boolean; apply: (ms: number) => void; undo?: () => void;
}) {
  const [suggested, setSuggested] = useState<number>();
  const [checking, setChecking] = useState(false);
  const [report, setReport] = useState<PlaybackReport>();
  const [record, setRecord] = useState(false);
  const [clip, setClip] = useState<Blob>();
  const [clipError, setClipError] = useState(false);
  const [result, setResult] = useState('');
  useEffect(() => {
    if (!checking) return;
    const controller = new AbortController();
    let target: number | undefined;
    let measured: PlaybackReport | undefined;
    const { signal } = controller;
    const capture = record ? recordPerformer(quality.stream, signal) : undefined;
    void quality.checkSync(signal, ms => { target = ms; }, data => { measured = data; })
      .catch(() => 'Lip tracking unavailable.').then(async message => {
        const bytes = await capture?.finish();
        if (signal.aborted) return;
        setClipError(record && !bytes);
        setClip(bytes);
        setRecord(false);
        setReport(measured);
        setSuggested(target);
        setResult(message);
        setChecking(false);
      });
    return () => controller.abort();
  }, [quality, checking, record]);
  return <>
    {!checking && quality.stream && typeof MediaRecorder !== 'undefined' &&
      <label className="sync-record"><input type="checkbox" checked={record} onChange={e => setRecord(e.target.checked)} />
        Record avatar only · up to 14 s
      </label>}
    <div className="sync-actions">
      <button type="button" style={{gridColumn:'1 / -1'}} disabled={checking} aria-busy={checking} onClick={() => setChecking(true)}>
        {checking ? (record ? 'Recording avatar…' : 'Checking lip sync…') : record ? 'Record and check' : 'Check lip sync'}
      </button>
      {checking && <button type="button" style={{gridColumn:'1 / -1'}} onClick={() => {
        setChecking(false);
        setRecord(false);
      }}>Cancel</button>}
      {!automatic && !checking && suggested != null && (
        <button type="button" style={{gridColumn:'1 / -1'}} disabled={pending}
          onClick={() => { if (!quality.videoStats()?.replyPending) apply(suggested); }}>
          Apply {Math.abs(suggested)} ms {suggested < 0 ? 'video' : 'voice'} delay
        </button>
      )}
      {!checking && undo && (
        <button type="button" style={{gridColumn:'1 / -1'}} disabled={pending}
          onClick={() => { if (!quality.videoStats()?.replyPending) undo(); }}>
          Undo timing change
        </button>
      )}
    </div>
    <p className={checking || result ? 'sync-check-status' : 'quality-help'} role="status">
      {checking ? 'Listening for a reply · up to 14 seconds' : result
        ? (report && !report.native ? 'Playback · ' : '') + result + (pending && suggested != null ? ' Apply between replies.' : '')
        : record ? 'Local clip only. Your microphone is excluded.'
        : automatic ? 'Checks the latest stable part of a reply while automatic timing stays on. No recording.'
        : undo ? 'Timing saved for this browser.' : 'Checks 8 seconds from the start of speech. No recording.'}
    </p>
    {!checking && clip && <p className="sync-clip">
      <span><DownloadClip clip={clip} /><button type="button" onClick={() => setClip(undefined)}>Discard</button></span>
      Save before closing Quality or checking again.
    </p>}
    {!checking && clipError && <p role="status">Couldn’t capture this clip.</p>}
    {!checking && report && <PlaybackDetails report={report} />}
  </>;
}

export function VoiceDelayControl({ testing, floating = false, onAdjust, autoDelay, quality }: Props) {
  const manual = useSyncExternalStore(watchDelay, readOffset);
  const mode = useSyncExternalStore(watchDelay, readSyncMode);
  const automatic = mode === 'adaptive';
  const phrase = mode === 'phrase';
  const original = mode === 'original';
  const dragging = useRef(false);
  const [draft, setDraft] = useState<number>();
  const [open, setOpen] = useState(false);
  const [phraseInfo, setPhraseInfo] = useState<{ ms: number; status?: string }>();
  useEffect(() => {
    if (!quality || !open || !phrase) {
      setPhraseInfo(undefined);
      return;
    }
    const read = () => setPhraseInfo({ ms: quality.delay(), status: quality.phraseStatus() });
    read();
    const timer = window.setInterval(read, 250);
    return () => window.clearInterval(timer);
  }, [quality, open, phrase]);
  const offset = draft ?? (original ? 0 : phrase ? phraseInfo?.ms ?? autoDelay ?? -phraseStartMs
    : automatic ? autoDelay ?? speechLeadIn : manual);
  const label = offset < 0 ? 'Video delay' : 'Voice delay';
  const [details, setDetails] = useState(false);
  const [lastChange, setLastChange] = useState<{ before: number; original: boolean; after: number }>();
  useEffect(() => {
    if (mode !== 'fixed' || manual !== lastChange?.after) setLastChange(undefined);
  }, [mode, manual, lastChange]);
  const [stats, setStats] = useState(() => quality?.videoStats());
  useEffect(() => {
    if (!quality || !details) return;
    const refresh = () => setStats(quality.videoStats());
    refresh();
    const timer = window.setInterval(refresh, 1000);
    return () => window.clearInterval(timer);
  }, [details, quality]);
  const id = useId();
  function adjust(value: number) {
    saveDelay(value);
    onAdjust?.();
  }
  function restore() {
    saveSyncMode('original');
    setOpen(false);
    onAdjust?.();
  }
  if (!floating && original && !open) {
    return (
      <div className="voice-delay-panel sync-default">
        <span>Original timing · Audio and video play together</span>
        <button type="button" aria-expanded="false" onClick={() => setOpen(true)}>Fine-tune</button>
      </div>
    );
  }
  return (
    <div className={floating ? 'voice-delay floating' : 'voice-delay'}>
      {details && quality && stats && (
        <div className="voice-delay-panel video-quality-panel">
          <div className="quality-heading">
            <strong>Video quality</strong>
            <div className="sync-track" role="group" aria-label="Video preference">
              {([true,false] as const).map(hd => (
                <button key={String(hd)} type="button" aria-pressed={stats.hd === hd} onClick={() => {
                  quality.setHD(hd);
                  setStats(quality.videoStats());
                }}>{hd ? 'Prefer HD' : 'Auto'}</button>
              ))}
            </div>
          </div>
          <TimingCheck key={mode === 'fixed' ? manual : mode} quality={quality} automatic={automatic || phrase}
            pending={!!stats.replyPending}
            apply={ms => {
              setLastChange({ before: manual, original, after: ms });
              adjust(ms);
            }}
            undo={lastChange && !original && manual === lastChange.after ? () => {
              setLastChange(undefined);
              saveDelay(lastChange.before);
              if (lastChange.original) saveSyncMode('original');
              onAdjust?.();
            } : undefined} />
          <dl>
            <div><dt>Received</dt><dd>{stats.width} × {stats.height}</dd></div>
            <div><dt>Frame rate</dt><dd>{stats.fps == null ? 'Measuring…' : stats.fps + ' fps'}</dd></div>
            {stats.dialMs != null && <div><dt>Dial to video</dt><dd>{(stats.dialMs / 1000).toFixed(1)} s</dd></div>}
            {stats.photoMs != null && <div title="From dialing until the photo is checked. Voice setup runs at the same time.">
              <dt>Photo check</dt><dd>{(stats.photoMs / 1000).toFixed(2)} s</dd>
            </div>}
            {stats.firstFrameMs != null && <div><dt>Video setup</dt><dd>{(stats.firstFrameMs / 1000).toFixed(1)} s</dd></div>}
            {stats.sessionMs != null && stats.streamMs != null && <>
              <div title="Time until Studio received the avatar session"><dt>Avatar session</dt><dd>{(stats.sessionMs / 1000).toFixed(2)} s</dd></div>
              <div title="Remaining wait for both tracks and moving video"><dt>Stream to screen</dt><dd>{(stats.streamMs / 1000).toFixed(2)} s</dd></div>
            </>}
            {stats.replyMs != null && <div title="Time from submitted text or final transcript to the first detected avatar audio, including any voice delay">
              <dt>Reply audio</dt><dd>{(stats.replyMs / 1000).toFixed(1)} s</dd>
            </div>}
            {stats.replyMs != null && stats.voiceMs != null && <>
              <div title="Time to the first voice packet sent to the avatar"><dt>Wait for voice</dt><dd>{(stats.voiceMs / 1000).toFixed(2)} s</dd></div>
              <div title="From the first packet until avatar audio is detected, including the selected delay"><dt>Avatar playback</dt><dd>{((stats.replyMs - stats.voiceMs) / 1000).toFixed(2)} s</dd></div>
            </>}
            {stats.audioRate && <div><dt>Voice input</dt><dd>{stats.audioRate / 1000} kHz</dd></div>}
            {stats.buffer && <div title="Average time the browser holds incoming audio and video before playback. These readings are separate from the lip sync control.">
              <dt>Audio / video buffer</dt><dd>{stats.buffer.audioMs} / {stats.buffer.videoMs} ms</dd>
            </div>}
            <div><dt>Connection</dt><dd className="quality-connection">{stats.connection || 'Checking…'}</dd></div>
            {stats.cueStatus && <div><dt>Expression cue</dt><dd>{{
              idle: 'Waiting', sending: 'Sending…', accepted: 'Accepted', unavailable: 'Unavailable',
            }[stats.cueStatus]}</dd></div>}
            {stats.cueStatus && <div title="Time until the service accepted the latest expression request">
              <dt>Cue round trip</dt><dd>{stats.cueMs == null ? '—' : Math.round(stats.cueMs) + ' ms'}</dd>
            </div>}
          </dl>
          <p className={stats.recovering ? undefined : 'quality-help'}>{stats.recovering ? 'Restoring quality as the connection stabilizes.' :
            stats.hd ? 'Requests the sharpest stream available.' : 'Matches the window and screen density.'}</p>
        </div>
      )}
      {(!floating || open) && (
        <div className="voice-delay-panel">
          <div className="sync-track" role="group" aria-label="Shift timing by 40 milliseconds">
            <button type="button" disabled={offset <= -maxPictureDelay} onClick={() => adjust(nudgeOffset(offset, -40))}
              title="If the lips move first, move video 40 ms later">Video later</button>
            <button type="button" disabled={offset >= maxDelay} onClick={() => adjust(nudgeOffset(offset, 40))}
              title="If the sound comes first, move the voice 40 ms later">Voice later</button>
          </div>
          <label htmlFor={id}>
            <span>{label}</span>
            <strong>{Math.abs(offset)} ms</strong>
          </label>
          <div className="voice-delay-steps" dir="ltr">
            <button type="button" disabled={offset <= -maxPictureDelay} onClick={() => adjust(nudgeOffset(offset, -step))}
              aria-label={`Move video ${step} ms later`}>−{step}</button>
            <input id={id} type="range" min={-maxPictureDelay} max={maxDelay} step={step} value={offset}
              aria-label="Lip sync" aria-valuetext={label + ' ' + Math.abs(offset) + ' milliseconds'}
              onPointerDown={event => {
                dragging.current = true;
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerCancel={() => { dragging.current = false; setDraft(undefined); }}
              onLostPointerCapture={event => {
                // Commit one change per drag. Every intermediate delay jump
                // would otherwise skip or repeat a piece of speech.
                if (dragging.current && draft !== undefined) adjust(event.currentTarget.valueAsNumber);
                dragging.current = false;
                setDraft(undefined);
              }}
              onChange={event => dragging.current ? setDraft(event.currentTarget.valueAsNumber) : adjust(event.currentTarget.valueAsNumber)} />
            <button type="button" disabled={offset >= maxDelay} onClick={() => adjust(nudgeOffset(offset, step))}
              aria-label={`Move voice ${step} ms later`}>+{step}</button>
          </div>
          <div className="sync-actions">
            <button type="button" className="sync-phrase" disabled={testing} aria-pressed={phrase}
              onClick={() => phrase ? saveSyncMode('fixed') : saveSyncMode('phrase')}>
              Phrase sync
            </button>
            <button type="button" disabled={testing} aria-pressed={automatic}
              onClick={() => automatic ? adjust(offset) : saveSyncMode('adaptive')}>
              Track lips{phrase ? '' : automatic ? ' on' : ' off'}
            </button>
            <button type="button" aria-pressed={original} onClick={restore} title="Play the original sound and video together">Original timing</button>
          </div>
          {floating && automatic && autoDelay === undefined &&
            <small role="status">Lip tracking unavailable. Using the initial voice delay.</small>}
          {phrase && <small>{phraseInfo?.status ?? 'Adjusts video as the avatar speaks. Voice timing stays unchanged.'}</small>}
          {!floating && !phrase && <span>If you hear speech first, tap Voice later. Each tap shifts timing by 40 ms. Track lips adjusts timing automatically on this device.</span>}
        </div>
      )}
      {floating && (
        <div className="avatar-video-tools">
          {quality && <button type="button" aria-label="Video quality and connection" aria-expanded={details}
            onClick={() => { setOpen(false); setDetails(!details); }}>
            {details ? 'Done' : 'Quality'}
          </button>}
          <button type="button" aria-expanded={open} aria-label="Adjust lip sync" onClick={() => { setDetails(false); setOpen(!open); }}>
            <SlidersHorizontal aria-hidden /> {open ? 'Done' : 'Sync'}
          </button>
        </div>
      )}
    </div>
  );
}
