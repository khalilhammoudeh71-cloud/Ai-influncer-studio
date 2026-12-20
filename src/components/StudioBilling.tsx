import {useState} from 'react';
import {studioPlans,topUps,markup,retailCredits,type Category} from '../../shared/studioPlans';
import {RefreshCcw,Wallet,Check} from 'lucide-react';

export interface BillingAccount {
  credits:number; spendingPaused?:boolean; isCreator?:boolean; subscriptionStatus:string; enabled?:boolean;
  planName?:string; available?:string[]; portal?:boolean; testMode?:boolean;
  expiry?:{remaining:number;expires:string};
  salesCents?:string;
  usage?:{jobs:number;cost:string;charged:string};
}
type Props={
  account:BillingAccount|null; busy:string|null;
  checkout:(id:string,type:'subscription'|'credits')=>void;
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
    <div className={panel}>
      <div className="flex flex-wrap justify-between gap-2 items-center">
        <div><p className="text-xs text-zinc-400">{account?.isCreator?'Owner · No credit deductions':subscribed?account.planName||'Subscribed':'Available balance'}</p>
        <p className="text-2xl font-semibold mt-1">{account?`${format(account.credits)} ${account.enabled?'':'legacy '}credits`:'Balance unavailable'}</p></div>
        {account?.portal&&<button disabled={!!busy} className={action} onClick={portal}>Manage billing</button>}
      </div>
      {account?.expiry&&<p className="text-sm mt-2">{format(account.expiry.remaining)} credits expire on {new Date(account.expiry.expires).toLocaleDateString()}.</p>}
      {account?.enabled&&!account.spendingPaused&&!account.isCreator&&account.credits<100&&<p role="status" className="mt-2 text-amber-300 text-sm">Low balance · Fewer than 100 credits left</p>}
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
          <button className={action+' w-full '+(featured?'bg-[#E7C477] text-black':'')} disabled={!!busy||!!subscribed||!available(p.id)} onClick={()=>checkout(p.id,'subscription')}>{current?'Current plan':busy===p.id?'Opening…':!available(p.id)?'Coming soon':'Choose '+p.name}</button>
        </article>;
      })}
    </div>
    <p className="text-xs text-zinc-400">Plans renew monthly until canceled. Unused monthly credits roll over for the period shown. Credits closest to expiry are spent first.</p>
    <div className={panel}><h4 className="font-semibold">One-time top-ups</h4><p className="text-sm text-zinc-400 mt-1 mb-3">Top-up credits never expire.</p>
      <div className="flex flex-wrap gap-2">{topUps.map(p=><button key={p.id} className={action} disabled={!!busy||!available(p.id)} onClick={()=>checkout(p.id,'credits')}>{busy===p.id?'Opening…':`${p.name} · $${p.dollars}`}</button>)}</div>
    </div>
    {account?.isCreator&&<PricingLab usage={account.usage} salesCents={account.salesCents}/>}
  </section>;
}
