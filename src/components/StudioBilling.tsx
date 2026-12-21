import {PolicyLinks} from '../components/PolicyLinks';
import {ownerAlerts,type GenerationHealth} from '../utils/ownerAlerts';
import {PromoPanel,PromoManager,type Promotion} from './Promotions';
import {parseTopUp} from '../../shared/customCredits';
import {useState,useRef,useEffect} from 'react';
import {studioPlans,markup,retailCredits,type Category} from '../../shared/studioPlans';
import {RefreshCcw,Wallet,Check} from 'lucide-react';

export interface BillingAccount {
  credits:number; spendingPaused?:boolean; isCreator?:boolean; subscriptionStatus:string; enabled?:boolean;
  planName?:string; available?:string[]; portal?:boolean; testMode?:boolean;
  expiry?:{remaining:number;expires:string};
  promotion?:Promotion;
  salesCents?:string;
  health?: GenerationHealth;
  usage?:{jobs:number;cost:string;charged:string};
}
type Props={
  account:BillingAccount|null; busy:string|null;
  checkout:(id:string,type:'subscription'|'credits',amountCents?:number)=>void;
  portal:()=>void; refresh:()=>void;
};
const format=(n:number)=>n.toLocaleString('en-US');
const money=(n:number)=>n.toLocaleString('en-US',{style:'currency',currency:'USD'});
const action='rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold hover:border-amber-300 disabled:opacity-50 disabled:cursor-not-allowed';
const panel='rounded-2xl border border-white/10 p-4 bg-white/[.025]';
const labels:Record<Category,string>={image:'Standard image',premium:'Premium image',edit:'Image editing',video:'Video',avatar:'Talking avatar',speech:'Voice generation',clone:'Voice cloning',call:'Live call minute',analysis:'Analysis',chat:'Text chat'};

function PricingLab({usage,salesCents}:{salesCents?:string;usage:BillingAccount['usage']}){
  const [category,setCategory]=useState<Category>('image');
  const [cost,setCost]=useState('0.0336');
  const [tier,setTier]=useState('creator');
  const plan=studioPlans.find(p=>p.id===tier)!;
  const unit=Number(cost);
  const valid=Number.isFinite(unit)&&unit>0&&unit<100000;
  const price=valid?retailCredits(unit,markup[category]):0;
  const retail=price*plan.dollars/plan.credits;
  return <details className={panel}>
    <summary className="cursor-pointer text-sm font-semibold text-amber-200">Owner · Costs and pricing</summary>
    {usage&&<p className="my-4 text-sm">Last 30 days · {format(usage.jobs)} successful jobs · {money(Number(usage.cost))} in provider costs · {format(Number(usage.charged))} credits charged</p>}
    {salesCents!=null&&<p className="text-sm mb-2">{money(Number(salesCents)/100)} collected in the last 30 days, before fees and refunds</p>}
    <p className="text-xs text-zinc-400">Includes owner jobs and estimated costs when invoices are unavailable. Historical credits may use the previous scale.</p>
    <h4 className="mt-5 mb-2 font-semibold">Estimate a sale</h4>
    <div className="grid gap-3 sm:grid-cols-3 text-sm">
      <label>Feature<select className="mt-1 w-full rounded-lg bg-zinc-900 p-2" value={category} onChange={e=>setCategory(e.target.value as Category)}>
        {Object.entries(labels).map(([key,name])=><option key={key} value={key}>{name}</option>)}
      </select></label>
      <label>API cost ($)<input className="mt-1 w-full rounded-lg bg-zinc-900 p-2" type="number" step="any" min="0" value={cost} onChange={e=>setCost(e.target.value)}/></label>
      <label>Plan<select className="mt-1 w-full rounded-lg bg-zinc-900 p-2" value={tier} onChange={e=>setTier(e.target.value)}>
        {studioPlans.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
    </div>
    <p aria-live="polite" className="mt-4 text-amber-200 text-sm">{valid?
      `${markup[category]}% markup · ${format(price)} credits · ${money(retail)} revenue · ${money(retail-unit)} gross profit (${((retail-unit)*100/retail).toFixed(1)}%)`:'Enter a positive cost under $100,000.'}</p>
    <p className="mt-1 text-xs text-zinc-400">Uses standard rates and full plan usage, before fees and overhead. This calculator doesn’t change prices.</p>
  </details>;
}

export function StudioBilling({account,busy,checkout,portal,refresh}:Props){
  const subscribed=account && ['active','trialing'].includes(account.subscriptionStatus);
  const available=(id:string)=>!!account?.available?.includes(id);
  return <section className="space-y-4 text-[var(--text-primary)]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-xl font-semibold flex items-center gap-2"><Wallet size={20} className="text-amber-300"/>Plans & credits</h3>
      <button type="button" className={action} onClick={refresh}><RefreshCcw className="inline mr-2" size={14}/>Refresh</button>
    </div>
    {account?.enabled&&account.isCreator&&<PromoManager/>}
    {account?.enabled&&!account.isCreator&&!account.spendingPaused&&<PromoPanel promo={account.promotion}
      disabled={!!busy||!available('custom')} buy={()=>checkout('offer','credits')}/>}
    <div className={panel}>
      <div className="flex flex-wrap justify-between gap-2 items-center">
        <div><p className="text-xs text-zinc-400">{account?.isCreator?'Owner · No credit deductions':subscribed?account.planName||'Subscribed':'Available balance'}</p>
        <p className="text-2xl font-semibold mt-1">{account?`${format(account.credits)} ${account.enabled?'':'legacy '}credits`:'Balance unavailable'}</p></div>
        {account?.portal&&<button disabled={!!busy} className={action} onClick={portal}>Manage billing</button>}
      </div>
      {account?.expiry&&<p className="text-sm mt-2">{format(account.expiry.remaining)} credits expire on {new Date(account.expiry.expires).toLocaleDateString()}.</p>}
      {account?.enabled&&!account.spendingPaused&&!account.isCreator&&account.credits<10&&<p role="status" className="mt-2 text-amber-300 text-sm">{account.credits <= 0 ? 'Out of credits' : 'Low balance · Fewer than 10 credits left'}</p>}
    </div>
    {account?.spendingPaused?<p role="alert" className="text-sm text-amber-300">Spending and purchases are paused while we review a refund or dispute. Contact support before buying more credits.</p>:!account?.available?.length?<p className="text-sm text-zinc-400">Plan preview · Purchases are disabled. Your balance is unchanged.</p>:account.testMode&&<p className="text-sm text-amber-200">Stripe test mode · No real payments</p>}
    <div className="grid gap-3" style={{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,190px),1fr))'}}>
      {studioPlans.map(p=>{
        const featured=p.id==='creator';
        const current=subscribed&&account.planName===p.name;
        return <article key={p.id} className={panel+(featured?' !border-amber-300/70 !bg-amber-300/[.05]':'')}>
          <h4 className="font-semibold">{p.name}{featured&&<span className="ml-2 text-[10px] uppercase tracking-wider text-amber-300">Featured</span>}</h4>
          <p className="my-3"><strong className="text-3xl">${p.dollars}</strong><span className="text-zinc-400 text-xs"> / month</span></p>
          <p className="text-sm text-amber-200">{format(p.credits)} credits / month</p>
          <ul className="text-sm my-4 space-y-2">{[`${p.personas??'Unlimited'} personas`,`${p.parallel} concurrent job${p.parallel>1?'s':''}`,`${p.rollover} month${p.rollover>1?'s':''} rollover`].map(text=><li key={text}><Check size={13} className="inline mr-1 text-zinc-400"/>{text}</li>)}</ul>
          <button className={action+' w-full '+(featured?'bg-[#E7C477] text-black':'')} disabled={!!busy||!account||!upgrades(account).some(x=>x.id===p.id)||!available(p.id)} onClick={()=>checkout(p.id,'subscription')}>{current?'Current plan':busy===p.id?'Opening…':!available(p.id)?'Coming soon':subscribed?p.dollars>(studioPlans.find(x=>x.name===account.planName)?.dollars??Infinity)?'Upgrade to '+p.name:'Lower tier':'Choose '+p.name}</button>
        </article>;
      })}
    </div>
    <p className="text-xs text-zinc-400">{subscribed&&'Upgrades charge the full new monthly price immediately and restart billing without a refund for unused days. '}Plans renew monthly until canceled. Unused monthly credits roll over for the period shown. Credits closest to expiry are spent first.</p>
    <div className={panel}><TopUp busy={busy} enabled={available('custom')} checkout={checkout}/></div>
    <PolicyLinks/>
    {account?.isCreator && account.health && <section className={panel}>
      <h4 className="font-semibold">Generation activity · Last 24 hours</h4>
      <p className="mt-2 text-sm">{money(Number(account.health.spend24h))} estimated spend · {account.health.failures24h} failed jobs</p>
      <p className="mt-1 text-xs text-zinc-400">Tracked jobs only. Alerts at ${account.health.alertUsd} or 3 failures. Spending continues.</p>
      {ownerAlerts(account.health).map(message=><p key={message} role="alert" className="mt-2 text-amber-300">{message}</p>)}
    </section>}
    {account?.isCreator&&<PricingLab usage={account.usage} salesCents={account.salesCents}/>}
  </section>;
}

function upgrades(a:BillingAccount){
  if(['none','canceled'].includes(a.subscriptionStatus))return studioPlans;
  const current=studioPlans.find(p=>p.name===a.planName);
  return current&&a.subscriptionStatus==='active'?studioPlans.filter(p=>p.dollars>current.dollars):[];
}

export function CreditChoices({account,checkout,portal,returning}:Pick<Props,'account'|'checkout'|'portal'>&{returning?:boolean}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [requested,setRequested]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const previous=useRef<number|undefined>(undefined);
  const eligible=account?.enabled&&!account.isCreator&&!account.spendingPaused;
  useEffect(()=>{
    const shortage=()=>setRequested(true);
    window.addEventListener('studio:shortage',shortage);
    return ()=>window.removeEventListener('studio:shortage',shortage);
  },[]);
  useEffect(()=>{
    if(!account)return;
    if(eligible&&account.credits===0&&previous.current!==0&&(!returning||previous.current!==undefined))setRequested(true);
    previous.current=account.credits;
  },[account,eligible,returning]);
  const open=!!(requested&&eligible&&account?.available?.length);
  useEffect(()=>{
    if(open)dialog.current?.showModal();
  },[open]);
  if(!open||!account)return null;
  const plans=upgrades(account).filter(p=>account.available?.includes(p.id));
  const run=async(fn:()=>unknown)=>{
    if(busy)return;
    setBusy(true);setError('');
    try{await fn()}catch(e){setError(e instanceof Error?e.message:'Could not open Stripe. Please try again.')}
    finally{setBusy(false)}
  };
  return <dialog ref={dialog} aria-labelledby="credit-title" onClose={()=>{setRequested(false);setError('')}}
    className="m-auto w-[min(94vw,34rem)] max-h-[90dvh] overflow-auto rounded-3xl border border-white/10 bg-[#19191d] p-5 text-white backdrop:bg-black/70">
    <div className="flex items-center justify-between">
      <span className="text-sm text-amber-200">{format(account.credits)} credits left</span>
      <button type="button" aria-label="Close" className="p-2" onClick={()=>dialog.current?.close()}>✕</button>
    </div>
    <h2 id="credit-title" className="text-xl font-semibold">{account.credits?'You need more credits':'You’re out of credits'}</h2>
    {account.testMode&&<p>Stripe test mode</p>}
    <TopUp busy={busy?'custom':null} enabled={!!account.available?.includes('custom')}
      checkout={(id,type,cents)=>run(()=>checkout(id,type,cents))}/>
    <h3 className="mt-5 border-t border-white/10 pt-4 font-semibold">{plans.length?'Upgrade plan':account.planName==='Studio'?'You’re on the highest plan':'Manage your plan'}</h3>
    {!!plans.length&&<p className="mb-3 text-sm text-zinc-400">{account.subscriptionStatus==='active'?'Pay the full new monthly price today. Your billing month restarts without a refund for unused days.':'Plans renew monthly until canceled.'}</p>}
    {plans.map(p=><button key={p.id} disabled={busy} className={action+' mb-2 flex w-full flex-wrap justify-between gap-1'} onClick={()=>run(()=>checkout(p.id,'subscription'))}>
      <span>{p.name} · {format(p.credits)} credits</span><span>${p.dollars}/month</span></button>)}
    {!plans.length&&account.portal&&<button disabled={busy} className={action+' mt-2'} onClick={()=>run(portal)}>Manage billing</button>}
    <p className="mt-2 text-xs text-zinc-400" role="status">{busy?'Opening Stripe…':'Review and confirm on Stripe.'}</p>
    {error&&<p role="alert" className="text-amber-200">{error}</p>}
  </dialog>;
}

export function TopUp({busy,enabled,checkout}:Pick<Props,'busy'|'checkout'>&{enabled:boolean}){
  const [amount,setAmount]=useState('');
  const cents=parseTopUp(amount);
  const invalid=amount!==''&&!cents;
  return <div className="mt-2 space-y-3">
    <h3 className="font-semibold">Buy more credits</h3>
    <p className="text-sm text-zinc-400">$1 = 100 credits · One-time purchase · Never expires</p>
    <div className="grid grid-cols-2 items-center gap-3">
      <label className="min-w-0 text-xs text-zinc-400">Amount (USD)
        <span className="mt-1 flex items-center gap-2 rounded-xl border border-white/20 px-3 py-2 text-lg text-white focus-within:border-amber-300">
          $<input inputMode="decimal" placeholder="0.00" value={amount} aria-label="Amount in US dollars"
            aria-invalid={invalid} onChange={e=>setAmount(e.target.value)}
            className="min-w-0 w-full bg-transparent outline-none tabular-nums"/>
        </span>
      </label>
      <div className="min-w-0 text-xs text-zinc-400">You receive
        <output aria-live="polite" className="mt-1 block py-2 text-lg font-semibold text-amber-200 tabular-nums">{cents?format(cents):'—'} credits</output>
      </div>
    </div>
    {invalid&&<p role="alert" className="text-sm text-amber-200">Enter $0.50 to $999,999.99 with up to two decimal places.</p>}
    <button type="button" className={action+' w-full bg-[#E7C477] text-black'} disabled={!!busy||!enabled||!cents}
      onClick={()=>cents&&checkout('custom','credits',cents)}>
      {!enabled?'Top-ups unavailable':busy==='custom'?'Opening Stripe…':cents?'Continue to Stripe · '+money(cents/100):'Continue to Stripe'}
    </button>
  </div>;
}
