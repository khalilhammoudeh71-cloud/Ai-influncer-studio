import assert from 'node:assert/strict';
import test from 'node:test';
import { VoiceDubbing } from './voiceDubbing';
import { dialectCount, dubModel, languageCount, languageName, languageOptions, matchesLanguage } from '../shared/dubbing';
import { requiresUsageTracking } from './toolPricing';

const request = {
  id:'a20edf01-c366-40dd-b090-e8482061af15', audio:'supabase-media://owner/audio/'+'a'.repeat(64)+'.mp3',
  source:'auto',target:'es-MX',preserve:true,authorized:true,
};

function setup(transport:typeof fetch) {
  const values = new Map<string,any>();
  return new VoiceDubbing({
    get:async(owner,key)=>values.get(owner+key),
    put:async(owner,key,data)=>{values.set(owner+key,data);},
    claim:async(owner,key,data)=>{
      if(values.has(owner+key)) return false;
      values.set(owner+key,data);return true;
    },
    signedAudio:async(path)=>{
      assert.equal('supabase-media://'+path,request.audio);
      return 'https://private.invalid/user.mp3';
    },
  },transport);
}

test('every documented language is searchable, with one entry per region and a fallback for older targets',()=>{
  assert.equal(languageCount,107);
  assert.equal(dialectCount,14);
  assert.equal(new Set(languageOptions.map(languageName)).size,121);
  assert.equal(dubModel('bn'),'dubbing_v1');
  assert.equal(dubModel('ar-EG'),'dubbing_v2.5');
  assert.ok(matchesLanguage('es-MX','Mexico'));
  assert.ok(matchesLanguage('ar','العربية'));
  assert.ok(matchesLanguage('bn','Bangla'));
  assert.ok(matchesLanguage('fil','Tagalog'));
  assert.ok(matchesLanguage('mi','Maori'));
  assert.ok(requiresUsageTracking('/dubbing'));
});

test('project submission queues the first language once, each additional language once, even on retry',async()=>{
  let calls=0;
  const api = setup(async(url,init)=>{
    calls++;
    assert.equal(new Headers(init?.headers).get('xi-api-key'),'key');
    if (calls===1) {
      assert.equal(url,'https://api.elevenlabs.io/v1/dubbing/project');
      const form = init?.body as FormData;
      assert.equal(form.get('model_id'),'dubbing_v2.5');
      assert.equal(form.get('source_url'),'https://private.invalid/user.mp3');
      assert.equal(form.get('source_language'),null);
      assert.equal(form.get('target_language'),'es-MX');
      assert.equal(form.get('disable_voice_cloning'),'false');
      return Response.json({project_id:'p1'});
    }
    assert.equal(url,'https://api.elevenlabs.io/v1/dubbing/project/p1/language');
    assert.deepEqual(JSON.parse(String(init?.body)),{target_language:'ar-EG'});
    return Response.json({language_id:'track2'});
  });
  for (const target of ['es-MX','es-MX','ar-EG','ar-EG']) await api.submit('owner','key',{...request,target});
  assert.equal(calls,2);
  await assert.rejects(api.submit('owner','key',{...request,target:'bn'}),/different settings/);
  await assert.rejects(api.status('other','key',request.id),/not found/);
  await assert.rejects(api.status('owner','new-key',request.id),/not found/);
  assert.equal(calls,2);
});

test('rejects unsafe media references, unsupported targets, and missing permission before requests', async()=>{
  let calls=0;
  const api = setup(async()=>{calls++;return Response.json({});});
  for(const change of [{audio:'supabase-media://other/audio/'+'f'.repeat(64)+'.mp3'},{audio:'https://example.com'},
    {audio:request.audio+'/../video'},{target:'zz'},{authorized:false},{source:'de',target:'de'}]) {
    await assert.rejects(api.submit('owner','key',{...request,...change}));
  }
  assert.equal(calls,0);
});

test('an interrupted submission is not billed again', async()=>{
  let calls=0;
  const api=setup(async(_,init)=>{if(init?.method==='POST') calls++;throw Error('lost');});
  await assert.rejects(api.submit('owner','key',request));
  await assert.rejects(api.submit('owner','key',request),/unconfirmed/);
  assert.equal(calls,1);
});

test('older targets accept a manual source and library voices',async()=>{
  const api=setup(async(_,init)=>{
    const form=init?.body as FormData;
    assert.equal(form.get('model_id'),'dubbing_v1');
    assert.equal(form.get('disable_voice_cloning'),'true');
    assert.equal(form.get('source_language'),'en');
    return Response.json({project_id:'p1'});
  });
  await api.submit('owner','key',{...request,preserve:false,source:'en',target:'bn'});
});

test('paginated status hides signed links, fresh downloads send no API key to storage',async()=>{
  const track = {language_id:'t1',project_id:'p1',status:'completed',target_language:'es-MX',
    outputs:{lossless_audio:'https://storage.googleapis.com/dubs/file.flac?temporary',subtitles:'https://storage.googleapis.com/dubs/sub.vtt'}};
  const api=setup(async(url,init)=>{
    const path=String(url);
    if(path.includes('storage.googleapis.com')) {
      assert.equal(new Headers(init?.headers).get('xi-api-key'),null);
      return new Response('mock');
    }
    if(path.endsWith('/language/t1'))return Response.json(track);
    if(path.includes('cursor='))return Response.json({languages:[track]});
    if(path.includes('page_size='))return Response.json({languages:[],next_cursor:'page2'});
    return Response.json({project_id:'p1',status:'ready'});
  });
  await api.submit('owner','key',request);
  const result=await api.status('owner','key',request.id);
  assert.deepEqual(result.tracks,[{id:'t1',status:'completed',code:'es-MX',audio:true,captions:true}]);
  for (const kind of ['captions','audio']) assert.equal(await (await api.output('owner','key',request.id,'t1',kind)).text(),'mock');
  track.outputs.lossless_audio='https://other.invalid/test';
  await assert.rejects(api.output('owner','key',request.id,'t1','audio'),/location/);
  track.project_id='wrong';
  await assert.rejects(api.output('owner','key',request.id,'t1','captions'),/does not belong/);
});

test('finds a submitted project after a network interruption using a server-issued reference',async()=>{
  let reference = '', count = 0;
  const api=setup(async(url,init)=>{
    if(init?.method==='POST'){
      count++;
      reference=String((init.body as FormData).get('reference'));
      throw Error('lost');
    }
    if(String(url).includes('project?'))return Response.json({projects:[{reference,project_id:'p1'}]});
    if(String(url).includes('language?'))return Response.json({languages:[]});
    return Response.json({status:'preparing'});
  });
  await assert.rejects(api.submit('owner','key',request));
  assert.equal((await api.status('owner','key',request.id)).status,'preparing');
  await api.submit('owner','key',request);
  assert.equal(count,1);
});
