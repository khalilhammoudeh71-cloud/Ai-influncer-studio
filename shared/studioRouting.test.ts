import test from 'node:test';
import assert from 'node:assert/strict';
import {shelves} from '../src/components/toolCatalog';
import {defaults,automatic,groupPhotoModel,profiles,profile,banana,seed,seedEdit,videoEditor} from './studioRouting';
const adult={...defaults,adult:true};
test('one audited workflow for every directory card',()=>{
 const ids=shelves.flatMap(s=>s.cards.map(c=>c[0]));
 assert.deepEqual(Object.values(profiles).flatMap(ids=>ids.split(' ')).sort(),ids.sort());
 for(const id of ids){
   const image=['general','precision','reference'].includes(profile(id)!);
   assert.equal(automatic(id,adult),image?seedEdit:'',id);
   if(image)assert.match(automatic(id,defaults),/^(google:nano-banana-3|openai:gpt-image-2\.[56]-)/);
 }
});
test('select by task, quality and catalog without crossing modes',()=>{
 assert.equal(automatic('pose',defaults),banana);
 assert.equal(automatic('repair',defaults),'openai:gpt-image-2.6-sunburst');
 assert.equal(automatic('image',adult,false),seed);
 assert.equal(automatic('pose',adult,true,[{id:banana}]),'');
 assert.equal(automatic('image',defaults,false,[{id:seed}]),'');
 assert.equal(automatic('repair',{...defaults,quality:'economy'}),banana);
 assert.equal(automatic('pose',{...defaults,quality:'premium'}),'openai:gpt-image-2.6-sunburst');
 assert.equal(automatic('pose',defaults,true,[{id:'openai:gpt-image-2.5-sunburst'}]),'openai:gpt-image-2.5-sunburst');
 assert.match(automatic('ink',defaults,true,undefined,true),/^openai:/);
});
test('rank general video editors ahead of incompatible effects',()=>{
 const models=[{id:'wavespeed-v2v:wan-3.0/lip-sync',price:1},{id:'wavespeed-v2v:alibaba/wan-3.0-v2v-1080p/edit',price:2},{id:'wavespeed-v2v:bytedance/seedance-2.5/edit',price:4}];
 assert.equal(videoEditor(models,defaults),models[2]);
 assert.equal(videoEditor(models,adult),models[1]);
 assert.equal(videoEditor(models,{...defaults,quality:'economy'}),models[1]);
});
test('garment editing favors Flare in Balanced and respects other modes',()=>{
 assert.equal(automatic('worn-garment',defaults),'openai:gpt-image-2.6-flare');
 assert.equal(automatic('worn-garment',{...defaults,quality:'economy'}),banana);
 assert.equal(automatic('time',defaults),'openai:gpt-image-2.6-flare');
 assert.equal(automatic('worn-garment',defaults,true,[{id:banana}]),banana);
 assert.equal(automatic('worn-garment',adult),seedEdit);
 assert.equal(automatic('virtual-tryon',defaults),'');
});
test('square Balanced group portraits use Flare without changing other modes',()=>{
  assert.equal(groupPhotoModel(defaults,'1:1'),'openai:gpt-image-2.6-flare');
  for(const ratio of ['4:5','16:9','9:16'])assert.equal(groupPhotoModel(defaults,ratio),banana);
  assert.equal(groupPhotoModel(adult,'1:1'),seedEdit);
  assert.equal(groupPhotoModel({...defaults,quality:'economy'},'1:1'),banana);
  assert.equal(groupPhotoModel({...defaults,quality:'premium'},'1:1'),'openai:gpt-image-2.6-sunburst');
});
