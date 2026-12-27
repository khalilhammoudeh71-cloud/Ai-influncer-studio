import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {joinVideos,privateVideoPath} from './joinVideos';
import {analyze} from './videoAssembly';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const ref='supabase-media://tester/video/clip.mp4';
test('joins accept only video paths owned by this user',()=>{
  assert.equal(privateVideoPath(ref,'tester'),'tester/video/clip.mp4');
  for(const invalid of [ref.replace('tester','other'),ref.replace('clip','../clip'),ref.replace('video','image'),
    ref.replace('clip','%2e%2e/clip'),'https://example.com/v.mp4','data:video/mp4;base64,AAA']){
    assert.throws(()=>privateVideoPath(invalid,'tester'));
  }
});
test('joins reject bad trims before fetching any files',async()=>{
  for(const durations of [[-1],[NaN],[],['1']]){
    await assert.rejects(joinVideos('tester',[ref],durations,{} as any),/duration/);
  }
});
test('join and trim a mixed pair using private storage',{skip:!process.env.STUDIO_JOIN_FIXTURE},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'join-test-'));
  try{
    const path=join(dir,'out.mp4');
    const files=process.env.STUDIO_JOIN_FIXTURE!.split(',');
    let i=0;
    const store={
      download:async()=>({data:new Blob([new Uint8Array(await readFile(files[i++]))])}),
      upload:async(key:string,b:Buffer)=>{assert.ok(key.startsWith('tester/video/'));await writeFile(path,b);return {}},
      createSignedUrl:async()=>({data:{signedUrl:'joined'}})
    };
    assert.equal(await joinVideos('tester',[ref,ref],[1.2,1.5],store as any),'joined');
    assert.equal((await analyze(path)).length,27);
  }finally{await rm(dir,{recursive:true,force:true})}
});
