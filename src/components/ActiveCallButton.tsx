import { type ReactNode } from 'react';
import { Mic, MicOff, PhoneOff, Square } from 'lucide-react';

export type ChatCall = { avatar?: ReactNode; muted?:boolean; remoteAudio?:()=>MediaStream|undefined; canType:boolean; ready:boolean; send:(text:string)=>boolean };

type Props = {
  allowMuteWhileConnecting?: boolean; route?:string; settings?:ReactNode; status:string; muted:boolean; onMute:()=>void; onEnd:()=>void;
  onInterrupt:()=>void; holdButton?:ReactNode;
};

export function ActiveCallButton({allowMuteWhileConnecting, route, settings, status, muted, onMute, onEnd, onInterrupt, holdButton}:Props) {
  const connecting = status === 'connecting';
  const action = connecting ? 'Cancel call' : 'End call';
  const mic = muted ? 'Unmute' : 'Mute';
  const control = 'inline-flex size-11 items-center justify-center rounded-xl hover:bg-white/10 disabled:opacity-50';
  return <div className="flex items-center rounded-xl border border-white/15 bg-white/5 text-white">
    {settings}
    {status === 'speaking' && <button type="button" title="Stop speaking" aria-label="Stop speaking" className={control} onClick={onInterrupt}><Square size={15}/></button>}
    {holdButton || <button type="button" className={control} disabled={connecting && !allowMuteWhileConnecting} title={mic} aria-label={mic} onClick={onMute}>
      {muted ? <MicOff size={17} className="text-amber-300"/> : <Mic size={17}/>}
    </button>}
    <button type="button" aria-label={action} title={action} onClick={onEnd}
      className={`flex min-h-11 items-center gap-1.5 rounded-r-xl px-2 text-xs font-semibold text-zinc-950 hover:bg-red-500 hover:text-white sm:px-3 sm:text-sm ${connecting ? 'bg-amber-300' : 'bg-emerald-400'}`}>
      <PhoneOff size={16} aria-hidden/>
      <span role="status" className="flex flex-col items-start leading-tight">
        {route && <span className="text-[10px] font-medium">{route}</span>}
        <span>{connecting ? 'Connecting…' : 'On call'}</span>
      </span>
    </button>
  </div>;
}
