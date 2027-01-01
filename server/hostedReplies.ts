import { ElevenLabsClient, type ElevenLabs } from '@elevenlabs/elevenlabs-js';

export const defaultReply = 'gemini-3.8-flash';
type Entry = {llm:string; availableReasoningEfforts?: readonly string[]; isCheckpoint?:boolean; deprecationInfo?:{isDeprecated?:boolean}|null; isApprovedForWorkspace?:boolean};
export function availableReplies(entries: Entry[]) {
  return entries.filter(item => item.llm && item.llm !== 'custom-llm' && !item.deprecationInfo?.isDeprecated &&
    item.isApprovedForWorkspace !== false && Reflect.get(item,'is_approved_for_workspace') !== false)
    .map(item => ({id:item.llm,
      ...(item.availableReasoningEfforts?.includes('none') ? { supportsNoReasoning: true } : {}), group:item.isCheckpoint ? 'Versioned models' :
      ({gpt:'OpenAI',gemini:'Google',claude:'Anthropic',deepseek:'DeepSeek',glm:'GLM',nemotron:'NVIDIA'} as Record<string,string>)[item.llm.split('-')[0]] ||
      (item.llm.startsWith('qwen') ? 'Qwen' : 'Other')}));
}

// Custom destinations and workspace secret references are server configuration only.
// ELEVENLABS_CUSTOM_REPLIES is a JSON array of {modelId,url,secretId}.
function customReplies() {
  try {
    const items = JSON.parse(process.env.ELEVENLABS_CUSTOM_REPLIES || '[]');
    if (!Array.isArray(items)) return [];
    return items.flatMap(({modelId,url,secretId}) =>
      typeof modelId==='string' && modelId && typeof url==='string' && url.startsWith('https://') && typeof secretId==='string' && secretId
        ? [{id:'custom:'+modelId, group:'Custom', customLlm:{modelId,url,apiKey:{secretId}}}] : []);
  } catch { return []; }
}
let cached: {expires:number; models:ReturnType<typeof availableReplies>} | undefined;
export async function hostedReplies() {
  if (!cached || cached.expires <= Date.now()) {
    const apiKey=process.env.ELEVENLABS_API_KEY;
    if (!apiKey) throw new Error('Missing ElevenLabs configuration');
    const {llms}=await new ElevenLabsClient({apiKey}).conversationalAi.llm.list({timeoutInSeconds:8,maxRetries:0});
    const models=availableReplies(llms);
    if (!models.length) throw new Error('Empty ElevenLabs catalog');
    cached={models,expires:Date.now()+300000};
  }
  return [...cached.models,...customReplies().map(({id,group})=>({id,group}))];
}
export function promptModel(id:string) {
  const custom=customReplies().find(item=>item.id===id);
  if (custom) return {llm:'custom-llm' as const,customLlm:custom.customLlm};
  // The runtime catalog can be newer than the SDK's generated union.
  return {llm:id as ElevenLabs.Llm};
}
