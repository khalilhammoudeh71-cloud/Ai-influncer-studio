import { voiceFormat, useAgentBrief } from './AgentBrief';
import { useRef, useState } from 'react';
import { AudioLines, Check, Film, LoaderCircle, Music2, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { BANDS, DEFAULT_SONG, INSTRUMENTS, STYLES, keyName, type SongSettings } from '../song/songAnalysis';
import { useSong } from '../song/useSong';
import { readVoiceMedia, type VoiceMedia } from '../utils/voiceMedia';
import VoiceInput from './VoiceInput';
import type { ExportFormat } from '../utils/voiceExport';
import VoiceExportPanel from './VoiceExportPanel';
import VoiceTrackPlayer, { clock, useWav } from './VoiceTrackPlayer';
import './VoiceEnhancer.css';
import './SongStudio.css';

const start = {time:0};
const tuningChoices = {Off:0, Natural:40, Studio:75, Tight:100};

function Slider({label, value, min = 0, max = 100, unit = '%', step = 1, change}: {
  label:string; value:number; min?:number; max?:number; unit?:string; step?:number; change:(v:number)=>void;
}) {
  return <label><output>{value > 0 && min < 0 ? '+' : ''}{value}{unit}</output>{label}
    <input type="range" aria-label={label} min={min} max={max} step={step} value={value}
      aria-valuetext={value + unit} onChange={e => change(e.currentTarget.valueAsNumber)}/>
  </label>;
}

function Progress({text}:{text:string}) {
  return <p role="status" className="vi-progress"><LoaderCircle size={16} className="animate-spin"/>{text}</p>;
}

function SongEditor({source,clear}:{source:VoiceMedia; clear:()=>void}) {
  const [settings,setSettings] = useState(DEFAULT_SONG);
  const [original,setOriginal] = useState(false);
  const [format, setFormat] = useState<ExportFormat>(voiceFormat(useAgentBrief('voice-song')?.prompt));
  const [busy,setBusy] = useState('');
  const [exportError,setExportError] = useState('');
  const {info,mix,error} = useSong(source.original,settings);
  const before = useWav(original ? source.original : undefined);
  const after = useWav(mix?.audio);
  const ready = !!after && mix?.settings === settings && !error;
  const style = settings.style === 'Auto' ? info?.style : settings.style;
  const instruments = settings.instruments ?? (style ? BANDS[style] : []);
  const track = original ? source.original : mix?.audio;
  const filename = (source.file.name.replace(/\.[^/.]+$/, '') || 'Take') + '-' + settings.listen.toLowerCase();

  function update(change:Partial<SongSettings>) {
    setOriginal(false);
    setExportError('');
    setSettings(s => ({...s,...change}));
  }

  return <>
    <div className="vi-line">
      <span className="vi-icon">{source.video ? <Film size={20}/> : <AudioLines size={20}/>}</span>
      <div className="vi-name"><strong title={source.file.name}>{source.file.name}</strong>
        <small>{clock(source.original.duration)}{info && <> · {keyName(settings.key ?? info.key)} · {settings.bpm ?? info.bpm} BPM · {style}</>}</small>
      </div>
      <button type="button" className="vi-close" aria-label="Remove recording" onClick={clear} disabled={!!busy}><X size={18}/></button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!error && !ready && <Progress text={info ? 'Mixing your tracks…' : 'Cleaning vocals and finding the key and beat…'}/>}
    {info && !error && <>
      <fieldset className="song-strip" disabled={!!busy} aria-label="Listen to">
        <div className="vi-toggle">{(['Original','Song','Vocals','Backing'] as const).map(name =>
          <button type="button" key={name} aria-pressed={original ? name === 'Original' : name === settings.listen}
            onClick={() => {
              if (name === 'Original') setOriginal(true);
              else if (name === settings.listen) setOriginal(false);
              else update({listen:name});
            }}>{name}</button>
        )}</div>
        {track && <VoiceTrackPlayer buffer={track} url={original ? before : after} cue={start}/>}
      </fieldset>
      <fieldset disabled={!!busy} className="song-controls">
        <div className="vi-line">
          <strong>Vocal polish</strong>
          <button className="vi-reset" type="button" onClick={() => update(DEFAULT_SONG)}><RotateCcw size={14}/>Reset mix</button>
        </div>
        <div className="song-panel">
          <Slider label="Pitch correction" value={settings.tuning} change={tuning => update({tuning})}/>
          <div className="song-chips">{Object.entries(tuningChoices).map(([name,tuning]) =>
            <button type="button" key={name} aria-pressed={settings.tuning === tuning}
              onClick={() => update({tuning})}>{name}</button>)}</div>
          <p>{settings.tuning === 0 ? 'Keeps your original pitch.' : settings.tuning >= 90
            ? 'Locks notes more firmly to the key. Lower it if you hear a robotic sound.'
            : 'Guides held notes toward the key while keeping your phrasing.'}</p>
          <label className="song-clean"><input type="checkbox" checked={settings.cleanup}
            onChange={e => update({cleanup:e.target.checked})}/>Reduce noise and even out vocal volume</label>
        </div>
        <div className="vi-line"><strong>Backing style</strong><Music2 size={16}/></div>
        <div className="song-chips">{(['Auto',...STYLES] as const).map(choice =>
          <button key={choice} type="button" aria-pressed={settings.style === choice}
            onClick={() => update({style:choice,instruments:null})}>{choice === 'Auto' ? 'Auto · ' + info.style : choice}</button>)}</div>
        <div className="vi-line"><strong>Instruments</strong>
          {settings.instruments && <button className="vi-reset" type="button" onClick={() => update({instruments:null})}>
            Use {style} defaults</button>}
        </div>
        <div className="song-chips">{INSTRUMENTS.map(name => {
          const chosen = instruments.includes(name);
          return <button type="button" aria-pressed={chosen} key={name} disabled={chosen && instruments.length === 1}
            onClick={() => update({instruments:chosen ? instruments.filter(i => i !== name) : [...instruments,name]})}>
            {chosen && <Check size={14} aria-hidden="true"/>}{name}</button>;
        })}</div>
        <div className="song-panel song-levels">
          <Slider label="Vocal" value={settings.voice} min={-12} max={6} unit=" dB" change={voice => update({voice})}/>
          <Slider label="Backing" value={settings.music} min={-12} max={6} unit=" dB" change={music => update({music})}/>
          <Slider label="Vocal doubling" value={settings.doubling} max={60} change={doubling => update({doubling})}/>
          <Slider label="Reverb" value={settings.reverb} max={55} change={reverb => update({reverb})}/>
        </div>
        <details className="song-timing">
          <summary><SlidersHorizontal size={15}/>Key and timing · {keyName(settings.key ?? info.key)} · {settings.bpm ?? info.bpm} BPM</summary>
          <div className="song-panel">
            <p>Set the key if the tuning sounds off. Set a tempo to keep a steady beat, or use Auto to follow your phrasing.</p>
            <label>Key <select value={settings.key ?? ''} onChange={e => update({key:e.target.value === '' ? null : Number(e.target.value)})}>
              <option value="">Auto · {keyName(info.key)}</option>
              {Array.from({length:24},(_,i) => <option key={i} value={i}>{keyName(i)}</option>)}
            </select></label>
            <Slider label="Tempo" min={55} max={180} unit=" BPM" value={settings.bpm ?? info.bpm} change={bpm => update({bpm})}/>
            <Slider label="Backing offset" min={-400} max={400} step={10} unit=" ms" value={settings.offset} change={offset => update({offset})}/>
            <button className="vi-reset" type="button" onClick={() => update({key:null,bpm:null,offset:0})}>Restore automatic key and timing</button>
          </div>
        </details>
        {((info.freeTime && !settings.bpm) || (info.uncertainKey && settings.key === null)) &&
          <p>Hard to detect {info.uncertainKey && settings.key === null ? 'the key' : 'a steady beat'} in this take. You can adjust it above.</p>}
      </fieldset>
      {original ? <p>Select Song, Vocals or Backing above to export a track.</p> : <>
        <VoiceExportPanel title={'Export ' + settings.listen.toLowerCase() + ' as'} format={format} setFormat={setFormat} audio={mix?.audio} after={after} ready={ready} video={source.video ? source.file : undefined}
          filename={filename} busy={busy} setBusy={setBusy} setError={setExportError}/>
        {busy && <Progress text={busy}/>}
        {exportError && <p role="alert">{exportError}</p>}
      </>}
    </>}
  </>;
}

export default function SongStudio() {
  const [source,setSource] = useState<VoiceMedia>();
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(false);
  const reading = useRef(false);

  async function load(file:File) {
    if (reading.current) return false;
    reading.current = true;
    setLoading(true);
    setError('');
    try {
      setSource(await readVoiceMedia(file));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read your recording.');
      return false;
    } finally {
      reading.current = false;
      setLoading(false);
    }
  }
  return <section className="voice-enhancer song-studio" aria-label="Song Studio">
    {source ? <SongEditor source={source} clear={() => setSource(undefined)}/> : <>
      <div><strong>Start with your singing</strong>
        <small>Try a solo take, even a rough one. Sing without backing music so the band can follow your voice.</small>
      </div>
      <VoiceInput busy={loading} setError={setError} load={load} singing/>
      {error && <p role="alert">{error}</p>}
      {loading && <Progress text="Reading your recording…"/>}
      <p>Studio cleans up your take, tunes the vocals and adds instruments automatically. Your recording stays in this browser.</p>
    </>}
  </section>;
}
