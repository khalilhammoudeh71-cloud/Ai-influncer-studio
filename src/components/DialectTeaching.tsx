import { startDialectRecording } from '../utils/dialectRecording';
import { mergeWordRecording } from '../utils/wordRecording';
import { playDialectPreview, requestDialectPreview } from '../utils/dialectPreview';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Square, Play, Trash2, BookOpen } from 'lucide-react';
import { requestDialect as request } from '../services/dialectTeaching';
import { accountLocalStorage } from '../utils/accountStorage';
import { DIALECT_PROFILES, unapprovedDialectCandidates, type DialectProfileId, type DialectProfile, type DialectRule } from '../../shared/dialectTeaching';
const names={'jordanian-syrian':'Jordanian–Syrian mix',jordanian:'Jordanian',syrian:'Syrian'};
type TeachingProps = {
  onPreview?: (text: string) => Promise<string>;
  onUseDialect?: (id: DialectProfileId) => void;
  disabled?: boolean;
};
type RecordingSummary = {id:string; name:string; status:string};

export function DialectTeaching(props: TeachingProps) {
  const [id, setId] = useState<DialectProfileId>('jordanian-syrian');
  return <DialectSession key={id} {...props} id={id} setId={setId}/>;
}

function DialectSession({id, setId, onPreview, onUseDialect, disabled=false}: TeachingProps & {
  id: DialectProfileId; setId: (id: DialectProfileId) => void;
}) {
 const [profile,setProfile]=useState<DialectProfile>({id,revision:0,rules:[]}),[candidates,setCandidates]=useState<DialectRule[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[recording,setRecording]=useState(false),[pending,setPending]=useState(()=>accountLocalStorage.getItem('dialect-pending:'+id)||''),[file,setFile]=useState<File|null>(null),[audioUrl,setAudioUrl]=useState(''),[loaded,setLoaded]=useState(false),[previewUrl,setPreviewUrl]=useState(''),[references,setReferences]=useState<Array<{id:string;name:string;status:string}>>([]);
 const [previewRuleId,setPreviewRuleId]=useState(''),[previewError,setPreviewError]=useState('');
 const [reviewResult,setReviewResult]=useState<{id:string;name:string;status:string}|null>(null);
 const approvedDetails=useRef<HTMLDetailsElement|null>(null);
 const [wordTarget,setWordTarget]=useState<DialectRule|null>(null);
 const [manual,setManual]=useState<DialectRule>({id:'',kind:'wording',word:'',replacement:'',example:'',recordingId:''});
 const [undo,setUndo]=useState<DialectRule|null>(null);
 const scope=useRef<AbortController|null>(null),lock=useRef(false),stopRecording=useRef<(() => void) | null>(null),playback=useRef<HTMLAudioElement|null>(null),previewPlayback=useRef<HTMLAudioElement|null>(null);
 const capturePlayback = useCallback((node: HTMLAudioElement | null) => {
   if (playback.current !== node) playback.current?.pause();
   playback.current = node;
 }, []);
 const capturePreview = useCallback((node: HTMLAudioElement | null) => {
   if (previewPlayback.current !== node) previewPlayback.current?.pause();
   previewPlayback.current = node;
 }, []);
 useEffect(() => {
   const controller = new AbortController();
   const {signal} = controller;
   scope.current = controller;
   const report = (failure: unknown) => {
     if (!signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not load the dialect profile.');
   };
   void request(id, '', {signal}).then(data => {
     if (signal.aborted) return;
     setProfile(data);
     setLoaded(true);
   }).catch(report);
   void request(id, '/recordings', {signal}).then(rows => {
     if (signal.aborted) return;
     setReferences(current => {
       const known = new Set(current.map(row => row.id));
       return [...current, ...rows.recordings.filter((row: RecordingSummary) => !known.has(row.id))];
     });
   }).catch(report);
   return () => {
     controller.abort();
     playback.current?.pause();
     previewPlayback.current?.pause();
     stopRecording.current = null;
   };
 }, [id]);
 useEffect(()=>{if(!file){setAudioUrl('');return;}const url=URL.createObjectURL(file);setAudioUrl(url);return()=>URL.revokeObjectURL(url);},[file]);
 async function run(action:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await action();}catch(e){if(!scope.current?.signal.aborted)setError(e instanceof Error?e.message:'Request failed.');}finally{lock.current=false;setBusy(false);}}
 async function analyze(){if(!file||lock.current||pending)return;const controller=scope.current!;const operationId=crypto.randomUUID();setPending(operationId);accountLocalStorage.setItem('dialect-pending:'+id,operationId);await run(async()=>{
  if(file.size>2*1024*1024){setPending('');accountLocalStorage.removeItem('dialect-pending:'+id);throw new Error('Use a recording under 2 MB. Short recordings work best.');}
  const audio=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(new Error('Could not read audio.'));r.readAsDataURL(file);});
  let data;try{data=await request(id,'/recordings',{method:'POST',body:JSON.stringify({audio,name:file.name,operationId,...(wordTarget?{targetWord:wordTarget.word}:{})}),signal:controller.signal});}catch(e){if([400,401,403,413].includes((e as any).status)&&!controller.signal.aborted){setPending('');accountLocalStorage.removeItem('dialect-pending:'+id);}throw e;}if(controller.signal.aborted)return;if(wordTarget&&data.status==='ready'){const correction=data.candidates?.[0];if(!correction){setPending('');accountLocalStorage.removeItem('dialect-pending:'+id);throw new Error('Could not identify a confident pronunciation for this word. Record it again, clearly and without background sound.');}if(wordTarget.recordingId&&candidates.some(c=>c.id===wordTarget.id)){await request(id,'/recordings/'+wordTarget.recordingId+'/review',{method:'PUT',body:JSON.stringify({candidateIds:[wordTarget.id]}),signal:controller.signal});if(controller.signal.aborted)return;}setCandidates(rows=>mergeWordRecording(rows,wordTarget.kind==='pronunciation'?wordTarget.id:'',correction));setWordTarget(correction);setFile(null);}else setCandidates(data.candidates||[]);setReferences(rows=>[{id:data.id,name:file.name,status:data.status},...rows.filter(r=>r.id!==data.id)]);if(data.status==='ready'){setPending('');accountLocalStorage.removeItem('dialect-pending:'+id);}else throw new Error(data.error||'Analysis is still unresolved. Check status.');
 });}
 async function check(){const controller=scope.current!;await run(async()=>{let data;try{data=await request(id,'/recordings/'+pending,{signal:controller.signal});}catch(e){if((e as any).status===404&&!controller.signal.aborted){setPending('');accountLocalStorage.removeItem('dialect-pending:'+id);}throw e;}if(controller.signal.aborted)return;if(wordTarget&&data.candidates?.[0]){setCandidates(rows=>mergeWordRecording(rows,wordTarget.kind==='pronunciation'?wordTarget.id:'',data.candidates[0]));setWordTarget(data.candidates[0]);setFile(null);}else if(!wordTarget)setCandidates(data.candidates||[]);if(data.status==='ready'){setPending('');accountLocalStorage.removeItem('dialect-pending:'+id);if(wordTarget&&!data.candidates?.length)throw new Error('Could not identify a confident pronunciation. Record this word again.');}else throw new Error(data.error||'Analysis is not finished. No duplicate request was sent.');});}
 async function save(rule?:DialectRule,removeId?:string,replace=false){const controller=scope.current!;await run(async()=>{const previous=profile.rules.find(r=>removeId?r.id===removeId:r.kind===rule?.kind&&r.word.toLowerCase()===rule.word.toLowerCase());if(rule&&previous&&previous.replacement!==rule.replacement&&!replace&&!window.confirm(`Replace the existing correction for “${rule.word}”?`))return;
  const data=await request(id,'',{method:'PUT',body:JSON.stringify({revision:profile.revision,rule,removeId,replace:true}),signal:controller.signal});if(controller.signal.aborted)return;setProfile(data);setUndo(removeId?previous||null:null);if(rule)setCandidates(rows=>rows.filter(r=>r.id!==rule.id));if(rule===manual)setManual({...manual,word:'',replacement:'',example:''});
 });}
 async function start(target?: DialectRule) {
   const controller = scope.current;
   if (!controller || lock.current || disabled || stopRecording.current) return;
   lock.current = true;
   setBusy(true);
   setError('');
   setFile(null);
   setWordTarget(target || null);
   playback.current?.pause();
   previewPlayback.current?.pause();
   setPreviewUrl('');
   const finish = () => {
     stopRecording.current = null;
     setRecording(false);
   };
   try {
     const stop = await startDialectRecording({
       signal: controller.signal, word: Boolean(target),
       onSample(file) { finish(); setFile(file); },
       onFailure() { finish(); setError('No usable recording. Try again or upload an audio file.'); },
     });
     if (controller.signal.aborted) return;
     stopRecording.current = stop;
     setRecording(true);
   } catch {
     if (!controller.signal.aborted) setError('Microphone unavailable. Allow access or upload an audio file.');
   } finally {
     lock.current = false;
     setBusy(false);
   }
 }
 async function preview(rule:DialectRule){if(lock.current||!onPreview)return;playback.current?.pause();previewPlayback.current?.pause();setPreviewRuleId(rule.id);setPreviewUrl('');setPreviewError('');const controller=scope.current!;await run(async()=>{try{const url=await requestDialectPreview(onPreview,rule.kind==='pronunciation'?rule.replacement:rule.example||rule.replacement);if(!controller.signal.aborted)setPreviewUrl(url);}catch(e){if(!controller.signal.aborted)setPreviewError(e instanceof Error?e.message:'Could not generate the preview. Try Listen again.');}});}
 useEffect(()=>{if(previewUrl&&previewPlayback.current)void playDialectPreview(previewPlayback.current,message=>{if(!scope.current?.signal.aborted)setPreviewError(message);});},[previewUrl]);
 const recordButton=(rule:DialectRule)=><button type="button" aria-label={recording&&wordTarget?.id===rule.id?`Stop recording ${rule.word}`:`Record pronunciation for ${rule.word}`} title="Say this word again" disabled={busy||disabled||!!pending||(recording&&wordTarget?.id!==rule.id)} onClick={()=>recording?stopRecording.current?.():void start(rule.kind==='wording'?{...rule,word:rule.replacement}:rule)} className="flex min-h-11 items-center gap-1 text-[#E7C477]">{recording&&wordTarget?.id===rule.id?<Square size={15}/>:<Mic size={15}/>} {recording&&wordTarget?.id===rule.id?'Stop':'Say again'}</button>;
 const wordRecorder=(ruleId:string)=>wordTarget?.id===ruleId&&(recording||file)?<div className="space-y-2 rounded-lg border border-white/10 p-2" aria-live="polite">{recording?<p className="text-xs text-[#E7C477]">Say “{wordTarget.word}” naturally, then press Stop. Recording stops after 15 seconds.</p>:file?<><p className="text-xs text-zinc-400">Listen to your recording, then analyze it. The correction stays a draft until you approve it.</p><audio ref={capturePlayback} controls src={audioUrl} aria-label="Your word recording" className="w-full"/><button type="button" disabled={busy||!!pending} onClick={()=>void analyze()} className="min-h-11 rounded-lg bg-[#E7C477] px-3 text-sm text-black">{busy?'Analyzing pronunciation…':'Analyze pronunciation'}</button></>:null}</div>:null;
 const previewPlayer=(ruleId:string)=>previewRuleId===ruleId?<div aria-live="polite" className="space-y-2">{busy&&<p role="status" className="text-xs text-[#E7C477]">Preparing this voice sample…</p>}{previewError&&<p role="alert" className="text-sm text-amber-200">{previewError}</p>}{previewUrl&&<audio ref={capturePreview} controls src={previewUrl} className="w-full" aria-label="Persona dialect preview" onError={()=>setPreviewError('This audio could not be played. Try Listen again or choose another voice engine.')} />}</div>:null;
 const reviewingDisabled = busy || recording;
 const editingDisabled = reviewingDisabled || disabled;
 const suggestions = unapprovedDialectCandidates(candidates, profile, wordTarget?.id);
 function reviewRecording(row: RecordingSummary) {
   setReviewResult({...row, status:'loading'});
   void run(async () => {
     const {signal} = scope.current!;
     const data = await request(id, '/recordings/'+encodeURIComponent(row.id), {signal});
     if (signal.aborted) return;
     setCandidates(data.candidates || []);
     setReviewResult({...row, status:data.status});
   });
 }
 function deleteRecording(recordingId: string) {
   void run(async () => {
     const {signal} = scope.current!;
     await request(id, '/recordings/'+encodeURIComponent(recordingId), {method:'DELETE', signal});
     if (!signal.aborted) setReferences(rows => rows.filter(row => row.id !== recordingId));
   });
 }
 return <details open className="rounded-xl border border-[#E7C477]/25 p-3"><summary className="cursor-pointer text-sm font-medium text-[#E7C477]"><BookOpen size={15} className="mr-2 inline"/>Teach dialect</summary><div className="mt-3 space-y-3">
 <p className="text-xs leading-relaxed text-zinc-400">Keep each persona’s voice. Add recordings over time, listen to suggested corrections, then approve them. Rules apply to personas using this dialect; reconnect direct provider calls after changes. This guides speech, rather than retraining the voice model.</p>
 <label className="block text-sm">Shared dialect profile<select aria-label="Teaching dialect profile" value={id} disabled={reviewingDisabled} onChange={e=>setId(e.target.value as DialectProfileId)} className="mt-1 min-h-11 w-full rounded-lg bg-[#151515] px-3">{DIALECT_PROFILES.map(v=><option key={v} value={v}>{names[v]}</option>)}</select></label>{onUseDialect&&<button type="button" disabled={editingDisabled} onClick={()=>onUseDialect(id)} className="min-h-11 text-sm text-[#E7C477]">Use this dialect for this persona’s calls</button>}
 <DialectSample file={wordTarget ? null : file} audioUrl={audioUrl} recording={recording}
   disabled={busy || disabled || Boolean(pending)} loaded={loaded}
   capturePlayback={capturePlayback} analyze={analyze}
   toggle={() => recording ? stopRecording.current?.() : void start()}
   upload={next => { setWordTarget(null); setFile(next); setCandidates([]); }}/>
 <ReferenceRecordings references={references} busy={busy} recording={recording} reviewResult={reviewResult}
   pendingCount={suggestions.length} approvedCount={profile.rules.length}
   showApproved={() => {
     if (!approvedDetails.current) return;
     approvedDetails.current.open = true;
     approvedDetails.current.scrollIntoView({block:'nearest',behavior:'smooth'});
   }}
   review={reviewRecording} remove={deleteRecording}/>

 {pending&&<div className="flex flex-wrap gap-3"><button type="button" disabled={busy} onClick={()=>void check()} className="min-h-11 text-sm text-[#E7C477]">Check analysis status</button><button type="button" disabled={busy} onClick={()=>{setPending('');setFile(null);accountLocalStorage.removeItem('dialect-pending:'+id);}} className="min-h-11 text-xs text-zinc-400">Set aside · add another reference</button></div>}
 {suggestions.length>0&&<p className="text-xs text-zinc-400">Suggestions need your listening check. Edit any mistaken interpretation before approval.</p>}
 {suggestions.map(r=><div key={r.id} className="space-y-2 rounded-lg bg-white/5 p-3"><p className="text-xs text-[#E7C477]">{r.kind==='pronunciation'?'Pronunciation':'Word choice'}</p><input aria-label="Suggested word" disabled={reviewingDisabled} dir="auto" value={r.word} maxLength={160} onChange={e=>setCandidates(rows=>rows.map(v=>v.id===r.id?{...v,word:e.target.value}:v))} className="min-h-11 w-full rounded-lg bg-black/25 p-2"/><input aria-label="Suggested correction" disabled={reviewingDisabled} dir="auto" value={r.replacement} maxLength={200} onChange={e=>setCandidates(rows=>rows.map(v=>v.id===r.id?{...v,replacement:e.target.value}:v))} className="min-h-11 w-full rounded-lg bg-black/25 p-2"/><p dir="auto" className="text-xs text-zinc-400">{r.example}</p><div className="flex flex-wrap gap-3">{recordButton(r)}{onPreview&&<button type="button" disabled={editingDisabled} onClick={()=>void preview(r)} className="min-h-11 text-[#E7C477]"><Play size={15} className="mr-1 inline"/>{busy&&previewRuleId===r.id?'Preparing…':'Listen'}</button>}<button type="button" disabled={editingDisabled} onClick={()=>void save(r)} className="min-h-11 text-[#E7C477]">Approve</button><button type="button" disabled={reviewingDisabled} onClick={()=>void run(async()=>{await request(id,'/recordings/'+r.recordingId+'/review',{method:'PUT',body:JSON.stringify({candidateIds:[r.id]}),signal:scope.current!.signal});setCandidates(rows=>rows.filter(v=>v.id!==r.id));})} className="min-h-11 text-zinc-400">Dismiss</button></div>{wordRecorder(r.id)}{previewPlayer(r.id)}</div>)}
 <ManualCorrection manual={manual} setManual={setManual} save={save}
   disabled={editingDisabled || !loaded}/>
 <details ref={approvedDetails}><summary className="min-h-11 cursor-pointer py-3 text-sm text-zinc-300">Approved corrections ({profile.rules.length})</summary>{profile.rules.map(r=><div key={r.id} className="flex flex-wrap items-center gap-2 border-t border-white/10 py-2"><span dir="auto" className="min-w-0 flex-1 text-sm">{r.word} → {r.replacement}<small className="block text-zinc-400">{r.kind==='pronunciation'?'Pronunciation':'Word choice'}</small></span>{recordButton(r)}{onPreview&&<button type="button" aria-label={`Listen to ${r.word}`} disabled={editingDisabled} onClick={()=>void preview(r)} className="size-11 text-[#E7C477]"><Play size={16}/></button>}<button type="button" aria-label={`Remove dialect correction ${r.word}`} disabled={editingDisabled} onClick={()=>void save(undefined,r.id)} className="size-11 text-zinc-400"><Trash2 size={16}/></button><div className="w-full">{wordRecorder(r.id)}{previewPlayer(r.id)}</div></div>)}</details>
 {undo&&<button type="button" disabled={busy} onClick={()=>void save(undo,undefined,true)} className="min-h-11 text-[#E7C477]">Undo last removal</button>}{error&&<div><p role="alert" className="text-xs text-amber-300">{error}</p><button type="button" disabled={busy} onClick={()=>void run(async()=>{const controller=scope.current!;const data=await request(id,'',{signal:controller.signal});if(!controller.signal.aborted){setProfile(data);setLoaded(true);}})} className="min-h-11 text-xs text-[#E7C477]">Reload corrections</button></div>}
 </div></details>;
}

function ReferenceRecordings({references, busy, recording, reviewResult, pendingCount, approvedCount, review, remove, showApproved}: {
  references: RecordingSummary[]; busy: boolean; recording: boolean;
  reviewResult: RecordingSummary | null; pendingCount: number; approvedCount: number;
  review: (row: RecordingSummary) => void; remove: (id: string) => void; showApproved: () => void;
}) {
 return <>
 {references.length>0&&<details><summary className="min-h-11 cursor-pointer py-3 text-sm text-zinc-300">Reference recordings ({references.length})</summary>{references.map(r=><div key={r.id} className="border-t border-white/10 py-1"><div className="flex items-center justify-between gap-2 text-xs text-zinc-400"><span>{r.name} · {r.status}</span><button type="button" disabled={busy||recording} onClick={() => review(r)} className="min-h-11 text-[#E7C477]">{busy&&reviewResult?.id===r.id?'Loading…':'Review'}</button><button type="button" disabled={busy||recording} onClick={() => remove(r.id)} className="min-h-11 text-zinc-400">Delete audio</button></div>{reviewResult?.id===r.id&&<div role="status" className="mb-2 rounded-lg border border-white/10 bg-white/5 p-3 text-sm text-zinc-300">{busy?'Loading recording review…':reviewResult.status==='ready'?pendingCount?`${pendingCount} suggestions remain to review below.`:'Review complete. No pending suggestions for this recording. Your approved corrections are saved.':reviewResult.status==='loading'?'Review could not load. Try Review again.':'Analysis is not complete yet. Check its status before adding another recording.'}{!busy&&approvedCount>0&&<button type="button" onClick={showApproved} className="mt-2 block min-h-11 text-[#E7C477]">View approved corrections ({approvedCount})</button>}</div>}</div>)}</details>}
 </>;
}

function DialectSample({file, audioUrl, recording, disabled, loaded, capturePlayback, analyze, toggle, upload}: {
  file: File | null; audioUrl: string; recording: boolean; disabled: boolean; loaded: boolean;
  capturePlayback: (node: HTMLAudioElement | null) => void;
  analyze: () => void; toggle: () => void; upload: (file: File) => void;
}) {
  return <>
    <div className="flex flex-wrap items-center gap-2">
      <label className="min-h-11 cursor-pointer rounded-lg border border-white/10 p-3 text-sm">
        Upload audio
        <input type="file" aria-label="Upload dialect reference" accept="audio/*,.m4a"
          disabled={disabled || recording} className="mt-2 block w-full text-xs"
          onChange={event => {
            const selected = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (selected) upload(selected);
          }}/>
      </label>
      <button type="button" aria-label={recording ? 'Stop dialect recording' : 'Record dialect reference'}
        disabled={disabled && !recording} onClick={toggle}
        className="flex min-h-11 items-center gap-2 rounded-lg border border-[#E7C477]/30 px-3 text-[#E7C477]">
        {recording ? <Square size={16}/> : <Mic size={16}/>} {recording ? 'Stop' : 'Record'}
      </button>
    </div>
    {file && <>
      <p className="text-xs text-slate-400">{file.name} · Record up to two minutes. Analysis uses Gemini credits. Your account keeps the original audio until you delete it.</p>
      <audio ref={capturePlayback} controls src={audioUrl || undefined} className="w-full"/>
      <button type="button" disabled={disabled || recording || !loaded} onClick={analyze}
        className="min-h-11 rounded-lg bg-[#E7C477] px-4 text-sm text-black">Analyze reference</button>
    </>}
  </>;
}

function ManualCorrection({manual, setManual, save, disabled}: {
  manual: DialectRule; setManual: (value: DialectRule) => void;
  save: (rule: DialectRule) => void; disabled: boolean;
}) {
 return (
 <details><summary className="min-h-11 cursor-pointer py-3 text-sm text-zinc-300">Add a correction manually</summary><select disabled={disabled} aria-label="Correction type" value={manual.kind} onChange={e=>setManual({...manual,kind:e.target.value as DialectRule['kind']})} className="min-h-11 w-full rounded-lg bg-[#151515] p-2"><option value="wording">Word choice</option><option value="pronunciation">Pronunciation</option></select><input disabled={disabled} aria-label="Dialect word" placeholder="Word to change" value={manual.word} maxLength={160} onChange={e=>setManual({...manual,word:e.target.value})} className="my-2 min-h-11 w-full rounded-lg bg-black/25 p-2"/><input disabled={disabled} aria-label="Dialect replacement" placeholder="Preferred word or vowel-marked pronunciation" value={manual.replacement} maxLength={200} onChange={e=>setManual({...manual,replacement:e.target.value})} className="min-h-11 w-full rounded-lg bg-black/25 p-2"/><button type="button" disabled={disabled||!manual.word.trim()||!manual.replacement.trim()} onClick={()=>void save(manual)} className="min-h-11 text-[#E7C477]">Save correction</button></details>
 );
}
