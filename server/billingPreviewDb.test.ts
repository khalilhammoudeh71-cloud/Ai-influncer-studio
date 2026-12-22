import test from 'node:test';
import assert from 'node:assert/strict';
import {billingPreviewDb} from './billingPreviewDb';
const ref='abcdefghijklmnopqrst';
const base={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'codex/billing-sandbox',STUDIO_TEST_PROJECT_REF:ref,
 VITE_SUPABASE_URL:'https://'+ref+'.supabase.co',STUDIO_TEST_DATABASE_URL:'postgres://postgres.'+ref+':example@aws-0-us-east-2.pooler.supabase.com:6543/postgres'};
test('only isolated test pool with matching auth is accepted',()=>{
 assert.equal(billingPreviewDb(base)?.ssl.rejectUnauthorized,true);
 for(const override of [{STUDIO_TEST_DATABASE_URL:''},{DATABASE_URL:base.STUDIO_TEST_DATABASE_URL},
 {STUDIO_TEST_DATABASE_URL:base.STUDIO_TEST_DATABASE_URL.replace('6543','5432')+'?sslmode=disable'},{SUPABASE_URL:'https://other.supabase.co'},
 {VERCEL_ENV:'production'},{STRIPE_SECRET_KEY:'sk_live_example'},{STUDIO_TEST_PROJECT_REF:'rccpmlxvhklmcdktwsbs'}])
   assert.throws(()=>billingPreviewDb({...base,...override}));
});
test('other previews cannot enable wallet against shared database',()=>{
 assert.throws(()=>billingPreviewDb({VERCEL_ENV:'preview',STUDIO_CREDITS_V2:'true'}));
 assert.equal(billingPreviewDb({VERCEL_ENV:'preview'}),null);
 assert.equal(billingPreviewDb({VERCEL_ENV:'production'}),null);
});
test('sandbox pool accepts an escaped PEM while keeping certificate verification on',()=>{
 const ssl=billingPreviewDb({...base,STUDIO_TEST_DATABASE_CA:'first\\nsecond'})?.ssl;
 assert.deepEqual(ssl,{rejectUnauthorized:true,ca:'first\nsecond'});
});

import {productionWalletDb} from './billingPreviewDb';
test('production pool verifies TLS and binds to the auth project',()=>{
 const env={VERCEL_ENV:'production',VITE_SUPABASE_URL:base.VITE_SUPABASE_URL,
   DATABASE_URL:base.STUDIO_TEST_DATABASE_URL.replace('6543','5432')+'?sslmode=disable',STUDIO_DATABASE_CA:'cert'};
 const options=productionWalletDb(env);
 assert.equal(options?.connectionString,base.STUDIO_TEST_DATABASE_URL);
 assert.equal(options?.ssl.rejectUnauthorized,true);
 assert.throws(()=>productionWalletDb({...env,VITE_SUPABASE_URL:'https://wrong.supabase.co'}));
 assert.equal(productionWalletDb({...env,VERCEL_ENV:'preview'}),null);
});
