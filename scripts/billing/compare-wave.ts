// Read-only, aggregated model checks. Do not print customer, order or prediction IDs.
import {pilotCosts} from '../../server/launchPricing';
const key=process.env.WAVESPEED_API_KEY;
if(!key)throw Error('WAVESPEED_API_KEY required');
const predictions=new Map<string,{model:string,price:number}>();
const refunds=new Set<string>();
const end_time=new Date().toISOString();
for(let page=1;page<=100;page++){
  const response=await fetch('https://api.wavespeed.ai/api/v3/billings/search',{
    method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({page,page_size:100,end_time}),signal:AbortSignal.timeout(20000)
  });
  if(!response.ok)throw Error('Billing search failed '+response.status);
  const {data}=await response.json();
  if(!Array.isArray(data?.items))throw Error('Missing billing items');
  for(const item of data.items){
    const p=item.prediction;
    if(!p?.uuid||!p.model_uuid)continue;
    if(item.billing_type==='refund'){refunds.add(p.uuid);continue;}
    if(item.billing_type!=='deduct'||p.status!=='completed')continue;
    const price=Number(item.price);
    if(!Number.isFinite(price)||price<0||item.price==null)throw Error('Invalid price');
    if(predictions.has(p.uuid))throw Error('Repeated prediction requires manual review');
    predictions.set(p.uuid,{model:p.model_uuid,price});
  }
  if(!data.has_more)break;
  if(page===100)throw Error('Incomplete history');
}
for(const id of refunds)predictions.delete(id);
const groups=new Map<string,number[]>();
for(const {model,price} of predictions.values()){
  const charges=groups.get(model)??[];
  charges.push(price);
  groups.set(model,charges);
}
console.log('Completed predictions',predictions.size,'models',groups.size);
const estimates:Record<string,string>={
  'wavespeed-ai/prompt-optimizer':'enhance-prompt',
  'bytedance/seedream-v5.0-pro/edit':'multi-persona-photoshoot',
  'wavespeed-ai/image-background-remover':'remove-background',
  'bytedance/seedance-2.0-mini/image-to-video':'generate-talking-head',
  'wavespeed-ai/ai-clothes-changer':'virtual-tryon',
};
for(const model of new Set([...Object.keys(estimates),...groups.keys()])){
  const prices=groups.get(model)??[];
  const estimate=pilotCosts[estimates[model]];
  console.log(model,prices.length,prices.length?[Math.min(...prices),Math.max(...prices)]:null,
    estimate?{estimate,above:prices.filter(p=>p>estimate).length}:'');
}
