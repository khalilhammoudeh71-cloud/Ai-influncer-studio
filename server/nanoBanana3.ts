import {checkSubmission} from './providerFailover';
// Standard output USD. Text, thinking and reference inputs are billed separately.
const prices:Record<string,number>={'1K':0.0336,'2K':0.0504,'4K':0.113,'8K':0.3402};
export function bananaPrice(size='1K'){
  const price=prices[size.toUpperCase()];
  if(!price) throw new Error('Unsupported Nano Banana 3 resolution');
  return price;
}
type Part={text:string}|{inlineData:{mimeType:string;data:string}};
export async function bananaImage(key:string,parts:Part[],ratio:string,size='1K',send=fetch){
  bananaPrice(size);
  const response=await send('https://generativelanguage.googleapis.com/v1beta/interactions',{
    method:'POST',headers:{'Api-Revision':'2026-05-20','x-goog-api-key':key,'Content-Type':'application/json'},
    body:JSON.stringify({model:'gemini-nano-banana-3',store:false,
      input:parts.map(p=>'text' in p?{type:'text',text:p.text}:{type:'image',mime_type:p.inlineData.mimeType,data:p.inlineData.data}),
      response_format:{type:'image',aspect_ratio:ratio,image_size:size.toUpperCase()}})
  });
  if(!response.ok)checkSubmission(response.status,await response.json().catch(()=>null));
  if(!response.ok)throw new Error('Nano Banana 3 request failed ('+response.status+')');
  const result=await response.json();
  const output=result.steps?.filter((s:any)=>s.type==='model_output')
    .flatMap((s:any)=>s.content).find((p:any)=>p?.type==='image' && p.data);
  if(!output)throw new Error('Nano Banana 3 returned no image');
  return 'data:'+(output.mime_type||'image/png')+';base64,'+output.data;
}
