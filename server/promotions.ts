import {sql} from 'drizzle-orm';
import type Stripe from 'stripe';

export function normalizeCode(value:unknown){
  if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{3,64}$/.test(value.trim()))return;
  return value.trim().toUpperCase();
}

export async function claimPromo(db:any,user:{id:string;email_confirmed_at?:string},raw:unknown){
  const code=normalizeCode(raw);
  if(!code||!user.email_confirmed_at)return;
  return db.transaction(async(tx:any)=>{
    const uid=user.id;
    const owner=await tx.execute(sql`select id from users where id=${uid} for update`);
    if(!owner.rows.length)throw Error('Wallet not ready');
    const existing=(await tx.execute(sql`select code,credits,cents from studio_billing.promo_claims where owner_id=${uid}`)).rows[0];
    if(existing)return existing.code===code?{...existing,repeat:true}:undefined;
    // Serialize the final slot across different accounts. Count after acquiring the lock.
    const p=(await tx.execute(sql`select * from studio_billing.promotions where code=${code} and enabled for update`)).rows[0];
    if(!p)return;
    const claim=(await tx.execute(sql`insert into studio_billing.promo_claims(owner_id,code,credits,cents)
      select ${uid},code,credits,cents from studio_billing.promotions where code=${code} and expires>clock_timestamp()
      and claim_limit>(select count(*) from studio_billing.promo_claims where code=${code})
      returning code,credits,cents`)).rows[0];
    if(!claim)return;
    if(!claim.cents)await tx.execute(sql`update users set credits=credits+${claim.credits} where id=${uid}`);
    return claim;
  });
}

export async function offerCheckout(db:any,stripe:Stripe,uid:string,customer:string,origin:string){
  return db.transaction(async(tx:any)=>{
    const offer=(await tx.execute(sql`select c.* from studio_billing.promo_claims c join studio_billing.promotions p using(code)
      where c.owner_id=${uid} and c.cents>0 and c.paid_at is null and p.enabled and p.expires>now() for update of c`)).rows[0];
    if(!offer)return;
    if(offer.session_id){
      const previous=await stripe.checkout.sessions.retrieve(offer.session_id);
      if(previous.customer!==customer)throw Error('Customer mismatch');
      if(previous.status==='open')return previous.url;
      if(previous.status!=='expired')return;
    }
    const session=await stripe.checkout.sessions.create({
      customer,mode:'payment',payment_method_types:['card'],
      line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:offer.cents,
        product_data:{name:'AI Influencer Studio · '+offer.credits+' credits · '+offer.code}}}],
      metadata:{userId:uid,type:'credits',priceId:'custom',amountCents:String(offer.cents),promo:offer.code},
      success_url:origin+'/?stripe_checkout=success&session_id={CHECKOUT_SESSION_ID}',cancel_url:origin+'/?stripe_checkout=cancel'
    },{idempotencyKey:['studio-offer',uid,offer.code,offer.session_id||'first'].join('-')});
    if(!session.url)throw Error('Missing checkout URL');
    await tx.execute(sql`update studio_billing.promo_claims set session_id=${session.id} where owner_id=${uid}`);
    return session.url;
  });
}

// Called only after signature, payment amount, line item and wallet ownership checks.
export async function settleOffer(tx:any,uid:string,receipt:string,code:string,cents:number){
  const row=(await tx.execute(sql`update studio_billing.promo_claims set paid_at=now()
    where owner_id=${uid} and code=${code} and session_id=${receipt} and cents=${cents} and cents>0 and paid_at is null
    returning credits`)).rows[0];
  if(!row)throw Error('Invalid promotional checkout');
  return row.credits as number;
}
