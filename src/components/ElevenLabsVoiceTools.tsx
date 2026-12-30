import VoiceEnhancer from './VoiceEnhancer';
import { VOICE_TOOL_NAME } from '../../shared/voiceIsolation';
import {useEffect,useRef,useState} from 'react';
import {api} from '../services/apiService';
import {accountLocalStorage} from '../utils/accountStorage';
import { ChangeModes } from './VoiceModes';
import VoiceRemix from './VoiceRemix';

const panels = {
  design: 'Voice Design', changer: 'Voice Changer and Remixer', isolate: VOICE_TOOL_NAME,
  library: 'Voice Library', dictionaries: 'Dictionaries', account: 'Account',
};
export type VoicePanel = keyof typeof panels | 'professional' | 'remix';
type Props = {
  initialPanel?: VoicePanel;
  voiceId: string;
  voiceName: string;
  onSelect(voice: {voiceId: string; name: string}): Promise<void>;
  dictionaries: Array<{pronunciation_dictionary_id: string; version_id: string}>;
  onDictionaries(value: Props['dictionaries']): void;
  defaultLanguage?: 'ar' | 'en';
  onBusy?(busy: boolean): void;
  voices: Array<{voice_id: string; name: string}>;
  onChangeVoice(id: string): void;
  voiceStatusMessage?: string;
};
export default function ElevenLabsVoiceTools({
  initialPanel = 'design', voiceId, voiceName, onSelect, dictionaries, onDictionaries,
  defaultLanguage = 'ar', onBusy, voices, onChangeVoice, voiceStatusMessage,
}: Props) {
  const [panel,setPanel] = useState<VoicePanel>(initialPanel === 'remix' ? 'changer' : initialPanel);
  const [mode,setMode] = useState<'changer' | 'remix'>(initialPanel === 'remix' ? 'remix' : 'changer');
  const [remixBusy,setRemixBusy] = useState(false);
  const focused = ['changer', 'remix', 'professional'].includes(initialPanel);
  const remixing = panel === 'changer' && mode === 'remix';
  const selected = voices.find(v => v.voice_id === voiceId);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<any>(null);
  const [name,setName]=useState(`${voiceName} voice`),[audio,setAudio]=useState<string[]>([]),[fileNames,setFileNames]=useState<string[]>([]);
  const [removeNoise,setRemoveNoise]=useState(false),[ownVoice,setOwnVoice]=useState(false),[pvcId,setPvcId]=useState('');
  const [search,setSearch]=useState(''),[page,setPage]=useState(0),[library,setLibrary]=useState<any>(null),[subscription,setSubscription]=useState<any>(null);
  const [word,setWord]=useState(''),[replacement,setReplacement]=useState(''),[ruleType,setRuleType]=useState('alias'),[rules,setRules]=useState<any[]>([]);
  const [trainingLanguage, setTrainingLanguage] = useState(defaultLanguage);
  const [challenge,setChallenge] = useState('');
  const [verification, setVerification] = useState('');
  const [recordingFor, setRecordingFor] = useState<'sample' | 'verification'>();
  const recording = !!recordingFor;
  useEffect(() => { setChallenge(''); setVerification(''); }, [pvcId]);
  const [pending,setPending]=useState<{id:string;action:string}|null>(()=>{try{return JSON.parse(accountLocalStorage.getItem('eleven-tools-pending')||'null');}catch{return null;}});
  const lock=useRef(false),recorder=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),mounted=useRef(true),players=useRef<HTMLAudioElement[]>([]);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;if(recorder.current?.state==='recording')recorder.current.stop();stream.current?.getTracks().forEach(t=>t.stop());players.current.forEach(p=>p.pause());};},[]);
  useEffect(()=>{players.current.forEach(p=>p.pause());setResult(null);setError('');},[panel,voiceId]);
  const switchingLocked = busy || recording || remixBusy;
  useEffect(() => { onBusy?.(switchingLocked); }, [switchingLocked, onBusy]);
  useEffect(() => () => onBusy?.(false), [onBusy]);
  useEffect(() => { if (remixing) players.current.forEach(player => player.pause()); }, [remixing]);
  const disabled=busy || recording || !!pending;
  const voiceStatus=result?.data?.fine_tuning;
  const registerPlayer=(el:HTMLAudioElement|null)=>{if(el&&!players.current.includes(el))players.current.push(el);};
  const message=(e:unknown)=>e instanceof Error?e.message:'Voice tool unavailable.';
  async function load(kind:string,params:Record<string,string>={}) {
    if(lock.current)return;lock.current=true;setBusy(true);setError('');
    try{const data=await api.voice.elevenLabsToolData(kind,params);if(!mounted.current)return;if(kind==='library')setLibrary(data);else if(kind==='subscription')setSubscription(data);else if(kind==='captcha'){setVerification('');setChallenge(data.audioUrl);}else setResult({status:'ready',data});}catch(e){if(mounted.current)setError(message(e));}finally{lock.current=false;if(mounted.current)setBusy(false);}
  }
  async function run(action:string,extra:Record<string,any>={}) {
    if(lock.current || disabled)return;lock.current=true;setBusy(true);setError('');setResult(null);
    const operation={id:crypto.randomUUID(),action};setPending(operation);accountLocalStorage.setItem('eleven-tools-pending',JSON.stringify(operation));
    try {
      const data=await api.voice.runElevenLabsTool({operationId:operation.id,action,...extra});
      if(!mounted.current)return;setResult(data);
      if(data.status==='ready'||data.status==='failed'){setPending(null);accountLocalStorage.removeItem('eleven-tools-pending');}
      if(action==='pvc-create'&&data.voiceId)setPvcId(data.voiceId);
      if(action==='library-add'&&data.voiceId)await onSelect({voiceId:data.voiceId,name:extra.name});
    }catch(e){if(mounted.current){setError(message(e));const status=(e as any)?.status;if(status && status<500){setPending(null);accountLocalStorage.removeItem('eleven-tools-pending');}}}
    finally{lock.current=false;if(mounted.current)setBusy(false);}
  }
  async function check() {
    if(!pending||lock.current)return;lock.current=true;setBusy(true);setError('');
    try{const data=await api.voice.elevenLabsToolStatus(pending.id);setResult(data);if(data.status==='ready'||data.status==='failed'){if(pending.action==='pvc-create'&&data.voiceId)setPvcId(data.voiceId);setPending(null);accountLocalStorage.removeItem('eleven-tools-pending');}}catch(e){setError(message(e));}finally{lock.current=false;setBusy(false);}
  }
  async function chooseFiles(files: File[], purpose: 'sample' | 'verification') {
    if (!files.length) return;
    setError('');
    setBusy(true);
    try {
      if (files.length > 20) throw new Error('Choose up to 20 files per upload.');
      if (files.some(f => f.size > 30 * 1024 * 1024)) throw new Error('Use audio files up to 30 MB each.');
      const values = await Promise.all(files.map(f => new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read the recording.'));
        reader.readAsDataURL(f);
      })));
      if (purpose === 'verification') setVerification(values[0]);
      else {
        setAudio(values);
        setFileNames(files.map(f => f.name));
      }
      setResult(null);
    } catch (e) {
      if (purpose === 'verification') setVerification('');
      else { setAudio([]); setFileNames([]); }
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function toggleRecording(purpose: 'sample' | 'verification') {
    if (recording) { recorder.current?.stop(); return; }
    setBusy(true);
    setError('');
    try {
      const media = await navigator.mediaDevices.getUserMedia({audio:true});
      if (!mounted.current) { media.getTracks().forEach(t => t.stop()); return; }
      stream.current = media;
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(media);
      recorder.current = rec;
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        media.getTracks().forEach(t => t.stop());
        if (!mounted.current) return;
        setRecordingFor(undefined);
        const type = rec.mimeType.split(';')[0] || 'audio/webm';
        const file = new File(chunks, 'Voice recording.' + (type === 'audio/mp4' ? 'm4a' : 'webm'), {type});
        void chooseFiles([file], purpose);
      };
      rec.start();
      setRecordingFor(purpose);
    } catch (e) {
      stream.current?.getTracks().forEach(t => t.stop());
      setError(message(e));
    } finally { setBusy(false); }
  }
  const audioInput = <div className="space-y-2">
    <label className="block text-sm">{panel === 'professional' ? 'Training samples' : 'Recording'}
      <input type="file" accept="audio/*,.m4a,.mp3,.wav,.webm" multiple={panel==='professional'} disabled={disabled}
        onChange={e => { void chooseFiles(Array.from(e.target.files || []), 'sample'); e.target.value=''; }}
        className="mt-1 block w-full text-sm"/>
    </label>
    <button type="button" disabled={busy || !!pending || recordingFor === 'verification'}
      onClick={() => void toggleRecording('sample')} className="min-h-11 rounded-xl border border-white/15 px-3">
      {recordingFor === 'sample' ? 'Stop recording' : 'Record'}
    </button>
    {!!fileNames.length && <p className="break-words text-xs text-zinc-400">{fileNames.join(', ')}</p>}
  </div>;
  const button=(label:string,action:string,extra:any,blocked=false)=><button type="button" disabled={disabled||blocked} onClick={()=>void run(action,extra)} className="min-h-11 rounded-xl border border-[#E7C477]/40 px-4 text-sm text-[#E7C477] disabled:opacity-40">{label}</button>;
  return <section aria-label={panel === 'professional' ? 'Professional voice training' : 'Voice tools'}
    className={focused ? 'space-y-4' : 'space-y-4 rounded-2xl border border-white/10 p-4'}>
    {!focused && <>
      <h3 className="font-semibold">Voice tools</h3>
      <nav aria-label="Voice tools" className="flex flex-wrap gap-2">
        {Object.entries(panels).map(([key,label]) => (
          <button type="button" key={key} aria-pressed={panel === key} disabled={switchingLocked}
            onClick={() => setPanel(key as keyof typeof panels)}
            className={`min-h-11 rounded-xl px-3 text-sm ${panel === key ? 'bg-white/10 text-[#E7C477]' : 'text-zinc-400'}`}>
            {label}
          </button>
        ))}
      </nav>
    </>}
    {panel==='design'&&<VoiceRemix expanded mode="design" voiceName={voiceName} disabled={busy || !!pending} onBusy={setRemixBusy} onApply={onSelect}/>}
    {panel === 'changer' && <>
      <ChangeModes value={mode} onChange={setMode} disabled={switchingLocked}/>
      <label className="block text-sm">{remixing ? 'Voice to remix' : 'Target voice'}
        <select className="premium-input mt-1 w-full min-w-0 p-3" value={voiceId}
          disabled={switchingLocked || !!pending} onChange={event => onChangeVoice(event.target.value)}>
          <option value="" disabled>Choose a voice</option>
          {voiceId && !selected && <option value={voiceId}>{voiceName} (saved voice)</option>}
          {voices.map(voice => <option key={voice.voice_id} value={voice.voice_id}>{voice.name}</option>)}
        </select>
      </label>
      {voiceStatusMessage && <p role="status" className="text-sm text-amber-200">{voiceStatusMessage}</p>}
      <div hidden={!remixing}>
        <VoiceRemix expanded active={remixing} voiceId={voiceId} voiceName={selected?.name || voiceName}
          disabled={busy || !!pending} onBusy={setRemixBusy} onApply={onSelect}/>
      </div>
    </>}
    {panel==='isolate' && <VoiceEnhancer embedded/>}
    {panel==='changer' && <div hidden={remixing} className="space-y-3">
      {audioInput}
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={removeNoise} onChange={e=>setRemoveNoise(e.target.checked)} disabled={disabled}/>Remove background noise</label>
      {button('Convert into selected voice','changer',{audio,voiceId,removeNoise},!audio.length||!voiceId)}
    </div>}
    {panel==='library'&&<div className="space-y-3"><label className="block text-sm">Search community voices<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Arabic, Jordanian, warm…" className="premium-input mt-1 w-full p-3"/></label><button type="button" disabled={busy} onClick={()=>{setPage(0);void load('library',{search,page:'0'});}} className="min-h-11 text-[#E7C477]">Search voices</button>{library?.voices?.map((v:any)=><div key={v.voice_id} className="space-y-2 rounded-xl bg-white/5 p-3"><p>{v.name} · {v.language} · {v.accent}</p><p className="text-xs text-zinc-400">{v.description}{v.rate && v.rate!==1?` · Credit multiplier: ${v.rate}×`:''}</p>{v.preview_url&&<audio ref={el=>{if(el&&!players.current.includes(el))players.current.push(el);}} controls src={v.preview_url} onPlay={e=>players.current.forEach(p=>{if(p!==e.currentTarget)p.pause();})} className="w-full"/>}{button('Add to my voices & select','library-add',{voiceId:v.voice_id,publicOwnerId:v.public_owner_id,name:v.name})}</div>)}{library&&<div className="flex gap-4"><button disabled={busy||page===0} onClick={()=>{setPage(page-1);void load('library',{search,page:String(page-1)});}}>Previous</button><button disabled={busy||!library.has_more} onClick={()=>{setPage(page+1);void load('library',{search,page:String(page+1)});}}>Next</button></div>}</div>}
    {panel === 'professional' && <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 text-xs text-zinc-300">
        <span>Use one language throughout. Record the verification phrase in your own voice.</span>
        <button type="button" disabled={disabled} onClick={() => void load('subscription')}
          className="min-h-10 text-[#E7C477] underline">Check plan</button>
        {subscription && <span role="status">{subscription.tier} · {subscription.can_use_professional_voice_cloning === true ?
          'Professional cloning included' : subscription.can_use_professional_voice_cloning === false ?
          'Professional cloning unavailable' : 'Professional access unconfirmed'}</span>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Voice name<input value={name} maxLength={100} disabled={disabled} onChange={e=>setName(e.target.value)}
          className="premium-input mt-1 w-full p-3"/></label>
        <label>Recording language
          <select value={trainingLanguage} disabled={disabled || !!pvcId}
            onChange={e => setTrainingLanguage(e.target.value as 'ar' | 'en')} className="premium-input mt-1 w-full p-3">
            <option value="ar">Arabic</option><option value="en">English</option>
          </select>
        </label>
      </div>
      <label className="flex gap-2"><input type="checkbox" checked={ownVoice} disabled={disabled}
        onChange={e=>setOwnVoice(e.target.checked)}/>I’m cloning my own voice and will complete verification.</label>
      {button('1. Create professional clone', 'pvc-create', {name,language:trainingLanguage,ownVoice}, !ownVoice || !name.trim() || !!pvcId)}
      <label className="block">Professional voice ID<input value={pvcId} disabled={disabled} onChange={e=>setPvcId(e.target.value.trim())}
        placeholder="Created here or copied from My Voices" className="premium-input mt-1 w-full p-3"/></label>
      <p className="text-xs text-zinc-300">Upload up to 20 audio files at a time, 30 MB each. Avoid music and other speakers.</p>
      {audioInput}
      <div className="flex flex-wrap gap-3">
        {button('2. Upload training samples','pvc-samples',{voiceId:pvcId,audio,removeNoise},!pvcId||!audio.length)}
        <button type="button" disabled={disabled || !pvcId} onClick={()=>void load('captcha',{voiceId:pvcId})}
          className="min-h-11 text-[#E7C477] disabled:opacity-40">3. Get verification challenge</button>
      </div>
      {challenge && <div className="space-y-2">
        <audio controls src={challenge} className="w-full"/>
        <p>Listen to the challenge and record yourself repeating it.</p>
        <button type="button" disabled={busy || !!pending || recordingFor === 'sample'}
          onClick={() => void toggleRecording('verification')} className="min-h-11 rounded-xl border border-white/15 px-3">
          {recordingFor === 'verification' ? 'Stop recording' : 'Record verification'}
        </button>
        <label className="block">Or upload a fresh verification recording
          <input type="file" accept="audio/*" disabled={disabled} className="mt-1 block w-full"
            onChange={e => { void chooseFiles(Array.from(e.target.files || []), 'verification'); e.target.value=''; }}/>
        </label>
        {verification && <audio controls aria-label="Verification preview" src={verification} className="w-full"/>}
        {button('Submit verification recording','pvc-verify',{voiceId:pvcId,audio:[verification]},!verification)}
      </div>}
      <div className="flex flex-wrap gap-3">
        {button('4. Start training','pvc-train',{voiceId:pvcId},!pvcId)}
        <button type="button" disabled={disabled || !pvcId} onClick={()=>void load('voice',{voiceId:pvcId})}
          className="min-h-11 text-[#E7C477] disabled:opacity-40">Check voice status</button>
      </div>
      <p className="text-xs text-zinc-400">After training finishes, refresh My Voices and audition before saving it to a persona.</p>
    </div>}
    {panel==='dictionaries'&&<div className="space-y-3"><p className="text-sm">Create aliases or IPA rules. Supported phoneme alphabets and languages depend on the speech model; audition Arabic rules before applying them.</p><input aria-label="Dictionary name" value={name} onChange={e=>setName(e.target.value)} className="premium-input w-full p-3"/><input aria-label="Word" dir="auto" value={word} onChange={e=>setWord(e.target.value)} placeholder="Word" className="premium-input w-full p-3"/><input aria-label="Pronunciation" dir="auto" value={replacement} onChange={e=>setReplacement(e.target.value)} placeholder="Pronunciation alias or IPA" className="premium-input w-full p-3"/><select aria-label="Rule type" value={ruleType} onChange={e=>setRuleType(e.target.value)} className="premium-input p-3"><option value="alias">Alias / vowel-marked spelling</option><option value="phoneme">IPA phoneme</option></select><button type="button" disabled={disabled||!word.trim()||!replacement.trim()} onClick={()=>{setRules([...rules,{word,replacement,type:ruleType}]);setWord('');setReplacement('');}} className="min-h-11 px-3 text-[#E7C477]">Add rule</button>{rules.map((r,i)=><div key={i} className="flex justify-between gap-2 text-sm"><span>{r.word} → {r.replacement}</span><button disabled={disabled} onClick={()=>setRules(rules.filter((_,j)=>j!==i))}>Remove</button></div>)}{button('Create dictionary','dictionary-create',{name,rules},!rules.length||!name.trim())}<button type="button" disabled={busy} onClick={()=>void load('dictionaries')} className="min-h-11 px-3 text-[#E7C477]">Refresh account dictionaries</button></div>}
    {panel==='account'&&<div className="space-y-3"><button type="button" disabled={busy} onClick={()=>void load('subscription')} className="min-h-11 text-[#E7C477]">Check plan & credits</button>{subscription&&<div className="space-y-1 text-sm"><p>Plan: {subscription.tier}</p><p>Characters used: {subscription.character_count} / {subscription.character_limit}</p><p>Instant Cloning: {subscription.can_use_instant_voice_cloning?'Included':'Unavailable'}</p><p>Professional Cloning: {subscription.can_use_professional_voice_cloning?'Included':'Unavailable'}</p></div>}</div>}
    {panel==='dictionaries'&&<div className="space-y-2">{dictionaries.map(d=><div key={d.pronunciation_dictionary_id} className="flex justify-between gap-2 text-xs"><span>Selected: {d.pronunciation_dictionary_id}</span><button onClick={()=>onDictionaries(dictionaries.filter(x=>x!==d))}>Remove</button></div>)}{[...(result?.dictionaryId?[{id:result.dictionaryId,version_id:result.versionId,name:'New dictionary'}]:[]),...(result?.data?.pronunciation_dictionaries || [])].map((d:any)=><button type="button" key={d.id} disabled={dictionaries.length>=3 || dictionaries.some(x=>x.pronunciation_dictionary_id===d.id)} onClick={()=>onDictionaries([...dictionaries,{pronunciation_dictionary_id:d.id,version_id:d.version_id}])} className="min-h-11 text-sm text-[#E7C477]">Use {d.name || d.id} for selected voice</button>)}</div>}
    <p className="text-xs text-zinc-400">Generation uses credits. Previews leave your persona’s saved voice unchanged.</p>
    {!remixing && <>{busy&&<p role="status" className="text-sm">Working…</p>}{error&&<p role="alert" className="text-sm text-amber-300">{error}</p>}{result?.message&&<p role="status" className="text-sm">{result.message}</p>}{result?.audioUrl&&<><audio ref={registerPlayer} controls src={result.audioUrl} className="w-full"/><a download="voice-recording" href={result.audioUrl} className="inline-block min-h-11 text-[#E7C477]">Download recording</a></>}{panel==='professional'&&result?.data&&<div role="status" className="space-y-2 rounded-xl bg-white/5 p-3 text-sm"><p>{result.data.name || 'Professional voice'} · {result.data.samples?.length || 0} samples</p><p>Verification: {result.data.voice_verification?.is_verified || voiceStatus?.is_verified?'Verified':'Not yet verified'}</p>{Object.entries(voiceStatus?.state || {}).map(([model,state])=><p key={model}>{model}: {String(state)}</p>)}{voiceStatus?.message&&<p>{String(voiceStatus.message)}</p>}</div>}</>}{pending&&<button type="button" disabled={busy} onClick={()=>void check()} className="min-h-11 text-[#E7C477]">Check pending operation</button>}
  </section>;
}
