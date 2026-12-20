import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTopUp,validTopUp} from '../shared/customCredits';
import {paymentGrant} from './studioBilling';
test('USD input converts directly to integer credits',()=>{
  for(const [text,credits] of [['.50',50],['1.',100],['1.1',110],['12.34',1234],['22.99',2299],['999999.99',99999999]] as const)
    assert.equal(parseTopUp(text),credits);
  for(const text of ['','.','0','-1','1e2','1.003','0.49','1000000','NaN','12abc'])assert.equal(parseTopUp(text),undefined);
  for(const cents of [50.1,'100',NaN,Infinity,null,0,100000000])assert(!validTopUp(cents));
});
test('paid USD custom checkout is bound to the intended amount and owner',()=>{
  const session={id:'cs_test',customer:'cus',payment_status:'paid',status:'complete',mode:'payment',
    metadata:{userId:'u',priceId:'custom',type:'credits',amountCents:'2299'},amount_total:2299,amount_subtotal:2299,currency:'usd'};
  const grant=(patch={})=>paymentGrant('checkout.session.completed',{...session,...patch});
  assert.equal(grant()?.sku.credits,2299);
  for(const patch of [{status:'open'},{payment_status:'unpaid'},{amount_total:3000},{amount_subtotal:1},{currency:'eur'},
    {metadata:{...session.metadata,userId:''}},{metadata:{...session.metadata,amountCents:'9999'}}])assert.equal(grant(patch),undefined);
});
