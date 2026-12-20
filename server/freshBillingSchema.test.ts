import {walletReady} from './walletSchema';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

test('fresh Studio database supports billing and preserves existing users on bootstrap replay',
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
      assert.equal(await walletReady(client),true);
      await db.exec("alter table generation_costs drop constraint generation_costs_kind_check, add constraint generation_costs_kind_check check(kind in ('image','video'))");
      assert.equal(await walletReady(client),false);
      await assert.rejects(db.exec(wallet),/Apply 20261219000000/);
      await db.exec('rollback');
      await apply('20261219000000_generation_analysis_kind.sql');
      assert.equal(await walletReady(client),true);
      await db.exec(wallet);
      const insertCost=(kind:string)=>db.query(
        `insert into generation_costs
           (id,user_id,kind,provider,quote_source,estimated_provider_cost_microusd,reserved_credits)
         values ($1,'qa',$1,'test','fixture',0,0)`,[kind]);
      for(const kind of ['image','video','speech','avatar','analysis']) await insertCost(kind);
      await assert.rejects(insertCost('unknown'),/generation_costs_kind_check/);
      const row=async()=> (await db.query(`select credits,
        has_table_privilege('anon','public.users','select') as readable,
        has_table_privilege('authenticated','public.users','update') as writable,
        has_schema_privilege('authenticated','studio_billing','usage') as wallet
        from users where id='qa'`)).rows[0];
      assert.deepEqual(await row(),{credits:100,readable:false,writable:false,wallet:false});
      await db.exec("select studio_billing.spend('qa','job',20,1)");
      assert.equal((await row()).credits,80);
      await assert.rejects(db.exec("select studio_billing.spend('qa','other',81,1)"),/Insufficient credits/);
      await db.exec("select studio_billing.restore('qa','job',20)");
      assert.equal((await row()).credits,100);
      // The pre-existing 100 credits must survive a disputed purchase.
      await db.exec(`insert into studio_billing.receipts(receipt,owner_id,sku,amount_cents,granted,remaining)
        values('paid','qa','fixture',500,500,500);
        update users set credits=credits+500 where id='qa';
        select studio_billing.spend('qa','queued',80,1);
        select studio_billing.adjust('paid',500,'opened','charge');
        select studio_billing.adjust('paid',500,'opened','charge')`);
      assert.equal((await row()).credits,100);
      await assert.rejects(db.exec("select studio_billing.spend('qa','blocked',1,1)"),/requires review/);
      await db.exec("select studio_billing.restore('qa','queued',80)");
      assert.equal((await row()).credits,100);
      await db.exec("select studio_billing.spend('qa','allowed',1,1)");
      await db.exec("select studio_billing.adjust('paid',0,'won','charge')");
      await db.exec("select studio_billing.adjust('paid',500,'opened','charge')");
      assert.equal((await row()).credits,599);
      await db.exec(`select studio_billing.adjust('paid',300,'partial','charge');
        update studio_billing.receipts set expires=now()-interval '1 day' where receipt='paid';
        select studio_billing.adjust('paid',0,'after-expiry','charge')`);
      assert.equal((await row()).credits,99);
    } finally { await db.close(); }
  });
