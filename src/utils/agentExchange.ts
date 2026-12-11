type ExchangeMessage = {
 role: string;
 campaign?: unknown;
 planningFailed?: boolean;
 backgroundRunId?: string;
 backgroundStatus?: string;
};

export function visibleAgentExchange<T extends ExchangeMessage>(messages: T[]): T[] {
 const isRun = (m: T) => m.role === 'model' && Boolean(m.backgroundRunId);
 const needsAction = (m: T) => isRun(m) && ['running', 'paused', 'failed'].includes(m.backgroundStatus || '');
 const start = messages.map(m => m.role).lastIndexOf('user');
 if (start < 0) {
  const latest = [...messages].reverse().find(isRun);
  return messages.filter(m => m === latest || needsAction(m));
 }
 const earlier = messages.slice(0, start);
 const exchange = messages.slice(start);
 const previous = exchange.some(m => m.planningFailed) ? [...earlier].reverse().find(m => m.campaign) : undefined;
 return [...earlier.filter(m => m === previous || needsAction(m)), ...exchange];
}
export function reuseCampaignAssets<T extends {type:string;status?:string;resultUrl?:string;quality?:{status:string}}>(steps:{type:string}[],previous:T[]|undefined,request:string):T[]|undefined {
 if(!/\b(?:do not|don't|without)\s+(?:execute or )?(?:regenerate|generate|rerender)\s+(?:the )?images\b/i.test(request))return undefined;
 if(!previous?.length||steps.length!==previous.length||!steps.every((s,i)=>s.type===previous[i].type))return undefined;
 if(!previous.every(s=>s.status==='success'&&s.resultUrl&&(!s.quality||['passed','accepted'].includes(s.quality.status))))return undefined;
 return previous;
}
