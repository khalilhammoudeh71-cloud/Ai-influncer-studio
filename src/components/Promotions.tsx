import {useState} from 'react';
import toast from 'react-hot-toast';
import {api} from '../services/apiService';
import {parseTopUp} from '../../shared/customCredits';

const input='mt-1 w-full rounded-xl bg-black/25 border border-white/15 px-3 py-2 text-white';
const button='btn-gold-primary rounded-xl px-4 py-2 disabled:opacity-50';
const price=(n:number)=>'$'+(n/100).toFixed(2);
const describe=(c:{credits:number;cents:number})=>c.cents?
  c.credits.toLocaleString()+' credits for '+price(c.cents)+' (normally '+price(c.credits)+')':
  c.credits.toLocaleString()+' bonus credits';

export function PromoManager(){
  const [rows,setRows]=useState<Awaited<ReturnType<typeof api.billing.promotions>>>([]);
  const [busy,setBusy]=useState(false);
  const [paid,setPaid]=useState(false);
  const [error,setError]=useState('');
  async function run(body:Record<string,unknown>,form?:HTMLFormElement){
    setBusy(true);setError('');
    try{
      setRows(await api.billing.promotions(body));
      if(form){form.reset();setPaid(false);toast.success('Code created')}
    }catch(e){setError(e instanceof Error?e.message:'Unable to manage codes.')}
    finally{setBusy(false)}
  }
  return <details className="rounded-2xl border border-white/10 p-4 text-sm"
    onToggle={e=>{if(e.currentTarget.open)void run({action:'list'})}}>
    <summary className="cursor-pointer font-semibold">Manage promotional codes</summary>
    <form className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" onSubmit={e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      const cents=paid?parseTopUp(String(data.get('price'))):0;
      const credits=Number(data.get('credits'));
      if(!Number.isFinite(Date.parse(String(data.get('expires')))))return setError('Choose a valid expiration date.');
      if(cents===undefined||cents>=credits)return setError('Use a price of at least $0.50 and below the regular credit price.');
      void run({action:'create',code:data.get('code'),credits,cents,limit:Number(data.get('limit')),
        expires:new Date(String(data.get('expires'))).toISOString()},e.currentTarget);
    }}>
      <label>Code<input name="code" pattern="[a-zA-Z0-9_\-]{3,64}" placeholder="WELCOME" required className={input}/></label>
      <label>Reward<select className={input} value={paid?'paid':'free'} onChange={e=>setPaid(e.target.value==='paid')}>
        <option value="free">Free bonus credits</option><option value="paid">Discounted credit pack</option>
      </select></label>
      <label>Credits per account<input name="credits" type="number" min={1} max={1000000} required className={input}/></label>
      {paid&&<label>Discounted price (USD)<input name="price" required inputMode="decimal" className={input}/></label>}
      <label>Maximum accounts<input name="limit" type="number" min={1} max={1000000} required className={input}/></label>
      <label>Expires (local time)<input type="datetime-local" required name="expires" className={input}/></label>
      <p className="text-zinc-400 sm:col-span-2">One code per account. Claiming reserves a spot. Expiration or disabling stops new claims and checkout starts. Open Stripe sessions can still be paid.</p>
      <button className={button} disabled={busy}>Create code</button>
    </form>
    {error&&<p role="alert" className="text-red-400">{error}</p>}
    {rows.map(r=><div key={r.code} className="mt-4 border-t border-white/10 pt-3">
      <strong className="break-all text-amber-200">{r.code}</strong> · {describe(r)}
      <p>{r.used} / {r.claim_limit} claimed · {new Date(r.expires).toLocaleString()}</p>
      {!r.enabled?'Disabled':Date.parse(r.expires)<=Date.now()?'Expired':
        <button type="button" disabled={busy} className="text-red-300" onClick={()=>{
          if(window.confirm('Disable '+r.code+' permanently?'))void run({action:'disable',code:r.code})
        }}>Disable code</button>}
    </div>)}
  </details>
}

export type Promotion={code:string;credits:number;cents:number;active:boolean;expires:string;paid_at?:string};
export function PromoPanel({promo,buy,disabled}:{promo?:Promotion;buy:()=>void;disabled:boolean}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  if(promo)return <div className="rounded-xl border border-amber-200/25 p-4 text-sm">
    <strong className="text-amber-200">{promo.code}</strong> · {describe(promo)}
    {!promo.cents||promo.paid_at?' · Applied':!promo.active?' · Offer ended':
      <div className="mt-2"><p>Available until {new Date(promo.expires).toLocaleString()}</p>
      <button className={button+' mt-2'} type="button" disabled={disabled} onClick={buy}>Buy for {price(promo.cents)}</button></div>}
  </div>;
  return <details><summary className="cursor-pointer text-sm text-amber-200">Have a promotional code?</summary>
    <form className="mt-2 flex items-end gap-2" onSubmit={async e=>{
      e.preventDefault();setBusy(true);setError('');
      try{
        const r=await api.billing.redeem(String(new FormData(e.currentTarget).get('code')));
        toast.success(r.cents?'Offer unlocked':r.repeat?'Already applied':describe(r)+' added');
        window.dispatchEvent(new Event('studio:balance'));
      }catch(e){setError(e instanceof Error?e.message:'Unable to redeem code.')}
      finally{setBusy(false)}
    }}>
      <label className="min-w-0 text-sm">One code per account<input required maxLength={64} name="code" className={input}/></label>
      <button className={button} disabled={busy}>Redeem</button>
    </form>
    {error&&<p role="alert" className="text-sm text-red-400">{error}</p>}
  </details>
}
