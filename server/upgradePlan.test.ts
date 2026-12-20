import test from 'node:test';
import assert from 'node:assert/strict';
import {upgradePlan} from './upgradePlan';
import {paymentGrant} from './studioBilling';
import {checkCreditShortage} from '../src/services/creditShortage';
process.env.STRIPE_PRICE_CREATOR='price_creator';
process.env.STRIPE_PRICE_STARTER='price_starter';
test('upgrade requires a single matching active subscription and Stripe confirmation',async()=>{
 const item={id:'si',quantity:1,price:{id:'price_starter',product:'p1'}};
 const sub={id:'sub',items:{data:[item]},status:'active',collection_method:'charge_automatically',customer:'cus'};
 let data=[sub],count=0;
 const stripe:any={subscriptions:{list:async()=>({data})},billingPortal:{
 configurations:{list:async()=>({data:[]}),create:async(x:any)=>({...x,id:'cfg'})},
 sessions:{create:async(x:any)=>{count++;return x}}}};
 const call=(id='price_creator')=>upgradePlan(stripe,'cus','price_starter',{id,product:'p2'} as any,'https://studio.example');
 const result:any=await call();
 assert.equal(result.flow_data.subscription_update_confirm.subscription,'sub');
 assert.equal(result.flow_data.subscription_update_confirm.items[0].price,'price_creator');
 await call('price_starter');
 for(const rows of [[],[sub,sub],[{...sub,customer:'other'}],[{...sub,status:'past_due'}]]){
   data=rows;assert.equal(await call(),undefined);
 }
 assert.equal(count,1);
});
test('only full paid non-prorated upgrade invoices grant a month',()=>{
 const line={price:{id:'price_creator'},quantity:1,period:{start:1700000000,end:1702592000},amount:2900,type:'subscription',proration:false};
 const invoice={id:'inv',subscription:'sub',customer:'cus',amount_paid:2900,amount_remaining:0,status:'paid',currency:'usd',billing_reason:'subscription_update',lines:{data:[line]}};
 assert.equal(paymentGrant('invoice.paid',invoice)?.sku.credits,3000);
 for(const patch of [{amount:100},{proration:true},{period:{start:1,end:2}}])assert.equal(paymentGrant('invoice.paid',{...invoice,lines:{data:[{...line,...patch}]}}),undefined);
});
test('only wallet shortfalls prompt for a purchase',async()=>{
 const events:string[]=[];
 (globalThis as any).window={dispatchEvent:(e:Event)=>events.push(e.type)};
 try{
 for(const error of ['Insufficient Wavespeed credits','Insufficient credits.'])await checkCreditShortage(Response.json({error},{status:402}));
 assert.deepEqual(events,['studio:balance','studio:balance','studio:shortage']);
 }finally{delete (globalThis as any).window}
});
