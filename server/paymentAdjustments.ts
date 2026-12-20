import {sql} from 'drizzle-orm';
import type Stripe from 'stripe';

const id=(v:any):string|undefined=>typeof v==='string'?v:v?.id;
export function reversedCredits(grant:number,paid:number,refunded:number,disputes:{status:string;amount:number}[]){
  if(![grant,paid,refunded,...disputes.map(d=>d.amount)].every(n=>Number.isSafeInteger(n)&&n>=0)||!paid)
    throw Error('Invalid payment amounts');
  // Non-financial inquiries and won disputes do not withhold credits.
  const held=disputes.reduce((n,d)=>n+(['won','warning_closed','warning_under_review','warning_needs_response','prevented'].includes(d.status)?0:d.amount),0);
  return Math.ceil(grant*Math.min(paid,refunded+held)/paid);
}

export async function reconcileCharge(db:any,stripe:Stripe,chargeId:string,eventId:string) {
  const first=await stripe.charges.retrieve(chargeId);
  const customer=id(first.customer),intent=id(first.payment_intent);
  if(!customer||!intent)throw Error('Missing customer or payment');
  let receipt=id((first as any).invoice);
  if(!receipt){
    const sessions=await stripe.checkout.sessions.list({payment_intent:intent,limit:2});
    if(sessions.data.length===1&&sessions.data[0].mode==='payment')receipt=sessions.data[0].id;
    else {
      const payments=await stripe.invoicePayments.list({payment:{type:'payment_intent',payment_intent:intent},limit:2},
        {apiVersion:'2025-03-31.basil' as any});
      if(payments.data.length===1)receipt=id(payments.data[0].invoice);
    }
  }
  if(!receipt)throw Error('No unambiguous receipt');
  await db.transaction(async(tx:any)=>{
    const rows=(await tx.execute(sql`select r.owner_id,r.granted from studio_billing.receipts r
      join public.users u on u.id=r.owner_id where r.receipt=${receipt} and u.stripe_customer_id=${customer}
      for update of u`)).rows;
    if(rows.length!==1)throw Error('Receipt not posted yet');
    // Read authoritative cumulative amounts after locking to tolerate reordered events.
    const [charge,disputes]=await Promise.all([stripe.charges.retrieve(chargeId),stripe.disputes.list({charge:chargeId,limit:100})]);
    if(disputes.has_more||!charge.paid||id(charge.customer)!==customer||id(charge.payment_intent)!==intent||
      disputes.data.some(d=>d.currency!==charge.currency))throw Error('Payment requires review');
    const target=reversedCredits(rows[0].granted,charge.amount,charge.amount_refunded,disputes.data);
    await tx.execute(sql`select studio_billing.adjust(${receipt},${target}::int,${eventId},${chargeId})`);
  });
}
