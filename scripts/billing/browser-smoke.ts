import {readFileSync,readdirSync} from 'node:fs';
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
const print=console.log;
const browserModule=process.env.PLAYWRIGHT_MODULE||'playwright-core';
const pgModule=process.env.PGLITE_MODULE||'@electric-sql/pglite';
const key='dummy';
for(const k of Object.keys(process.env))if(!['NODE_OPTIONS','PATH','HOME','TMPDIR'].includes(k)) delete process.env[k];
Object.assign(process.env,{XAI_API_KEY:'synthetic',GEMINI_API_KEY:'synthetic',VERCEL:'1',STUDIO_PRICE_PROFILE:'pilot-v1',STUDIO_CREDITS_V2:'true',SUPABASE_URL:'https://auth.invalid',SUPABASE_ANON_KEY:'dummy',WAVESPEED_API_KEY:key});
process.env.DOTENV_CONFIG_PATH='/dev/null';


const network=globalThis.fetch;

globalThis.fetch=async(input:any,options:any)=>{
 const target=typeof input==='string'?input:input.url||String(input);
 if(target.startsWith('https://auth.invalid/auth/v1/user'))return Response.json({id:'pilot',email:'pilot@example.invalid',email_confirmed_at:'2025-01-01T00:00:00Z',user_metadata:{},app_metadata:{}});
 if(target==='https://api.x.ai/v1/chat/completions'){
  print('mock xai');
  const chunk=JSON.stringify({choices:[{delta:{content:'A blue cup looks lovely on a sunny windowsill. I would put it next to the books.'}}]});
  return new Response('data: '+chunk+'\n\ndata: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});
 }
 throw Error('Outside pilot scope');
};
const {PGlite}=await import(pgModule);
const {drizzle}=await import('drizzle-orm/pglite');
const pg=new PGlite();
await pg.exec('create role anon; create role authenticated;create schema auth;create function auth.uid() returns uuid language sql as $$ select null::uuid $$;');
for(const f of readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).sort())await pg.exec(readFileSync('supabase/migrations/'+f,'utf8'));
await pg.exec(readFileSync('scripts/billing/activate-wallet.sql','utf8'));
(globalThis as any).testDb=drizzle(pg);
registerHooks({load(u,c,n){if(u.endsWith('/server/db.ts'))return {shortCircuit:true,format:'module',source:'export const db=globalThis.testDb;export const isolatedBillingPreview=false;'};return n(u,c);}});
const Stripe=(await import('stripe')).default;
let session:any;
const price={id:'price_test',type:'one_time',unit_amount:500,active:true,currency:'usd'};
const mock={prices:{retrieve:async()=>price},customers:{create:async()=>({id:'cus_fake'})},checkout:{sessions:{create:async(data:any)=>{
session={...data,id:'cs_test_demo',currency:'usd',amount_total:500,payment_status:'paid'};
return {url:'https://example.invalid/test'}},listLineItems:async()=>({data:[{price,quantity:1}]})}},webhooks:new Stripe('sk_test_local').webhooks};
(globalThis as any).mockStripe=mock;
registerHooks({resolve(s,c,n){if(s==='stripe')return {shortCircuit:true,url:'data:text/javascript,export default class Stripe{constructor(){return globalThis.mockStripe}}'};return n(s,c)}});
Object.assign(process.env,{STRIPE_SECRET_KEY:'sk_test_local',STRIPE_WEBHOOK_SECRET:'whsec_fake',STRIPE_PRICE_PACK500:'price_test',STUDIO_BILLING_ORIGIN:'https://example.invalid'});
const {app}=await import('../../server/index.ts');
delete process.env.VERCEL;

const server=app.listen(0,'127.0.0.1');
await new Promise(r=>server.once("listening",r));
const {chromium}=(await import(browserModule)).default;
const bundle=(await import('esbuild')).buildSync({stdin:{contents:`
import React from 'react';import {createRoot} from 'react-dom/client';
import {StudioBilling} from './src/components/StudioBilling';
import {useWalletBalance} from './src/useWalletBalance';
const load=async()=> (await fetch('/api/billing')).json();
const refresh=()=>window.dispatchEvent(new Event('studio:balance'));
function App(){const [account,set]=React.useState(null);
useWalletBalance('pilot',load,set);
return <StudioBilling account={account} busy={null} checkout={priceId=>fetch('/api/stripe/create-checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({priceId})})} refresh={refresh}/>}
createRoot(document.getElementById('root')).render(<App/>);`,loader:'tsx',resolveDir:process.cwd()},jsx:'automatic',bundle:true,write:false}).outputFiles[0].text;
const base='http://127.0.0.1:'+server.address().port;
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await b.newPage({extraHTTPHeaders:{Authorization:'Bearer pilot'}});
 await page.route(base+'/',r=>r.fulfill({contentType:'text/html',body:'<div id="root"></div>'}));
 page.setDefaultTimeout(6000);
 page.on('pageerror',e=>print(e.message.slice(0,90)));
 await page.goto(base+'/');await page.addScriptTag({content:bundle});
 async function check(n:number){await page.getByText(n+' credits',{exact:true}).first().waitFor();print('balance',n)}
 await check(50);
 await pg.exec("update users set credits=2 where id='pilot'");
 await page.getByText('Refresh',{exact:true}).click();await check(2);
 const turn=()=>page.evaluate(async()=>{const r=await fetch('/api/agent/voice-chat-stream',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({voiceLlmModel:'grok',messages:[{role:'user',content:'Where should I put my mug?'}]})});return [r.status,(await r.text()).includes('blue cup')]});
 assert.deepEqual(await turn(),[200,true]);
 await page.context().setOffline(true);
 await page.waitForFunction(()=>!navigator.onLine);
 await page.context().setOffline(false);
 await check(0);
 assert.deepEqual(await turn(),[402,false]);
 const checkout=page.waitForResponse(r=>r.url().endsWith('/create-checkout'));
 await page.getByRole('button',{name:'500 credits · $5'}).click();
 assert.equal((await checkout).status(),200);
 assert.equal(session.line_items[0].price,price.id);
 const payload=JSON.stringify({id:'evt_demo',type:'checkout.session.completed',livemode:false,data:{object:session}});
 const sig=mock.webhooks.generateTestHeaderString({payload,secret:'whsec_fake'});
 async function deliver(signature:string){return (await network(base+'/api/stripe/webhook',{method:'POST',body:payload,headers:{'content-type':'application/json','stripe-signature':signature}})).status}
 assert.equal(await deliver('bad'),400);
 assert.equal(await deliver(sig),200);assert.equal(await deliver(sig),200);
 await page.getByText('Refresh',{exact:true}).click();await check(500);
 assert.deepEqual(await turn(),[200,true]);
 await page.getByText('Refresh',{exact:true}).click();await check(498);
 print('PASS');
}finally{await b.close();server.close();await pg.close()}
process.exit(0);
