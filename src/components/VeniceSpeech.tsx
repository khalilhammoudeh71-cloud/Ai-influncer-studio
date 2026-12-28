import {useEffect,useRef,useState} from 'react';
import {authFetch} from '../services/imageService';
import {parseVeniceSelection,veniceSelection,type VeniceSpeechModel} from '../../shared/veniceSpeech';

const field='mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-white/15 bg-zinc-800 px-3 text-base text-white sm:text-sm';
export function VeniceSpeech({value,onChange,mode='all'}:{mode?:'all'|'voice'|'delivery';value:string;onChange:(id:string)=>void}){
  const [models,setModels]=useState<VeniceSpeechModel[]>([]);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const [playing,setPlaying]=useState('');
  const audio=useRef<HTMLAudioElement|null>(null);
  const request=useRef<AbortController|null>(null);
  const pair=parseVeniceSelection(value);
  const model=models.find(m=>m.id===pair?.model);
  const voice=pair && model?.voices.includes(pair.voice)?pair.voice:'';
  useEffect(()=>{
    const controller=new AbortController();
    setError('');
    void authFetch('/api/venice/speech-models',{signal:controller.signal}).then(async r=>{
      const data=await r.json();
      if(!r.ok || !data.models?.length)throw Error(data.error||'No voices available.');
      if(!controller.signal.aborted)setModels(data.models);
    }).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[retry]);
  function stop(){
    request.current?.abort();
    audio.current?.pause();
    audio.current=null;
  }
  useEffect(()=>{setPlaying('');return stop;},[value,mode]);
  async function preview(){
    if(playing){stop();setPlaying('');return;}
    const controller=new AbortController();
    request.current=controller;
    setPlaying('Cancel preview');setError('');
    try {
      const r=await authFetch('/api/generate-speech',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({engine:value,text:'Hello, welcome to the studio. How is your day going?'}),signal:controller.signal});
      const data=await r.json();
      if(!r.ok||!data.audioUrl)throw Error(data.error||'Preview unavailable.');
      if(controller.signal.aborted)return;
      const player=new Audio(data.audioUrl);
      audio.current=player;
      player.onended=()=>{if(!controller.signal.aborted)setPlaying('');};
      await player.play();
      if(!controller.signal.aborted)setPlaying('Stop preview');
    }catch(e){if(!controller.signal.aborted){setPlaying('');setError(e instanceof Error?e.message:'Preview unavailable.');}}
  }
  return <div className="min-w-0 space-y-3 text-sm text-zinc-200">
    <p className="leading-5 text-zinc-300">Venice reads the words in a preset voice. Your saved clone stays unchanged.</p>
    {error && <p role="alert" className="text-amber-200">{error} <button type="button" className="underline" onClick={()=>setRetry(n=>n+1)}>Reload voices</button></p>}
    {!models.length && !error && <p role="status">Loading Venice voices…</p>}
    {!!models.length && <>
      {!model && ['tts-kokoro','tts-chatterbox-hd'].every(id=>models.some(m=>m.id===id)) && <p className="text-xs leading-5 text-zinc-300">Try Kokoro for a wide voice selection or Chatterbox HD for expressive delivery. Preview a speaker before deciding.</p>}
      {mode==='voice' ? <label className="block">Speaker · grouped by speech model
        <select className={field} value={voice?value:''} onChange={e=>{setError('');onChange(e.target.value);}}>
          <option value="" disabled>Choose a speaker</option>
          {models.map(m=><optgroup key={m.id} label={m.name}>{m.voices.map(v=>
            <option key={v} value={veniceSelection(m.id,v)}>{v.replace(/_/g,' ')}</option>)}</optgroup>)}
        </select>
        {model && <span className="block mt-1 text-xs text-zinc-400">{model.name} · Change the model in Delivery</span>}
      </label> : <label className="block">Speech model · how it sounds
        <select className={field} value={model?.id||''} onChange={e=>{
          const next=models.find(m=>m.id===e.target.value);
          if(next){setError('');onChange(veniceSelection(next.id,next.voices.includes(voice)?voice:next.voices[0]));}
        }}>
          <option value="" disabled>Choose a speech model</option>
          {models.map(m=><option key={m.id} value={m.id}>{m.name} · {m.voices.length} voices</option>)}
        </select>
      </label>}
      {model && <>
        <p className="text-xs leading-5 text-zinc-400">{model.description}</p>
        {model.id==='tts-orpheus' && <p className="text-xs text-amber-200">Orpheus can be slow. Preview before calling.</p>}
        {mode==='delivery' && <p className="text-xs text-zinc-300">Changing models can change the speaker. Preview the new voice below.</p>}
        {mode!=='voice' && <label className="block">Speaker · whose voice you hear
          <select className={field} value={voice} onChange={e=>{setError('');onChange(veniceSelection(model.id,e.target.value));}}>
            <option value="" disabled>Choose a speaker</option>
            {model.voices.map(v=><option key={v} value={v}>{v.replace(/_/g,' ')}</option>)}
          </select>
        </label>}
        {voice && <button type="button" className="min-h-11 rounded-xl border border-white/20 px-3 text-[#E7C477]" onClick={preview}>{playing||'Preview voice'} · uses credits</button>}
      </>}
      {pair && !voice && <p role="alert">Your previous preset is unavailable. Choose another voice.</p>}
    </>}
  </div>;
}
