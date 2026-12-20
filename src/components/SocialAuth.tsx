import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { authAvailability, providers, socialError, type LoginProvider } from '../utils/socialAuth';

type Props={userId?:string; disabled?:boolean; onStart?:()=>void; onBusy?:(busy:boolean)=>void};

export function SocialAuth({userId,disabled,onStart,onBusy}:Props){
  const [available,setAvailable]=useState<ReturnType<typeof authAvailability>>();
  const [linked,setLinked]=useState<string[]>([]);
  const [busy,setBusy]=useState<LoginProvider>();
  const [error,setError]=useState('');
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),10000);
    let live=true;
    async function load(){
      const response=await fetch(import.meta.env.VITE_SUPABASE_URL+'/auth/v1/settings',{
        headers:{apikey:import.meta.env.VITE_SUPABASE_ANON_KEY},signal:controller.signal,cache:'no-store'
      });
      if(!response.ok)throw Error();
      const settings=authAvailability(await response.json());
      if(userId){
        const {data,error}=await supabase.auth.getUser();
        if(error || data.user?.id!==userId)throw Error();
        if(live)setLinked(data.user.identities?.map(identity=>identity.provider)||[]);
      }
      if(live)setAvailable(settings);
    }
    void load().catch(()=>{if(live)setError('Couldn’t check sign-in methods.');}).finally(()=>clearTimeout(timer));
    return ()=>{live=false;clearTimeout(timer);controller.abort();};
  },[userId,attempt]);

  async function start(provider:LoginProvider){
    if(disabled || busy || !available?.[provider] || linked.includes(provider))return;
    setBusy(provider);onBusy?.(true);setError('');
    try{
      const options={redirectTo:window.location.origin+'/',skipBrowserRedirect:true,
        ...(provider==='google'?{queryParams:{prompt:'select_account'}}:{})};
      if(userId){
        const {data,error}=await supabase.auth.getUser();
        if(error || data.user?.id!==userId)throw Error();
      }
      const result=userId ? await supabase.auth.linkIdentity({provider,options})
        : await supabase.auth.signInWithOAuth({provider,options});
      if(result.error || !result.data.url){setError(socialError(result.error?.code));return;}
      onStart?.();
      window.location.assign(result.data.url);
    }catch{setError(socialError());}
    finally{setBusy(undefined);onBusy?.(false);}
  }

  return <section aria-label="Sign-in methods" className={userId?'mb-6 rounded-2xl border border-white/10 p-4':'relative z-10'}>
    {userId && <><h3 className="font-semibold">Sign-in methods</h3>
      <p className="mb-4 mt-1 text-sm text-zinc-400">Connect another login to this workspace. Your email and password will still work.</p></>}
    <div className="grid gap-2">
      {(['google','apple'] as const).map(provider=>{
        if(provider==='apple' && !available?.apple)return null;
        const connected=linked.includes(provider);
        const label=providers[provider];
        const text=busy===provider?'Connecting…':connected?label+' · Connected':!available?label:!available[provider]?label+' · Unavailable':(userId?'Connect ':'Continue with ')+label;
        return <button key={provider} type="button" disabled={disabled || !!busy || connected || !available?.[provider]}
          onClick={()=>void start(provider)}
          className={'flex min-h-12 items-center justify-center gap-3 rounded-full border border-white/20 px-4 text-sm font-semibold disabled:opacity-60 '+(provider==='google'?'bg-white text-black':'bg-black text-white')}>
          {provider==='google' ?
                        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                          <path fill="#4285F4" d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.482h4.844a4.14 4.14 0 0 1-1.797 2.715v2.258h2.909c1.703-1.568 2.684-3.878 2.684-6.614Z" />
                          <path fill="#34A853" d="M9 18c2.43 0 4.468-.806 5.956-2.181l-2.909-2.258c-.806.54-1.836.859-3.047.859-2.344 0-4.328-1.585-5.037-3.715H.955v2.332A9 9 0 0 0 9 18Z" />
                          <path fill="#FBBC05" d="M3.963 10.705A5.41 5.41 0 0 1 3.682 9c0-.592.102-1.168.281-1.705V4.963H.955A9 9 0 0 0 0 9c0 1.452.347 2.827.955 4.037l3.008-2.332Z" />
                          <path fill="#EA4335" d="M9 3.58c1.322 0 2.508.454 3.441 1.346l2.581-2.581C13.464.892 11.426 0 9 0A9 9 0 0 0 .955 4.963l3.008 2.332C4.672 5.165 6.656 3.58 9 3.58Z" />
                        </svg>
          : <svg width="18" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.05 12.54c.03 3.16 2.77 4.21 2.8 4.22-.02.08-.44 1.5-1.45 2.97-.87 1.27-1.78 2.53-3.2 2.56-1.4.03-1.85-.83-3.45-.83-1.6 0-2.1.8-3.42.86-1.37.05-2.42-1.37-3.3-2.64C3.25 17.1 1.89 12.4 3.72 9.22a5.14 5.14 0 0 1 4.36-2.64c1.36-.03 2.65.91 3.46.91.81 0 2.33-1.13 3.94-.96.68.03 2.56.28 3.76 2.04-.1.06-2.24 1.3-2.19 3.97ZM15.1 4.84c.73-.88 1.22-2.11 1.09-3.34-1.05.04-2.33.7-3.09 1.58-.68.79-1.28 2.05-1.12 3.25 1.17.09 2.37-.6 3.12-1.49Z"/></svg>}
          {text}
        </button>;
      })}
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-amber-200">{error} {!available && <button type="button" className="underline" onClick={()=>{setError('');retry(n=>n+1);}}>Retry</button>}</p>}
  </section>;
}
