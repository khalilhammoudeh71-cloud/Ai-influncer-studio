import type Stripe from 'stripe';
import {planFor} from './studioBilling';

// Keep the upgrade flow separate from the default cancellation portal.
export async function upgradePlan(stripe:Stripe,customer:string,current:string,target:Stripe.Price,origin:string){
  const from=planFor(current), to=planFor(target.id);
  if(!from||!to||from.dollars>=to.dollars)return;
  const list=await stripe.subscriptions.list({customer,status:'all',limit:100});
  const live=list.data.filter(s=>!['canceled','incomplete_expired'].includes(s.status));
  const sub=live[0], item=sub?.items.data[0];
  if(list.has_more||live.length!==1||sub.customer!==customer||sub.status!=='active'||sub.pending_update||
    sub.schedule||sub.cancel_at_period_end||sub.cancel_at||sub.pause_collection||sub.collection_method!=='charge_automatically'||
    sub.items.data.length!==1||!item||item.quantity!==1||item.price.id!==current)return;
  const product=(p:Stripe.Price)=>typeof p.product==='string'?p.product:p.product.id;
  const tag='studio_upgrade_v1_'+current+'_'+target.id;
  const portal=stripe.billingPortal;
  const configs=await portal.configurations.list({active:true,limit:100});
  const config=configs.data.find(c=>c.metadata?.studioUpgrade===tag)??await portal.configurations.create({
    metadata:{studioUpgrade:tag},
    business_profile:{headline:'Review your Studio upgrade'},
    features:{subscription_update:{enabled:true,default_allowed_updates:['price'],
      billing_cycle_anchor:'now',proration_behavior:'none',
      products:[item.price,target].map(p=>({product:product(p),prices:[p.id]}))}}
  },{idempotencyKey:tag});
  const update=config.features.subscription_update;
  if(config.is_default||!update.enabled||update.billing_cycle_anchor!=='now'||update.proration_behavior!=='none')return;
  return portal.sessions.create({customer,configuration:config.id,return_url:origin+'/',
    flow_data:{type:'subscription_update_confirm',subscription_update_confirm:{
      subscription:sub.id,items:[{id:item.id,price:target.id,quantity:1}]},
      after_completion:{type:'redirect',redirect:{return_url:origin+'/?stripe_checkout=upgrade'}}}});
}
