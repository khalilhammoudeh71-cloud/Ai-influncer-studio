import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {products,retailCredits} from '../shared/studioPlans';
import {quoteCredits,paymentGrant,skuForPrice} from './studioBilling';
import {createGenerationQuote} from './creditPricing';

test('plan amounts and rounded unit credits match the retail menu',()=>{
 assert.deepEqual(products.map(p=>p.credits),[1500,3000,6500,11500,500,1900]);
 assert.deepEqual([.0336,.0504,.113,.3402].map(cost=>quoteCredits('image',cost)),[6,9,20,58]);
 assert.equal(quoteCredits('video',.5),75);
 assert.equal(quoteCredits('speech',.1),20);
 assert.equal(quoteCredits('image',.1,1,'openai:gpt-image-2.6-sunburst'),16);
 assert.equal(quoteCredits('edit',.1),18);
 assert.equal(quoteCredits('call',.05),10);
 assert.equal(quoteCredits('chat',.04),10);
 assert.throws(()=>retailCredits(NaN,70));
 process.env.STUDIO_CREDITS_V2='true';
 try{
   assert.equal(createGenerationQuote({kind:'image',provider:'Google',providerCostUsd:.0336,count:4,quoteSource:'test'}).credits,24);
 }finally{delete process.env.STUDIO_CREDITS_V2;}
});
test('paid renewals and top-ups are bound to a known price and exact amount',()=>{
 process.env.STRIPE_PRICE_CREATOR='price_testA';
 process.env.STRIPE_PRICE_PACK500='price_testB';
 const invoice={id:'in_1',customer:'cus_1',subscription:'sub_1',status:'paid',billing_reason:'subscription_cycle',amount_remaining:0,amount_paid:2900,currency:'usd',lines:{data:[{price:{id:'price_testA'},quantity:1,period:{end:1800000000}}]}};
 const checkout={id:'cs_1',customer:'cus_1',mode:'payment',currency:'usd',amount_total:500,payment_status:'paid',metadata:{priceId:'price_testB',userId:'abc',type:'credits'}};
 assert.equal(paymentGrant('invoice.paid',invoice)?.sku.credits,3000);
 assert.equal(paymentGrant('invoice.paid',{...invoice,billing_reason:'subscription_create'})?.sku.credits,3000);
 assert.equal(paymentGrant('checkout.session.completed',checkout)?.sku.credits,500);
 for(const patch of [{mode:'subscription'},{amount_total:2},{payment_status:'unpaid'},{currency:'eur'},{metadata:{}}])
  assert.equal(paymentGrant('checkout.session.completed',{...checkout,...patch}),undefined);
 for(const patch of [{amount_paid:20},{billing_reason:'subscription_update'},{status:'open'},{subscription:null}])
  assert.equal(paymentGrant('invoice.paid',{...invoice,...patch}),undefined);
 assert.equal(skuForPrice('price_unknown'),undefined);
 process.env.STRIPE_PRICE_STARTER='price_testA';
 assert.equal(skuForPrice('price_testA'),undefined);
});
test('wallet migration, spend, expiry, refund, replay, limits and isolation',{skip:!process.env.PGLITE_MODULE},async()=>{
 const {PGlite}=await import(process.env.PGLITE_MODULE!);
 const pg=new PGlite();
 const query=async(q:string)=>(await pg.query(q)).rows[0];
 const migration=readFileSync(new URL('../scripts/billing/activate-wallet.sql',import.meta.url),'utf8');
 try{
   await pg.exec(`create role anon;create role authenticated;
    create table users(id text primary key,credits int,updated_at timestamp);
    insert into users values('u',50,now()),('v',1,now());
    create table generation_costs(user_id text,status text,reserved_credits int,kind text check(kind in ('analysis','image')));
    create table personas(user_id text,client_id text);`);
   await pg.exec(migration);await pg.exec(migration);
   const balance=async()=> (await query("select studio_billing.refresh('u') as n")).n;
   assert.equal(await balance(),200);
   const post="insert into studio_billing.receipts values('r','u','starter',1500,1500,1500,now()+interval '2 months','s',date_trunc('day',now())+interval '1 month') on conflict do nothing returning receipt";
   assert.ok(await query(post));assert.equal(await query(post),undefined);
   assert.equal(await query(post.replace("'r'","'duplicate'")),undefined);
   await pg.exec("update users set credits=credits+1500 where id='u'");
   await pg.exec("select studio_billing.spend('u','a',120,1)");
   assert.equal(await balance(),1580);
   await pg.exec("select studio_billing.restore('u','a',120)");
   assert.equal(await balance(),1700);
   await assert.rejects(query("select studio_billing.spend('v','x',6,1)"),/Insufficient/);
   await pg.exec("insert into generation_costs values('u','reserved',10)");
   await assert.rejects(query("select studio_billing.spend('u','x',6,1)"),/limit reached/);
   await pg.exec("insert into personas values('u','a'),('u','b'),('u','c')");
   await assert.rejects(query("insert into personas values('u','d')"),/limit reached/);
   await pg.exec("update studio_billing.receipts set expires=now()-interval '1 day'");
   assert.equal(await balance(),200);assert.equal(await balance(),200);
   await pg.exec('set role authenticated');
   await assert.rejects(query('select * from studio_billing.receipts'),/permission denied/);
 }finally{await pg.close();}
});

test('Stripe grant transaction only posts once and rolls back wrong customer ownership',{skip:!process.env.PGLITE_MODULE},async()=>{
 const {PGlite}=await import(process.env.PGLITE_MODULE!);
 const {drizzle}=await import('drizzle-orm/pglite');
 const {postGrant}=await import('./postGrant');
 const pg=new PGlite();
 try{
   await pg.exec(`create role anon;create role authenticated;
   create table users(id text primary key,email text,credits int,updated_at timestamp,created_at timestamp,
     stripe_customer_id text, subscription_status text,subscription_price_id text);
   insert into users(id,credits,stripe_customer_id)values('u',0,'cus_test');
   create table generation_costs(user_id text,status text,reserved_credits int,kind text check(kind in ('analysis','image')));
   create table personas(user_id text,client_id text);`);
   await pg.exec(readFileSync(new URL('../scripts/billing/activate-wallet.sql',import.meta.url),'utf8'));
   const database=drizzle(pg);
   const grant={sku:products[4],receipt:'cs_test',customer:'cus_test',price:'price_testB',periodEnd:null,subscription:null};
   await assert.rejects(postGrant(database,grant,null,'wrong'),/Customer mismatch/);
   await postGrant(database,grant,null,'u');
   await postGrant(database,grant,null,'u');
   const recurring={...grant,sku:products[1],receipt:'in_test',subscription:'sub_test',periodEnd:Math.floor(Date.now()/1000)+3600,price:'price_testA'};
   const sub:any={status:'active',items:{data:[{price:{id:'price_testA'}}]}};
   await postGrant(database,recurring,sub);
   await postGrant(database,{...recurring,receipt:'in_repeat'},sub);
   assert.deepEqual((await pg.query('select credits,subscription_status from users')).rows,[{credits:3500,subscription_status:'active'}]);
 }finally{await pg.close();}
});
