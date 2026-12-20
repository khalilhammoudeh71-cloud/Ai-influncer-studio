import {validTopUp} from '../shared/customCredits';
import {products,studioPlans,markup,retailCredits,type Category,type Product} from '../shared/studioPlans';
export const creditsEnabled=()=>process.env.STUDIO_CREDITS_V2==='true';
export function priceId(p:Product){
  const id=process.env['STRIPE_PRICE_'+p.id.toUpperCase()];
  return id && /^price_[a-zA-Z0-9]+$/.test(id)?id:undefined;
}
export function skuForPrice(id:unknown){
  const matches=products.filter(p=>id && priceId(p)===id);
  return matches.length===1?matches[0]:undefined;
}
export function planFor(id:unknown){return studioPlans.find(p=>priceId(p)===id && !!id)}
export function rate(category:Category,model?:string){
  if(model && process.env.STUDIO_MODEL_MARKUPS){
    const rates=JSON.parse(process.env.STUDIO_MODEL_MARKUPS);
    if(Object.prototype.hasOwnProperty.call(rates,model)){
      const value=rates[model];
      if(!Number.isInteger(value)||value<0||value>1000)throw new Error('Invalid model markup');
      return value;
    }
  }
  return markup[category];
}
export function quoteCredits(category:Category,cost:number,count=1,model?:string){
  const tier=category==='image' && /^(?:openai:)?gpt-image-2\.[56]-(?:sunburst|flare)$/i.test(model||'')?'premium':category;
  return retailCredits(cost,rate(tier,model),count);
}
export function paymentGrant(event:string,o:any){
  const recurring=event==='invoice.paid';
  if(!recurring && event!=='checkout.session.completed')return;
  if(typeof o?.id!=='string'||typeof o.customer!=='string'||o.currency!=='usd')return;
  if(recurring && (o.status!=='paid'||!['subscription_create','subscription_cycle','subscription_update'].includes(o.billing_reason)
    ||o.lines?.has_more || o.lines?.data?.length!==1 || o.amount_remaining!==0))return;
  if(!recurring && (o.payment_status!=='paid'||o.mode!=='payment'||o.metadata?.type!=='credits'))return;
  const line=recurring?o.lines.data[0]:null;
  // Only a full, newly billed month qualifies. Never award a proration.
  if(recurring && o.billing_reason==='subscription_update' &&
    (line?.type!=='subscription'||line.proration!==false||line.amount!==o.amount_paid||
     !Number.isSafeInteger(line.period?.start)||line.period.end-line.period.start<28*86400||
     line.period.end-line.period.start>31*86400))return;
  const price=recurring?line.price?.id??line.pricing?.price_details?.price:o.metadata?.priceId;
  if(!recurring && price==='custom'){
    const cents=o.amount_total;
    if(!validTopUp(cents)||o.metadata.amountCents!==String(cents)||!o.metadata.userId||
      o.amount_subtotal!==cents||o.status!=='complete')return;
    return {sku:{id:'custom',credits:cents,dollars:cents/100},customer:o.customer,price,
      subscription:null,receipt:o.id,periodEnd:null};
  }
  const sku=skuForPrice(price);
  if(!sku || recurring!==('parallel' in sku) || (recurring?o.amount_paid:o.amount_total)!==sku.dollars*100)return;
  const subscription=recurring?o.subscription??o.parent?.subscription_details?.subscription:null;
  if(recurring && (line.quantity!==1 || typeof subscription!=='string'|| !Number.isSafeInteger(line.period?.end)))return;
  if(!recurring && !o.metadata?.userId)return;
  return {sku,customer:o.customer,price,subscription,receipt:o.id,periodEnd:line?.period?.end??null};
}
