import assert from 'node:assert/strict';
import test from 'node:test';
import {parsePlannerDraft} from './plannerDraft';
test('only complete structured plans can replace a saved week',()=>{
 const post={hook:'[packing]',type:'Reel',angle:'Travel',cta:'Save'};
 const week=Array(7).fill(post);
 const parsed=parsePlannerDraft(JSON.stringify(week),'week');assert.ok(Array.isArray(parsed));assert.equal(parsed[6].day,7);
 assert.throws(()=>parsePlannerDraft(JSON.stringify(week.slice(1)),'week'));
 assert.throws(()=>parsePlannerDraft(JSON.stringify([...week.slice(1),{}]),'week'));
});
test('caption drafts require both creative assets and a caption',()=>{
 const post={caption:'Test #rail',imagePrompt:'Photo',videoScript:'[SCENE] Hello'};
 assert.deepEqual(parsePlannerDraft(JSON.stringify(post),'post'),post);
 assert.throws(()=>parsePlannerDraft('{"caption":"partial"}','post'));
});
