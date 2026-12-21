import {useRef,useState,type FormEvent} from 'react';
import {supabase} from '../lib/supabase';
import {signupProfile} from '../utils/signupProfile';

export function ProfileFields({name=''}:{name?:string}){
  const label='block text-[10px] font-bold text-[var(--accent-primary)] uppercase tracking-wider';
  return <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-3">
    <label className={label}>Name
      <input name="displayName" autoComplete="name" maxLength={80} required defaultValue={name}
        placeholder="Your name" className="luxury-input mt-1.5 w-full px-3 py-2.5 text-sm font-normal text-white normal-case tracking-normal"/>
    </label>
    <label className={label}>Age
      <input name="age" inputMode="numeric" required maxLength={3} placeholder="18+"
        className="luxury-input mt-1.5 w-full px-3 py-2.5 text-sm font-normal text-white"/>
    </label>
    <label className={label+' col-span-2'}>Promotional code <span className="normal-case font-normal text-white/60">(optional)</span>
      <input name="promotionalCode" maxLength={64} autoCapitalize="none" autoComplete="off" spellCheck={false}
        placeholder="Enter a code" className="luxury-input mt-1.5 w-full px-3 py-2.5 text-sm font-normal text-white normal-case tracking-normal"/>
    </label>
  </div>;
}

export function TermsConsent(){
  const dialog=useRef<HTMLDialogElement>(null);
  return <div className="flex flex-wrap items-center gap-x-1 text-sm text-white/85">
    <label className="flex items-center gap-2 cursor-pointer">
      <input type="checkbox" name="terms" required aria-label="I agree to the Terms of Service" className="size-4 accent-[#E7C477]"/>I agree to the
    </label>
    <button type="button" className="text-[#E7C477] underline underline-offset-2" onClick={()=>dialog.current?.showModal()}>Terms of Service</button>
    <a className="text-zinc-300 underline" href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>
    <dialog ref={dialog} aria-labelledby="studio-terms-title" className="m-auto w-[min(92vw,32rem)] max-h-[85dvh] overflow-y-auto rounded-2xl bg-[#202024] p-5 text-white backdrop:bg-black/80">
      <h2 id="studio-terms-title" className="text-xl font-semibold">Terms of Service</h2>
      <div className="space-y-3 py-4 leading-relaxed text-white/85">
        <p>Khalil Hammoudeh PLLC · Texas, USA · December 20, 2026</p>
        <p>You must be at least 18 to use Studio. Provide accurate account details and keep your login secure.</p>
        <p>Only upload material you have permission to use. Get permission before cloning another person’s voice or likeness. Do not use Studio for fraud, harassment, nonconsensual intimate content, sexual content involving minors, or unlawful activity.</p>
        <p>You allow Studio and its service providers to process your inputs to provide the features you request. Review AI outputs for errors and third-party rights before sharing them.</p>
        <p>Paid plans renew monthly until canceled. You can cancel through Manage billing. Check the price and renewal details before confirming a purchase. One-time credit purchases do not renew or expire.</p>
        <p>Studio may restrict access for abuse or violations of these terms.</p>
      </div>
      <button type="button" className="btn-gold-primary w-full py-3" onClick={()=>dialog.current?.close()}>Back to sign-up</button>
    </dialog>
  </div>;
}

export function CompleteSignup({name}:{name:string}){
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    setBusy(true);
    try{
      const data=signupProfile(new FormData(event.currentTarget));
      const result=await supabase.auth.updateUser({data});
      if(result.error)throw result.error;
    }catch(e){setError(e instanceof Error?e.message:'Unable to save your details. Please try again.')}
    finally{setBusy(false)}
  }
  return <main className="studio-public-theme grid min-h-dvh place-items-center bg-[#121214] p-4 text-white">
    <form onSubmit={save} className="w-full max-w-md space-y-5 rounded-3xl bg-[#202024] p-6">
      <h1 className="text-2xl font-semibold">Finish creating your account</h1>
      <ProfileFields name={name}/>
      <TermsConsent/>
      {error&&<p role="alert" className="text-sm text-red-400">{error}</p>}
      <button type="submit" disabled={busy} className="btn-gold-primary w-full py-3">{busy?'Saving…':'Continue to Studio'}</button>
      <button type="button" disabled={busy} className="w-full text-sm" onClick={()=>void supabase.auth.signOut()}>Sign out</button>
    </form>
  </main>;
}
