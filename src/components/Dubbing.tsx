import { voiceFormat, useAgentBrief, dubTargets } from './AgentBrief';
import { useEffect, useRef, useState } from 'react';
import { AudioLines, Check, Film, Languages, LoaderCircle, RefreshCw, Search, X } from 'lucide-react';
import { dialectCount, dubModel, languageCount, languageName, languageOptions, matchesLanguage, type DubStatus } from '../../shared/dubbing';
import { accountLocalStorage, getActiveStorageUserId } from '../utils/accountStorage';
import { api } from '../services/apiService';
import { uploadDubAudio } from '../services/workspaceMediaService';
import { readVoiceMedia, type VoiceMedia } from '../utils/voiceMedia';
import type { ExportFormat } from '../utils/voiceExport';
import VoiceInput from './VoiceInput';
import VoiceTrackPlayer, { clock, useWav } from './VoiceTrackPlayer';
import VoiceExportPanel from './VoiceExportPanel';
import './VoiceEnhancer.css';
import './Dubbing.css';

type Project = {id:string; targets:string[]; submitted:string[]};
type Batch = {
  name:string; size:number; duration:number; video:boolean; source:string; preserve:boolean;
  audio:string; projects:Project[]; created:number;
};
const historyKey = 'studio-dubbing-history';
const start = {time:0};
const terminal = ['completed','stale','failed','rejected'];
function history():Batch[] {
  try {
    const saved = JSON.parse(accountLocalStorage.getItem(historyKey) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch { return []; }
}
const message = (e:unknown) => e instanceof Error ? e.message : 'Dubbing is unavailable. Check the project status.';
const filename = (batch:Batch,code:string) => batch.name.replace(/\.[^/.]+$/,'')+'-'+code;

function DubResults({batch,video,attach,close}:{batch:Batch;video?:File;attach:(f:File)=>void;close:()=>void}) {
  const [states,setStates] = useState<Record<string,DubStatus>>({});
  const [refresh,setRefresh] = useState(0);
  const [statusError,setStatusError] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState('');
  const [preview,setPreview] = useState<{code:string;audio:AudioBuffer}>();
  const [format,setFormat] = useState<ExportFormat>(voiceFormat(useAgentBrief('voice-dub')?.prompt));
  const url = useWav(preview?.audio);
  const attached = useRef<HTMLInputElement>(null);
  useEffect(()=>{
    let alive = true, timer:number | undefined;
    async function poll() {
      const results = await Promise.allSettled(batch.projects.map(p=>api.dubbing.status(p.id)));
      if (!alive) return;
      const updated:Record<string,DubStatus> = {};
      let active = false;
      const errors = new Set<string>();
      results.forEach((result,i)=>{
        if (result.status==='rejected') {errors.add(message(result.reason));return;}
        const state = result.value, project = batch.projects[i];
        updated[project.id] = state;
        if (!terminal.includes(state.status) && (state.tracks.some(track=>!terminal.includes(track.status)) ||
          project.submitted.some(code=>!state.tracks.find(t=>t.code===code)))) active = true;
      });
      setStates(old=>({...old,...updated}));
      setStatusError([...errors].join(' '));
      if (active) timer = window.setTimeout(poll,9000);
    }
    void poll();
    return ()=>{alive=false;window.clearTimeout(timer);};
  },[batch,refresh]);

  async function download(id:string,track:string,code:string,captions=false) {
    if (busy) return;
    setBusy((captions ? 'Saving subtitles' : 'Opening audio')+' · '+languageName(code));
    setError('');
    try {
      const result = await api.dubbing.download(id,track,captions?'captions':'audio');
      if (captions) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(result);
        link.download = filename(batch,code)+'.vtt';
        link.click();
        window.setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      } else {
        const decoded = await new OfflineAudioContext(1,1,48000).decodeAudioData(await result.arrayBuffer());
        setPreview({code,audio:decoded});
      }
    } catch (e) {setError(message(e));}
    finally {setBusy('');}
  }
  return <>
    <div className="vi-line">
      <div className="vi-name"><strong>{batch.name}</strong>
        <small>{clock(batch.duration)} · {batch.preserve?'Original voices':'Library voices'} · ElevenLabs</small>
      </div>
      <button className="vi-reset" type="button" onClick={()=>setRefresh(r=>r+1)}><RefreshCw size={15}/>Refresh</button>
    </div>
    <div className="dub-tracks" aria-live="polite">
      {batch.projects.flatMap(p=>p.targets.map(code=>{
        const state = states[p.id];
        const track = state?.tracks.find(t=>t.code===code);
        const failed = ['failed','rejected'].includes(state?.status || '');
        const status = failed ? state.status : track?.status || (!p.submitted.includes(code) ? 'Unconfirmed' : state?.status==='preparing' ? 'Transcribing' : 'Queued');
        return <div key={code} className="vi-line">
          <div className="vi-name"><strong>{languageName(code)}</strong>
            <small>{status === 'stale' ? 'Earlier version' : status[0].toUpperCase()+status.slice(1)}</small></div>
          {track?.captions && <button type="button" disabled={!!busy} onClick={()=>void download(p.id,track.id,code,true)}>Subtitles</button>}
          {track?.audio && <button type="button" disabled={!!busy} aria-pressed={preview?.code===code}
            onClick={()=>void download(p.id,track.id,code)}>Preview & export</button>}
        </div>;
      }))}
    </div>
    {statusError && <p role="alert">{statusError}</p>}
    {busy && <p className="vi-progress" role="status"><LoaderCircle size={16} className="animate-spin"/>{busy}</p>}
    {preview && <>
      <strong>{languageName(preview.code)} · Dubbed audio</strong>
      <VoiceTrackPlayer buffer={preview.audio} url={url} cue={start}/>
      {batch.video && !video && <>
        <input hidden type="file" ref={attached} accept="video/*" onChange={e=>{
          const f=e.target.files?.[0];
          if (f && f.size===batch.size && f.name===batch.name) {attach(f);setError('');}
          else if(f) setError('Choose the original video for this project.');
          e.target.value='';
        }}/>
        <button className="vi-reset" type="button" onClick={()=>attached.current?.click()}><Film size={16}/>Reattach {batch.name} for video export</button>
      </>}
      <VoiceExportPanel format={format} setFormat={setFormat} video={video} audio={preview.audio} after={url}
        ready={!!url && !(format==='mp4' && batch.video && !video)} filename={filename(batch,preview.code)}
        busy={busy} setBusy={setBusy} setError={setError}/>
      {format==='mp4' && video && <p>MP4 replaces the soundtrack and preserves the original picture and lip movements.</p>}
    </>}
    {error && <p role="alert">{error}</p>}
    <button className="vi-reset" type="button" disabled={!!busy} onClick={close}>Start another dub</button>
  </>;
}

export default function Dubbing() {
  const [file,setFile] = useState<VoiceMedia>();
  const [source,setSource] = useState('auto');
  const [query,setQuery] = useState('');
  const initialDub = useAgentBrief('voice-dub');
  const [targets,setTargets] = useState<string[]>(()=>dubTargets(initialDub?.prompt));
  const [preserve,setPreserve] = useState(true);
  const [authorized,setAuthorized] = useState(false);
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const [recent,setRecent] = useState(history);
  const [batch,setBatch] = useState<Batch>();
  const [video,setVideo] = useState<File>();
  const [unavailable,setUnavailable] = useState('Checking dubbing access…');
  const lock = useRef(false);
  const url = useWav(file?.original);
  const matches = languageOptions.filter(code=>code!==source &&
    matchesLanguage(code,query));
  useEffect(()=>{
    void api.dubbing.availability().then(result=>setUnavailable(result.available ? '' :
      result.reason || 'Dubbing is unavailable for this account.')).catch(()=>setUnavailable('Could not check dubbing access. Reopen Dubbing to retry.'));
  },[]);
  async function load(f:File) {
    if (lock.current) return false;
    lock.current=true;setError('');setBusy('Reading audio…');
    try {setFile(await readVoiceMedia(f));return true;}
    catch(e) {setError(message(e));return false;}
    finally {setBusy('');lock.current=false;}
  }
  function reset() {
    setBatch(undefined);setVideo(undefined);setFile(undefined);setAuthorized(false);
    setTargets([]);setQuery('');setSource('auto');setError('');
  }
  function remember(item:Batch) {
    const records = [item,...recent.filter(r=>r.created!==item.created)];
    setRecent(records);
    try {accountLocalStorage.setItem(historyKey,JSON.stringify(records));} catch {setError('Storage is full. Keep this page open for results.');}
  }
  async function run() {
    if (!file || !authorized || !targets.length || lock.current || !!unavailable) return;
    const owner = getActiveStorageUserId();
    if (!owner) {setError('Sign in to dub a recording.');return;}
    lock.current=true;setError('');setBusy('Preparing the soundtrack…');
    try {
      const {exportVoice} = await import('../utils/voiceExport');
      const compressed = await exportVoice('mp3',file.original);
      setBusy('Uploading audio to private storage…');
      const audio = await uploadDubAudio(compressed);
      if (getActiveStorageUserId()!==owner) return;
      const projects:Project[] = [...new Set(targets.map(dubModel))].map(model=>({
        id:crypto.randomUUID(),targets:targets.filter(code=>dubModel(code)===model),submitted:[],
      }));
      const job:Batch = {name:file.file.name, size:file.file.size, duration:file.original.duration,
        video:file.video, source,preserve,audio,projects,created:Date.now()};
      remember(job);
      let index = 0;
      const errors:string[] = [];
      for (const project of projects) {
        for (const target of project.targets) {
          if (getActiveStorageUserId()!==owner) return;
          setBusy('Submitting '+languageName(target)+' · '+(++index)+' of '+targets.length);
          try {
            await api.dubbing.submit({id:project.id,audio,source,preserve,authorized,target});
            if (getActiveStorageUserId()!==owner) return;
            project.submitted.push(target);
            remember({...job});
          } catch(e) {
            errors.push(languageName(target)+' — '+message(e));
            if (!project.submitted.length) break;
          }
        }
      }
      const accepted=projects.flatMap(p=>p.submitted).map(languageName);
      if(accepted.length)initialDub?.result?.('Submitted for dubbing in '+accepted.join(', ')+'. Check Dubbing for completion.');
      setError(errors.join(' '));
      setBatch(job);
      if (file.video) setVideo(file.file);
      setFile(undefined);
    } catch(e) {setError(message(e));}
    finally {setBusy('');lock.current=false;}
  }

  return <section className="voice-enhancer dub" aria-label="Dubbing">
    {batch ? <DubResults batch={batch} video={video} attach={setVideo} close={reset}/> : <>
      {!file ? <>
        <div className="vi-line"><span className="vi-icon"><Languages size={21}/></span>
          <div className="vi-name"><strong>{languageCount} languages · {dialectCount} regional options</strong>
            <small>Dub one recording into several languages with ElevenLabs.</small></div>
        </div>
        <VoiceInput busy={!!busy} load={load} setError={setError}/>
        <p>Only your soundtrack is uploaded. Keep the original video to export a dubbed MP4.</p>
        {recent.length>0 && <details>
          <summary>Recent projects on this device</summary>
          <div className="dub-tracks">{recent.map(item=>
            <button className="vi-line" type="button" key={item.created} disabled={!!busy} onClick={()=>{setError('');setBatch(item);}}>
              <span className="vi-name"><strong>{item.name}</strong><small>{new Date(item.created).toLocaleString()}</small></span>
              {item.projects.reduce((sum,p)=>sum+p.targets.length,0)} versions
            </button>)}</div>
        </details>}
      </> : <>
        <div className="vi-line">
          <span className="vi-icon">{file.video ? <Film size={20}/> : <AudioLines size={20}/>}</span>
          <div className="vi-name"><strong>{file.file.name}</strong><small>{clock(file.original.duration)} · Original</small></div>
          <button className="vi-close" type="button" disabled={!!busy} aria-label="Remove recording" onClick={reset}><X size={17}/></button>
        </div>
        <VoiceTrackPlayer buffer={file.original} url={url} cue={start}/>
        <fieldset className="dub-options" disabled={!!busy}>
          <label className="vi-line"><strong>Spoken language</strong>
            <select value={source} onChange={e=>{const code=e.target.value;setSource(code);setTargets(t=>t.filter(c=>c!==code));}}>
              <option value="auto">Detect automatically</option>
              {languageOptions.filter(code=>!code.includes('-')).map(code=><option value={code} key={code}>{languageName(code)}</option>)}
            </select>
          </label>
          <div className="vi-line"><strong>Dub into · {targets.length} selected</strong>
            {!!targets.length && <button className="vi-reset" type="button" onClick={()=>setTargets([])}>Clear</button>}</div>
          {!!targets.length && <div className="dub-selected">{targets.map(code=>
            <button type="button" key={code} onClick={()=>setTargets(t=>t.filter(c=>c!==code))}>{languageName(code)}<X size={13}/></button>)}</div>}
          <label className="dub-search"><Search size={17}/><input type="search" value={query} placeholder="Search languages or regions"
            aria-label="Search languages or regions" onChange={e=>setQuery(e.target.value)}/></label>
          <div className="dub-grid" key={query}>{matches.length ? matches.map(code=>
            <button type="button" key={code} aria-pressed={targets.includes(code)}
              onClick={()=>setTargets(list=>list.includes(code)?list.filter(c=>c!==code):[...list,code])}>
              {languageName(code)}{targets.includes(code) && <Check size={15}/>}
            </button>) : <p>No matching languages.</p>}</div>
          <div className="vi-toggle">{[true,false].map(value=>
            <button key={String(value)} type="button" aria-pressed={preserve===value} onClick={()=>{setPreserve(value);setAuthorized(false);}}>
              {value?'Keep voices':'Library voices'}</button>)}</div>
          <label className="vi-check"><input type="checkbox" checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/>
            <span>{preserve?'I have permission to dub this recording using the original speakers’ voices.':'I have permission to translate and dub this recording.'}</span>
          </label>
        </fieldset>
        <p>ElevenLabs charges for each language or region. Only the audio is sent for dubbing. Keep this page open until submission finishes.</p>
        <button className="vi-primary" type="button" disabled={!targets.length || !authorized || !!busy || !!unavailable}
          onClick={()=>void run()}><Languages size={18}/>{targets.length?'Dub into '+targets.length+(targets.length===1?' language':' languages'):'Select a language'}</button>
      </>}
      {unavailable && <p role="status">{unavailable}</p>}
      {busy && <p role="status" className="vi-progress"><LoaderCircle size={16} className="animate-spin"/>{busy}</p>}
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
