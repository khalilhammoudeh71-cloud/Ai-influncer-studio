import test from 'node:test';import assert from 'node:assert/strict';import { visibleAgentExchange } from './agentExchange';
test('a failed revision keeps the prior actionable draft visible without exposing older conversations',()=>{
 const messages=[{id:'old',role:'model',content:'old conversation'},{id:'brief',role:'user'},{id:'draft',role:'model',campaign:{title:'Coffee'}},{id:'revision',role:'user'},{id:'failed',role:'model',planningFailed:true}];
 assert.deepEqual(visibleAgentExchange(messages).map(m=>m.id),['draft','revision','failed']);
 assert.deepEqual(visibleAgentExchange([...messages,{id:'retry',role:'user'}]).map(m=>m.id),['retry']);
});
import { reuseCampaignAssets } from './agentExchange';
test('copy-only campaign revision reuses completed approved media without paying again',()=>{
 const previous:any=[{type:'generate_image',status:'success',resultUrl:'https://example.com/cup.png',params:{prompt:'Original cup'},quality:{status:'passed'}}];
 const revised:any=[{type:'generate_image',params:{prompt:'Reworded cup'}}];
 assert.deepEqual(reuseCampaignAssets(revised,previous,'Revise captions. Do not regenerate images.'),previous);
 assert.equal(reuseCampaignAssets(revised,previous,'Generate a new cup image'),undefined);
 assert.equal(reuseCampaignAssets([...revised,...revised],previous,'Do not regenerate images'),undefined);
});

test('saved background runs can be inspected when there is no local chat', () => {
 const running = {id:'running',role:'model',backgroundRunId:'running',backgroundStatus:'running'};
 const failed = {id:'failed',role:'model',backgroundRunId:'failed',backgroundStatus:'failed'};
 const completed = {id:'completed',role:'model',backgroundRunId:'completed',backgroundStatus:'succeeded'};
 const latest = {...completed,id:'latest',backgroundRunId:'latest'};
 assert.deepEqual(visibleAgentExchange([running,failed,completed,latest]).map(m=>m.id),['running','failed','latest']);
});

test('a newer request leaves older actionable runs visible without duplicating the previous draft', () => {
 const paused = {id:'pause',role:'model',campaign:{title:'Cup'},backgroundRunId:'pause',backgroundStatus:'paused'};
 const all = [{id:'brief',role:'user'},paused,{id:'other-request',role:'user'},{id:'failure',role:'model',planningFailed:true}];
 assert.deepEqual(visibleAgentExchange(all).map(m=>m.id),['pause','other-request','failure']);
});
