import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import Stripe from 'stripe';
import {randomUUID} from 'node:crypto';
import {claimPromo,offerCheckout} from './promotions';

test('signed Stripe events settle once in an isolated Studio wallet',{skip:!process.env.PGLITE_MODULE},async()=>{
  const {PGlite}=await import(process.env.PGLITE_MODULE!);
  const pg=new PGlite();
  const {drizzle}=await import('drizzle-orm/pglite');
  const db=drizzle(pg);
  try{
    await pg.exec('create role anon; create role authenticated; create schema auth; create function auth.uid() returns uuid language sql as $$ select null::uuid $$;');
    const dir=new URL('../supabase/migrations/',import.meta.url);
    for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())await pg.exec(readFileSync(new URL(f,dir),'utf8'));
    for(const f of ['activate-wallet','promotions'])await pg.exec(readFileSync(new URL('../scripts/billing/'+f+'.sql',import.meta.url),'utf8'));
    await pg.exec("insert into users(id,email,credits,stripe_customer_id) values('fixture','test@example.invalid',0,'cus_fixture')");
    const secret=randomUUID();
    const sdk=new Stripe('sk_test_fixture');
    const customer='cus_fixture';
    let plan='price_starter', amount=1234, refunded=0;
    let currentSession='cs_custom';
    const mock={
      webhooks:sdk.webhooks,
      subscriptions:{retrieve:async()=>({customer,status:'active',items:{data:[{price:{id:plan}}]}})},
      checkout:{sessions:{
        listLineItems:async()=>({data:[{quantity:1,amount_total:amount,price:{type:'one_time',currency:'usd',unit_amount:amount}}]}),
        list:async()=>({data:[{id:currentSession,mode:'payment'}]}),
        create:async()=>({id:currentSession,url:'https://example.invalid'})
      }},
      charges:{retrieve:async()=>({customer,paid:true,amount,amount_refunded:refunded,currency:'usd',payment_intent:'pi_fixture'})},
      disputes:{list:async()=>({data:[],has_more:false})}
    };
    // Bundle the actual router with local boundaries. No server credentials or network calls.
    const env={STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:secret,STUDIO_CREDITS_V2:'true',
      STUDIO_BILLING_ORIGIN:'https://example.invalid',STRIPE_PRICE_STARTER:'price_starter',STRIPE_PRICE_CREATOR:'price_creator'};
    const result=await build({entryPoints:['server/stripe-routes.ts'],platform:'node',packages:'external',
      format:'cjs',bundle:true,write:false,define:{'process.env':JSON.stringify(env)},plugins:[{
        name:'isolated-wallet',setup(b){
          b.onResolve({filter:/^(\.\/db|\.\/auth|stripe)$/},a=>({path:a.path,namespace:'fixture'}));
          b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:a.path==='stripe'?'export default class {constructor(){return fakeStripe}}':
            a.path==='./db'?'export const db=wallet, isolatedBillingPreview=false':
            'export const requireAuth=()=>{throw Error("unexpected route")},isCreatorUser=()=>false'}));
        }
      }]});
    const mod={exports:{} as any};
    new Function('require','module','exports','fakeStripe','wallet',result.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports,mock,db);
    async function deliver(type:string,object:any,id:string,expected=200,live=false,good=true){
      const payload=JSON.stringify({id,type,livemode:live,data:{object}});
      const sig=sdk.webhooks.generateTestHeaderString({payload,secret:good?secret:'wrong'});
      let status=200;
      const res={sendStatus(n:number){status=n},status(n:number){status=n;return this},json(){}};
      await mod.exports.handleStripeWebhook({body:Buffer.from(payload),headers:{'stripe-signature':sig}},res);
      assert.equal(status,expected,id);
    }
    const balance=async(n:number)=>assert.equal((await pg.query("select credits from users where id='fixture'")).rows[0].credits,n);
    const start=Math.floor(Date.now()/1000),month=30*86400;
    function invoice(id:string,billing_reason:string,period:number,cents:number){
      return {id,customer,currency:'usd',subscription:'sub_fixture',amount_paid:cents,status:'paid',amount_remaining:0,billing_reason,
        lines:{data:[{type:'subscription',proration:false,quantity:1,amount:cents,price:{id:plan},period:{start:period,end:period+month}}]}};
    }
    const first=invoice('in_first','subscription_create',start,1500);
    await deliver('invoice.paid',first,'badSignature',400,false,false);
    await deliver('invoice.paid',first,'liveInTest',400,true);
    await deliver('invoice.payment_failed',{...first,status:'open',amount_paid:0},'declined');
    await balance(0);
    await deliver('invoice.paid',first,'first');
    await deliver('invoice.paid',first,'first');
    await balance(1500);
    await deliver('invoice.paid',invoice('in_cycle','subscription_cycle',start+month,1500),'renew');
    await balance(3000);
    plan='price_creator';
    const upgrade=invoice('in_up','subscription_update',start+month+600,2900);
    await deliver('invoice.paid',upgrade,'upgrade');
    await deliver('invoice.paid',upgrade,'upgradeRetry');
    await balance(6000);
    const order=()=>({id:currentSession,customer,status:'complete',mode:'payment',currency:'usd',payment_status:'paid',
      amount_total:amount,amount_subtotal:amount,metadata:{userId:'fixture',type:'credits',amountCents:String(amount),priceId:'custom'}});
    const completed='checkout.session.completed';
    await deliver(completed,{...order(),payment_status:'unpaid'},'unpaid');
    await deliver(completed,{...order(),amount_total:399},'mismatch',409);
    await balance(6000);
    await deliver(completed,order(),'custom');
    await deliver(completed,order(),'customRetry');
    await balance(7234);
    refunded=234;
    await deliver('charge.refunded',{id:'ch_custom'},'partial');
    await deliver('charge.refunded',{id:'ch_custom'},'partial');
    await balance(7000);
    refunded=amount;
    await deliver('charge.refunded',{id:'ch_custom'},'full');
    await balance(6000);
    await pg.exec("insert into studio_billing.promotions values('DEAL',1000,800,now()+interval '1 day',1,true)");
    await claimPromo(db,{id:'fixture',email_confirmed_at:'verified'},'DEAL');
    currentSession='cs_offer';amount=800;refunded=0;
    await offerCheckout(db,mock as any,'fixture',customer,'https://example.invalid');
    const promo={...order(),metadata:{...order().metadata,promo:'DEAL'}};
    await deliver(completed,promo,'promo');
    await deliver(completed,promo,'promoRetry');
    await balance(7000);
    refunded=400;
    await deliver('charge.refunded',{id:'ch_offer'},'halfOffer');
    await balance(6500);
    refunded=800;
    await deliver('charge.refunded',{id:'ch_offer'},'fullOffer');
    await balance(6000);
  }finally{await pg.close()}
});
