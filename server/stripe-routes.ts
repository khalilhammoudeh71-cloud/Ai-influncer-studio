import {claimPromo,normalizeCode,offerCheckout} from './promotions';
import {validTopUp} from '../shared/customCredits';
import {upgradePlan} from './upgradePlan';
import {walletReady} from './walletSchema';
import {unitQuote} from './toolPricing';
import {reconcileCharge} from './paymentAdjustments';
import {postGrant} from './postGrant';
import {Router, type Response} from 'express';
import Stripe from 'stripe';
import {eq,sql} from 'drizzle-orm';
import {db,isolatedBillingPreview} from './db';
import {users} from '../shared/schema';
import {requireAuth,isCreatorUser,type AuthenticatedRequest} from './auth';
import {creditsEnabled,priceId,planFor,paymentGrant,skuForPrice} from './studioBilling';
import {products} from '../shared/studioPlans';

const router=Router();
const key=process.env.STRIPE_SECRET_KEY;
const stripe=key?new Stripe(key,{apiVersion:'2023-10-16' as any}):null;
const origin=isolatedBillingPreview && process.env.VERCEL_URL
  ? 'https://' + process.env.VERCEL_URL
  : process.env.STUDIO_BILLING_ORIGIN;
const webhook=process.env.STRIPE_WEBHOOK_SECRET;
const configured=!!(stripe && webhook && db && creditsEnabled() && origin && /^https:\/\/[a-z0-9.-]+$/i.test(origin)
  && (key?.startsWith('sk_test_') || (process.env.VERCEL_ENV==='production' && process.env.STUDIO_LIVE_CHECKOUT==='true' && /^[sr]k_live_/.test(key ?? ''))));

async function paymentReview(uid:string){
  if(!creditsEnabled())return false;
  const result=await db.execute(sql`select 1 from studio_billing.adjustments a
    join studio_billing.receipts r using(receipt)
    where r.owner_id=${uid} and a.reversed>a.withheld
    and (r.expires is null or r.expires>now()) limit 1`);
  return result.rows.length>0;
}

router.post('/billing/promotions',requireAuth,async(req:AuthenticatedRequest,res:Response)=>{
  if(!req.user.email_confirmed_at||!isCreatorUser(req.user.email))return res.sendStatus(403);
  const {code:raw,credits,cents,limit,expires,action}=req.body||{};
  const code=normalizeCode(raw);
  try{
    if(action==='create'){
      if(!code||!Number.isInteger(credits)||credits<1||credits>1000000||
        !Number.isInteger(cents)||(cents!==0&&(cents<50||cents>=credits))||
        !Number.isInteger(limit)||limit<1||limit>1000000||
        typeof expires!=='string'||!(Date.parse(expires)>Date.now()))
        return res.status(400).json({error:'Check the code, credits, price, limit and expiration.'});
      const created=await db.execute(sql`insert into studio_billing.promotions(code,credits,cents,claim_limit,expires)
        values(${code},${credits},${cents},${limit},${new Date(expires).toISOString()}) on conflict do nothing returning code`);
      if(!created.rows.length)return res.status(409).json({error:'That code already exists.'});
    }else if(action==='disable'&&code){
      await db.execute(sql`update studio_billing.promotions set enabled=false where code=${code}`);
    }else if(action!=='list')return res.sendStatus(400);
    const result=await db.execute(sql`select p.*,count(c.id)::int as used from studio_billing.promotions p
      left join studio_billing.promo_claims c using(code) group by p.code order by p.enabled desc,p.expires desc`);
    return res.json(result.rows);
  }catch{return res.status(503).json({error:'Promotions temporarily unavailable.'});}
});

router.post('/billing/redeem',requireAuth,async(req:AuthenticatedRequest,res:Response)=>{
  try{
    if(!creditsEnabled()||!await walletReady(db)||await paymentReview(req.user.id))return res.sendStatus(503);
    const result=await claimPromo(db,req.user,req.body?.code);
    if(!result)return res.status(400).json({error:'Code unavailable. Check the code, expiration or account limit.'});
    return res.json(result);
  }catch{return res.status(503).json({error:'Try again in Plans & credits.'});}
});

router.get('/billing',requireAuth,async(req:AuthenticatedRequest,res:Response)=>{
  try{
    const uid=req.user.id;
    const creator=isCreatorUser(req.user.email);
    if(creditsEnabled())await db.execute(sql`select studio_billing.refresh(${uid})`);
    const [user]=await db.select().from(users).where(eq(users.id,uid));
    if(!user) return res.status(404).json({error:'Billing account is not ready.'});
    const plan=planFor(user.subscriptionPriceId);
    const usage=creator ? (await db.execute(sql`
      select count(*)::int as jobs,
        coalesce(sum(coalesce(actual_provider_cost_microusd,estimated_provider_cost_microusd)),0)/1000000.0 as cost,
        coalesce(sum(charged_credits),0) as charged
      from generation_costs where status='succeeded' and created_at>=now()-interval '30 days'`)).rows[0]:undefined;
    const dailyLimit=Number(process.env.STUDIO_DAILY_ALERT_USD);
    const health=creator ? (await db.execute(sql`
      select count(*) filter(where status='failed')::int as "failures24h",
        coalesce(sum(coalesce(actual_provider_cost_microusd,
          case when status='succeeded' then estimated_provider_cost_microusd else 0 end)),0)/1000000.0 as "spend24h",
        ${Number.isFinite(dailyLimit)&&dailyLimit>0?dailyLimit:10}::numeric as "alertUsd"
      from generation_costs where created_at>=now()-interval '24 hours'`)).rows[0]:undefined;
    const expiry=creditsEnabled()?(await db.execute(sql`
      select remaining,expires from studio_billing.receipts where owner_id=${uid} and remaining>0
      and expires is not null order by expires limit 1`)).rows[0]:undefined;
    const sales=creator&&creditsEnabled()?(await db.execute(sql`
      select coalesce(sum(amount_cents),0) as cents from studio_billing.receipts where created>=now()-interval '30 days'`)).rows[0]:undefined;
    const spendingPaused=await paymentReview(uid);
    let promotion;
    if(creditsEnabled()){
      try{
        promotion=(await db.execute(sql`select c.code,c.credits,c.cents,c.paid_at,p.expires,p.enabled and p.expires>now() as active
          from studio_billing.promo_claims c join studio_billing.promotions p using(code) where owner_id=${uid}`)).rows[0];
      }catch{ /* Existing balances stay available before the optional migration. */ }
    }
    res.set('Cache-Control','no-store').json({health,promotion,spendingPaused,studioReplyCredits:creditsEnabled()&&!creator?unitQuote('studio-reply','call')?.credits??null:null,email:user.email,credits:user.credits,subscriptionStatus:user.subscriptionStatus,subscriptionPriceId:user.subscriptionPriceId,
      stripeCustomerId:user.stripeCustomerId,salesCents:sales?.cents,planName:plan?.name,usage,expiry,enabled:creditsEnabled(),isCreator:creator,
      portal:!!(configured && user.stripeCustomerId),testMode:key?.startsWith('sk_test_')??false,
      available:configured&&!spendingPaused&&await walletReady(db)?['custom',...products.filter(p=>'parallel' in p&&skuForPrice(priceId(p))===p).map(p=>p.id)]:[]});
  }catch{res.status(503).json({error:'Billing temporarily unavailable.'});}
});

router.get('/stripe/checkout-status',requireAuth,async(req:AuthenticatedRequest,res:Response)=>{
  if(!configured||!stripe)return res.sendStatus(503);
  const sessionId=req.query.session;
  if(typeof sessionId!=='string'||!/^cs_(test|live)_[a-zA-Z0-9]{10,180}$/.test(sessionId))return res.sendStatus(400);
  res.set('Cache-Control','no-store');
  try{
    const session=await stripe.checkout.sessions.retrieve(sessionId);
    if(session.metadata?.userId!==req.user.id||typeof session.customer!=='string')return res.sendStatus(404);
    const receipt=session.mode==='subscription'?session.invoice:session.id;
    if(session.payment_status!=='paid'||typeof receipt!=='string')return res.json({posted:false});
    const rows=(await db.execute(sql`select r.granted,coalesce(a.reversed,0) as reversed
      from studio_billing.receipts r join users u on u.id=r.owner_id
      left join studio_billing.adjustments a using(receipt)
      where r.receipt=${receipt} and u.id=${req.user.id} and u.stripe_customer_id=${session.customer}`)).rows;
    res.json(rows.length===1?{posted:true,...rows[0]}:{posted:false});
  }catch{return res.sendStatus(503);}
});

router.post('/stripe/create-checkout',requireAuth,async(req:AuthenticatedRequest,res:Response)=>{
  if(!configured||!stripe||!await walletReady(db))return res.status(503).json({error:'Checkout is not enabled.'});
  const offer=req.body?.priceId==='offer'&&req.body.type==='credits'&&req.body.amountCents===undefined;
  const custom=req.body?.priceId==='custom';
  const cents:unknown=req.body?.amountCents;
  if(custom && (req.body.type!=='credits'||!validTopUp(cents)))return res.status(400).json({error:'Invalid top-up amount.'});
  const sku=products.find(p=>p.id===req.body?.priceId);
  if(!offer && !custom && (!sku || skuForPrice(priceId(sku))!==sku || cents!==undefined))return res.status(400).json({error:'Unknown plan or credit pack.'});
  const uid=req.user.id;
  try{
    await db.execute(sql`select studio_billing.refresh(${uid})`);
    if(await paymentReview(uid))return res.status(409).json({error:'Purchases are paused during payment review.'});
    const [owner]=await db.select().from(users).where(eq(users.id,uid));
    if(!owner)return res.status(404).json({error:'Billing account unavailable.'});
    let customer=owner.stripeCustomerId;
    if(!customer){
      customer=(await stripe.customers.create({email:req.user.email,metadata:{userId:uid}},{idempotencyKey:'studio-customer-'+uid})).id;
      await db.update(users).set({stripeCustomerId:customer}).where(eq(users.id,uid));
    }
    if(offer){
      const url=await offerCheckout(db,stripe,uid,customer,origin!);
      return url?res.json({url}):res.status(409).json({error:'This offer is no longer available.'});
    }
    if(custom && validTopUp(cents)){
      const session=await stripe.checkout.sessions.create({
        customer,mode:'payment',payment_method_types:['card'],
        line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:cents,
          product_data:{name:'AI Influencer Studio · '+cents.toLocaleString('en-US')+' credits'}}}],
        metadata:{userId:uid,type:'credits',priceId:'custom',amountCents:String(cents)},
        success_url:origin+'/?stripe_checkout=success&session_id={CHECKOUT_SESSION_ID}',cancel_url:origin+'/?stripe_checkout=cancel'
      },{idempotencyKey:['studio',uid,'custom',cents,Math.floor(Date.now()/60_000)].join('-')});
      return res.json({url:session.url});
    }
    if(!sku)return res.sendStatus(400);
    const subscription='parallel' in sku;
    const id=priceId(sku)!;
    const price=await stripe.prices.retrieve(id);
    if(!price.active || price.currency!=='usd' || price.unit_amount!==sku.dollars*100 ||
      (subscription ? price.recurring?.interval!=='month'||price.recurring.interval_count!==1||price.recurring.usage_type!=='licensed':price.type!=='one_time'))
      return res.status(409).json({error:'Price configuration needs review.'});
    if(subscription && !['none','canceled'].includes(owner.subscriptionStatus)){
      const session=customer && owner.subscriptionStatus==='active' && owner.subscriptionPriceId
        ? await upgradePlan(stripe,customer,owner.subscriptionPriceId,price,origin!) : null;
      if(!session)return res.status(409).json({error:'Unable to upgrade this plan. Check Manage billing or refresh your balance.'});
      return res.json({url:session.url});
    }
    if(subscription){
      const existing=await stripe.subscriptions.list({customer,status:'all',limit:100});
      if(existing.data.some(s=>!['canceled','incomplete_expired'].includes(s.status)))
        return res.status(409).json({error:'An existing subscription needs attention.'});
      const pending=await stripe.checkout.sessions.list({customer,status:'open',limit:100});
      if(pending.data.some(s=>s.mode==='subscription'))return res.status(409).json({error:'An open subscription checkout already exists. Finish or cancel it first.'});
    }
    const session=await stripe.checkout.sessions.create({
      customer,mode:subscription?'subscription':'payment',payment_method_types:['card'],
      line_items:[{price:id,quantity:1}],metadata:{userId:uid,priceId:id,type:subscription?'subscription':'credits'},
      success_url:origin+'/?stripe_checkout=success&session_id={CHECKOUT_SESSION_ID}',cancel_url:origin+'/?stripe_checkout=cancel'
    },{idempotencyKey:['studio',uid,subscription?'plan':sku.id,Math.floor(Date.now()/60_000)].join('-')});
    res.json({url:session.url});
  }catch{res.status(503).json({error:'Checkout unavailable. Please try again later.'});}
});

router.post('/stripe/portal',requireAuth,async(req:AuthenticatedRequest,res:Response)=>{
  if(!configured||!stripe)return res.status(503).json({error:'Billing portal unavailable.'});
  try{
    const [user]=await db.select().from(users).where(eq(users.id,req.user.id));
    if(!user?.stripeCustomerId)return res.status(400).json({error:'No billing profile found.'});
    const session=await stripe.billingPortal.sessions.create({customer:user.stripeCustomerId,return_url:origin+'/'});
    res.json({url:session.url});
  }catch{res.status(503).json({error:'Unable to open Stripe.'});}
});

export async function handleStripeWebhook(req:any,res:Response){
  if(!configured||!stripe||!webhook)return res.sendStatus(503);
  let event:Stripe.Event;
  try{event=stripe.webhooks.constructEvent(req.body,req.headers['stripe-signature'],webhook);}
  catch{return res.sendStatus(400);}
  if(event.livemode!==/^[sr]k_live_/.test(key ?? ''))return res.sendStatus(400);
  try{
    const o:any=event.data.object;
    if(['charge.refunded','charge.refund.updated','refund.updated','refund.failed','charge.dispute.created',
      'charge.dispute.updated','charge.dispute.closed','charge.dispute.funds_withdrawn','charge.dispute.funds_reinstated'].includes(event.type)){
      const chargeId=event.type==='charge.refunded'?o.id:o.charge;
      if(typeof chargeId!=='string')return res.sendStatus(409);
      await reconcileCharge(db,stripe,chargeId,event.id);
      return res.json({received:true});
    }
    const grant=paymentGrant(event.type,o);
    if(grant){
      const {customer,subscription,price,receipt}=grant;
      if(!subscription){
        const items=await stripe.checkout.sessions.listLineItems(receipt,{limit:2});
        const item=items.data[0];
        if(items.has_more||items.data.length!==1||item.quantity!==1)return res.sendStatus(400);
        if(price==='custom'){
          if(item.price?.type!=='one_time'||item.price.currency!=='usd'||item.price.unit_amount!==grant.sku.credits||
             item.amount_total!==grant.sku.credits)return res.sendStatus(400);
        }else if(item.price?.id!==price)return res.sendStatus(400);
      }
      const sub=subscription?await stripe.subscriptions.retrieve(subscription):null;
      if(sub && sub.customer!==customer)return res.sendStatus(400);
      await postGrant(db,grant,sub,o.metadata?.userId,price==='custom'?o.metadata?.promo:undefined);
    }else if(['customer.subscription.updated','customer.subscription.deleted'].includes(event.type)){
      const sub=await stripe.subscriptions.retrieve(o.id);
      await db.execute(sql`update users set subscription_status=${sub.status},updated_at=now()
        where stripe_customer_id=${String(sub.customer)} and ${sub.id}=(select subscription from studio_billing.receipts
        where owner_id=users.id and subscription is not null order by period_end desc,created desc limit 1)`);
    }else if((event.type==='invoice.paid' && o.amount_paid>0) ||
      (event.type==='checkout.session.completed' && o.mode==='payment' && o.payment_status==='paid')){
      return res.status(409).json({error:'Unrecognized payment. Reconcile before granting credits.'});
    }
    res.json({received:true});
  }catch{return res.sendStatus(500);}
}
export default router;
