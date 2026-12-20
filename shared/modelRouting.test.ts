import {test} from 'node:test';
import assert from 'node:assert/strict';
import {uniqueModels, equivalentRoutes, generationRoutes} from './modelRouting';
const model=(id:string,name:string,price:number,type='text-to-image')=>({id,name,price,type,provider:id.split(':')[0],hasReferenceImage:true});
test('a pinned provider stays selected even when an equivalent reseller is cheaper',()=>{
 const direct=model('openai:gpt-image-2.5-sunburst','GPT Image 2.5 Sunburst',.05);
 const reseller=model('runware:sunburst','GPT Image 2.5 Sunburst',.02);
 assert.deepEqual(generationRoutes(direct,[reseller,direct],true).map(x=>x.id),[direct.id]);
 assert.equal(generationRoutes(direct,[reseller,direct],false)[0].id,reseller.id);
});
test('duplicates use lowest known cost while versions stay separate',()=>{
 const list=[model('a:1','ByteDance Seedream 5.0 Pro',.04),model('b:1','Seedream 5 Pro (Provider)',.03),model('b:2','Seedream 5 Lite',.02)];
 assert.equal(uniqueModels(list).length,2);
 assert.equal(equivalentRoutes(list[0],list)[0].id,'b:1');
});
test('unknown zero prices are not free and different capabilities stay separate',()=>{
 const list=[model('a:1','GPT Image 2',0),model('b:1','GPT Image 2',.04),model('b:2','GPT Image 2',.02,'image-to-image')];
 assert.equal(uniqueModels(list).length,2);
 assert.equal(equivalentRoutes(list[0],list)[0].id,'b:1');
});
test('fast, pro, resolution and model versions are never merged',()=>{
 const list=['Wan 3','Wan 3 Prime','Wan 3 Fast','Wan 3 720p','Wan 3 1080p','GPT Image 2.5 Flare','GPT Image 2.5 Sunburst'].map((n,i)=>model('a:'+i,n,.1));
 assert.equal(uniqueModels(list).length,list.length);
});
import {menuModels} from './modelRouting';
test('one clean choice, cheaper actual USD wins over estimates, unknowns rank last',()=>{
 const direct=model('google:nano-banana-3','Nano Banana 3',.0336);
 const list=[model('atlascloud:a','Nano Banana 3 · Atlas Cloud',.003),model('wavespeed:a','Google Nano-Banana-3 (WaveSpeed)',.036),direct];
 assert.deepEqual(menuModels(list).map(m=>m.name),['Nano Banana 3']);
 assert.deepEqual(generationRoutes(list[0],list).map(m=>m.id),[direct.id,'wavespeed:a','atlascloud:a']);
});
test('GPT exact version and variant, tie prefers direct, flat cheaper price wins',()=>{
 const direct=model('openai:gpt-image-2.6-flare','GPT Image 2.6 Flare',.04);
 const other=model('wavespeed:a','OpenAI GPT-Image-2.6-Flare',.04);
 const list=[other,direct,model('wiro:b','GPT Image 2.6 Sunburst',.01),model('fal:a','GPT Image 2.5 Flare',.01)];
 assert.equal(menuModels(list).length,3);
 assert.equal(generationRoutes(other,list)[0],direct);
 other.price=.03;
 assert.equal(generationRoutes(direct,list)[0],other);
});
test('WaveSpeed replaces fal only for equivalent compatible routes',()=>{
 for(const [prefix,type] of [['','text-to-image'],['-edit','image-to-image'],['-video','image-to-video']]){
  const fal={...model('fal'+prefix+':a','Example Pro',.01,type),routingPrice:.01};
  const wave=model('wavespeed'+prefix+':a','Example Pro',.04,type);
  const direct=model('google:a','Example Pro',.03,type);
  assert.deepEqual(generationRoutes(fal,[fal,wave,direct]),[direct,wave]);
  assert.deepEqual(menuModels([fal,wave]).map(m=>m.id),[wave.id]);
  assert.deepEqual(generationRoutes(fal,[fal]),[fal]);
  assert.deepEqual(generationRoutes(fal,[fal,wave],true),[fal]);
  assert.deepEqual(generationRoutes(fal,[fal,{...wave,name:'Example Lite'}]),[fal]);
 }
});
