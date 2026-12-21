import {settleOffer} from './promotions';
import {eq,sql} from 'drizzle-orm';
import {users} from '../shared/schema';
import type Stripe from 'stripe';
import type {paymentGrant} from './studioBilling';

export async function postGrant(database:any,grant:NonNullable<ReturnType<typeof paymentGrant>>,sub:Stripe.Subscription|null,userId?:string,promo?:string){
  const {sku,customer,subscription,price,receipt,periodEnd}=grant;
  await database.transaction(async(tx:any)=>{
    const rows=await tx.select().from(users).where(eq(users.stripeCustomerId,customer)).for('update');
    if(rows.length!==1||(!subscription && rows[0].id!==userId))throw new Error('Customer mismatch');
    const uid=rows[0].id;
    let credits=sku.credits;
    if(promo){
      if(subscription||price!=='custom')throw Error('Invalid offer type');
      if((await tx.execute(sql`select 1 from studio_billing.receipts where receipt=${receipt}`)).rows.length)return;
      credits=await settleOffer(tx,uid,receipt,promo,sku.credits);
    }
    const months='rollover' in sku?sku.rollover:0;
    const posted=await tx.execute(sql`insert into studio_billing.receipts
      (receipt,owner_id,sku,amount_cents,granted,remaining,subscription,period_end,expires)
      values(${receipt},${uid},${sku.id},${sku.id==='custom'?sku.credits:sku.dollars*100},${credits},${credits},${subscription},
      to_timestamp(${periodEnd}::double precision),to_timestamp(${periodEnd}::double precision)+make_interval(months=>${months}))
      on conflict do nothing returning receipt`);
    if(!posted.rows.length){
      if(promo)throw Error('Receipt conflict');
      return;
    }
    await tx.update(users).set({credits:sql`${users.credits}+${credits}`,updatedAt:new Date(),
      ...(sub?.status==='active' && sub.items.data[0]?.price.id===price ? {subscriptionStatus:'active',subscriptionPriceId:price}:{}),
    }).where(eq(users.id,uid));
    await tx.execute(sql`select studio_billing.refresh(${uid})`);
  });
}
