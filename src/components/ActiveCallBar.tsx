import { useEffect, useState, type ReactNode } from 'react';
import { Mic, MicOff, PhoneCall, PhoneOff, Square } from 'lucide-react';

export type ChatCall = { canType:boolean; ready:boolean; send:(text:string)=>boolean };

type Props = {
  status:string; muted:boolean; onMute:()=>void; onEnd:()=>void;
  onInterrupt:()=>void; holdButton?:ReactNode; onDetails?:()=>void;
};

export function ActiveCallBar({status, muted, onMute, onEnd, onInterrupt, holdButton, onDetails}:Props) {
  const connecting = status === 'connecting';
  const [seconds,setSeconds] = useState(0);
  useEffect(()=>{
    if (connecting) return;
    const start = Date.now();
    const timer = window.setInterval(()=>setSeconds(Math.floor((Date.now()-start)/1000)),1000);
    return ()=>window.clearInterval(timer);
  },[connecting]);
  const elapsed = [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  const state = status==='speaking' ? 'Speaking' : status==='thinking' ? 'Thinking' :
    muted ? 'Mic off' : status==='listening' ? 'Listening' : 'Connected';
  const control='inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white/10 text-sm font-medium hover:bg-white/15 disabled:opacity-50 sm:px-3';
  return <section aria-label="Voice call" className="flex shrink-0 flex-wrap items-center gap-1.5 border-y border-emerald-400/20 bg-[#11231f] px-2 py-2 text-white sm:gap-3 sm:px-5">
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <PhoneCall size={17} aria-hidden className="hidden text-emerald-300 sm:block"/>
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${connecting?'bg-amber-300':'bg-emerald-400 motion-safe:animate-pulse'}`}/>
      <div className="min-w-0 text-xs sm:flex sm:items-center sm:gap-3 sm:text-sm">
        <strong className="block text-emerald-200">{connecting?'Connecting…':'On call'} {!connecting && <span className="tabular-nums">{elapsed}</span>}</strong>
        <span role="status" className="text-zinc-200">{connecting?'Voice call':state}</span>
      </div>
    </div>
    {onDetails && <button type="button" className="min-h-11 px-1 text-xs text-emerald-100 underline" onClick={onDetails}>Details</button>}
    {status==='speaking' && <button type="button" title="Stop speaking" aria-label="Stop speaking" className={control} onClick={onInterrupt}><Square size={15}/></button>}
    {holdButton || <button type="button" className={control} disabled={connecting} aria-label={muted?'Unmute':'Mute'} onClick={onMute}>
      {muted?<MicOff size={17}/>:<Mic size={17}/>}<span className="hidden sm:inline">{muted?'Unmute':'Mute'}</span>
    </button>}
    <button type="button" aria-label="End call" onClick={onEnd} className={control+' !bg-red-600 hover:!bg-red-500'}>
      <PhoneOff size={17}/><span className="hidden sm:inline">End call</span>
    </button>
  </section>;
}
