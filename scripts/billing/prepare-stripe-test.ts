// Run with tsx in a sandbox. Never creates live products or prints the key.
import Stripe from 'stripe';
import {products} from '../../shared/studioPlans';
const key=process.env.STRIPE_SECRET_KEY;
if(!key?.startsWith('sk_test_'))throw new Error('A Stripe test key is required.');
const stripe=new Stripe(key);
for(const sku of products){
  const lookup_key='studio_v2_'+sku.id;
  const recurring='parallel' in sku;
  const {data}=await stripe.prices.list({lookup_keys:[lookup_key],active:true});
  const price=data[0]??await stripe.prices.create({
    lookup_key,currency:'usd',unit_amount:sku.dollars*100,product_data:{name:'Studio '+sku.name},
    ...(recurring?{recurring:{interval:'month' as const}}:{}),
  },{idempotencyKey:lookup_key});
  if(price.livemode || price.currency!=='usd' || price.unit_amount!==sku.dollars*100 ||
    (recurring?price.recurring?.interval!=='month':!!price.recurring))throw new Error('Review '+lookup_key);
  console.log('STRIPE_PRICE_'+sku.id.toUpperCase()+'='+price.id);
}
