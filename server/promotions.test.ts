import {claimPromo,normalizeCode,offerCheckout} from './promotions';
import {postGrant} from './postGrant';
import {paymentGrant} from './studioBilling';
import {walletReady} from './walletSchema';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

test('promotion claims and discounted checkout in an isolated wallet',
  {skip: !process.env.PGLITE_MODULE}, async () => {
    const {PGlite}=await import(process.env.PGLITE_MODULE!);
    const db=new PGlite();
    try {
      await db.exec(`create role anon; create role authenticated; create schema auth;
        create function auth.uid() returns uuid language sql as $$ select null::uuid $$;`);
      const dir=new URL('../supabase/migrations/',import.meta.url);
      const files=readdirSync(dir).filter(name=>name.endsWith('.sql')).sort();
      const apply=(name:string)=>db.exec(readFileSync(new URL(name,dir),'utf8'));
      for(const file of files) await apply(file);
      await db.exec("insert into users(id,email,credits) values ('qa','qa@example.invalid',25)");
      await apply('20260821000000_studio_bootstrap.sql');
      const wallet=readFileSync(new URL('../scripts/billing/activate-wallet.sql',import.meta.url),'utf8');
      const {drizzle}=await import('drizzle-orm/pglite');
      const client=drizzle(db);
      assert.equal(await walletReady(client),false);
      await db.exec(wallet);
      const migration=readFileSync(new URL('../scripts/billing/promotions.sql',import.meta.url),'utf8');
      await db.exec(migration);
      await db.exec(migration);
      await db.exec(`insert into users(id,email,credits,stripe_customer_id) values ('other','second@example.invalid',10,'cus_test');
        insert into studio_billing.promotions values
          ('FREE',40,0,now()+interval '1 day',1,true),
          ('DEAL',1000,800,now()+interval '1 day',2,true),
          ('OLD',10,0,now()-interval '1 day',1,true),
          ('OFF',10,0,now()+interval '1 day',1,false)`);
      const a={id:'qa',email_confirmed_at:'verified'},b={...a,id:'other'};
      assert.equal(await claimPromo(client,{id:'qa'},'FREE'),undefined);
      for(const code of ['OFF','OLD','NOPE'])assert.equal(await claimPromo(client,a,code),undefined);
      assert.equal((await claimPromo(client,a,' free ')).credits,40);
      assert.equal((await claimPromo(client,a,'free')).repeat,true);
      assert.equal(await claimPromo(client,b,'FREE'),undefined);
      assert.equal(await claimPromo(client,a,'DEAL'),undefined);
      const balance=async(id:string)=>(await db.query('select credits from users where id=$1',[id])).rows[0].credits;
      assert.equal(await balance('qa'),140);
      assert.equal((await claimPromo(client,b,'DEAL')).cents,800);
      assert.equal(await balance('other'),10);
      let count=0;
      const session={id:'cs_test',customer:'cus_test',status:'open',url:'https://checkout.example.invalid'};
      const stripe:any={checkout:{sessions:{create:async(data:any)=>{
        count++;
        assert.equal(data.line_items[0].price_data.unit_amount,800);
        assert.equal(data.metadata.promo,'DEAL');
        return session;
      },retrieve:async()=>session}}};
      const checkout=()=>offerCheckout(client,stripe,'other','cus_test','https://example.invalid');
      assert.equal(await checkout(),session.url);
      assert.equal(await checkout(),session.url);
      assert.equal(count,1);
      const grant=paymentGrant('checkout.session.completed',{...session,status:'complete',currency:'usd',mode:'payment',
        payment_status:'paid',amount_total:800,amount_subtotal:800,metadata:{type:'credits',priceId:'custom',amountCents:'800',userId:'other'}})!;
      for(const bad of [{...grant,receipt:'different'},{...grant,sku:{...grant.sku,credits:799}}])
        await assert.rejects(postGrant(client,bad,null,'other','DEAL'));
      await assert.rejects(postGrant(client,grant,null,'qa','DEAL'));
      await postGrant(client,grant,null,'other','DEAL');
      await postGrant(client,grant,null,'other','DEAL');
      assert.equal(await balance('other'),1010);
      assert.equal(await checkout(),undefined);
      assert.deepEqual((await db.query('select amount_cents,granted from studio_billing.receipts')).rows,[{amount_cents:800,granted:1000}]);
      await db.exec("delete from users where id='qa'; insert into users(id,email,credits) values ('late','late@example.invalid',0)");
      assert.equal(await claimPromo(client,{...a,id:'late'},'FREE'),undefined);
      await db.exec('set role authenticated');
      await assert.rejects(db.query('select * from studio_billing.promotions'));
      await assert.rejects(db.query('select * from studio_billing.promo_claims'));
    }finally{await db.close()}
});
test('campaign codes reject malformed and non-string input',()=>{
  for(const s of ['hi',null,{},'A B','A'.repeat(65)])assert.equal(normalizeCode(s),undefined);
  assert.equal(normalizeCode(' test-01 '),'TEST-01');
});
