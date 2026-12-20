import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reversedCredits} from './paymentAdjustments';

test('refunds and disputes use a cumulative, bounded target',()=>{
  const target=(status:string)=>reversedCredits(500,500,100,[{status,amount:450}]);
  assert.equal(target('won'),100);
  assert.equal(target('lost'),500);
  assert.equal(target('needs_response'),500);
  assert.equal(target('warning_under_review'),100);
  assert.equal(reversedCredits(1500,1500,500,[]),500);
  assert.equal(reversedCredits(3000,2900,1,[]),2);
  assert.throws(()=>reversedCredits(500,0,0,[]));
});

test('reversals are isolated, idempotent, and settle after failures or expiry',{skip:!process.env.PGLITE_MODULE},async()=>{
 const {PGlite}=await import(process.env.PGLITE_MODULE!);
 const pg=new PGlite();
 try{
 await pg.exec(`create role anon;create role authenticated;
 create table users(id text primary key,credits int,updated_at timestamp);
 insert into users values('u',0,now()),('v',10,now());
 create table generation_costs(user_id text,status text,reserved_credits int,kind text check(kind in ('analysis','image')));
 create table personas(user_id text,client_id text);`);
 await pg.exec(readFileSync(new URL('../scripts/billing/activate-wallet.sql',import.meta.url),'utf8'));
 await pg.exec(`insert into studio_billing.receipts(receipt,owner_id,sku,amount_cents,granted,remaining)
 values('a','u','pack500',500,500,500);update users set credits=550 where id='u'`);
 const value=async()=> (await pg.query("select studio_billing.refresh('u') as n")).rows[0].n;
 const adjust=(target:number,event:string)=>pg.query("select studio_billing.adjust('a',$1,$2,'ch1')",[target,event]);
 await adjust(100,'refund');await adjust(100,'refund');assert.equal(await value(),450);
 await adjust(500,'disputed');assert.equal(await value(),50);
 await adjust(100,'won');assert.equal(await value(),450);
 await adjust(500,'disputed');assert.equal(await value(),450);
 await pg.exec("select studio_billing.spend('u','job',80,1)");
 await adjust(500,'full');assert.equal(await value(),50);
 await assert.rejects(pg.exec("select studio_billing.spend('u','next',1,1)"),/review/);
 await pg.exec("select studio_billing.restore('u','job',80)");
 assert.equal(await value(),50);
 await pg.exec("select studio_billing.spend('u','next',1,1)");
 assert.equal(await value(),49);
 await pg.exec("update studio_billing.receipts set expires=now()-interval '1 day'");
 await adjust(0,'expired');assert.equal(await value(),49);
 assert.equal((await pg.query("select credits from users where id='v'")).rows[0].credits,40);
 }finally{await pg.close()}
});
