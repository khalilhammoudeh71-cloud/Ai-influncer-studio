import assert from 'node:assert/strict';
import test from 'node:test';
import {veniceSelection} from '../shared/veniceSpeech';
import {speechAudio,speechCatalog,speechPair,veniceSpeech} from './veniceSpeech';

test('Venice offers online TTS voices only and validates the exact pair',()=>{
  const model={type:'tts',id:'tts-a',model_spec:{name:'A',voices:['Amy: UK','Lee']}};
  const list=speechCatalog([model,{...model,type:'image'},{...model,model_spec:{...model.model_spec,offline:true}},
    {...model,id:'tts-b',model_spec:{voices:['Other']}}]);
  assert.equal(list.length,2);
  assert.deepEqual(speechPair(veniceSelection('tts-a','Amy: UK'),list),{model:'tts-a',voice:'Amy: UK'});
  for(const key of ['venice:','venice:tts-a:Other','venice:tts-a:%','venice:unknown:Lee'])assert.throws(()=>speechPair(key,list));
});

test('Venice forwards only text and the selected pair and handles mislabeled WAV audio',async()=>{
  const original=globalThis.fetch;
  const key=process.env.Veniceai_api_key;
  process.env.Veniceai_api_key='fixture';
  try {
    globalThis.fetch=async(url,init)=>{
      assert.equal(url,'https://api.venice.ai/api/v1/audio/speech');
      assert.deepEqual(JSON.parse(String(init?.body)),{model:'tts-a',voice:'Lee',input:'Hello'});
      return new Response('RIFF1234WAVE'+'x'.repeat(100),{headers:{'Content-Type':'audio/mpeg'}});
    };
    const url=await veniceSpeech({model:'tts-a',voice:'Lee'},'Hello',new AbortController().signal);
    assert.match(url,/^data:audio\/wav;base64,/);
    assert.match(speechAudio(Buffer.from('ID3'+'x'.repeat(80))),/^data:audio\/mpeg/);
    assert.throws(()=>speechAudio(Buffer.from('error'.repeat(30))));
    globalThis.fetch=async()=>new Response('confidential provider message',{status:402});
    await assert.rejects(veniceSpeech({model:'tts-a',voice:'Lee'},'Hello',new AbortController().signal),/credits are exhausted/);
  }finally{
    globalThis.fetch=original;
    if(key===undefined) delete process.env.Veniceai_api_key;
    else process.env.Veniceai_api_key=key;
  }
});
