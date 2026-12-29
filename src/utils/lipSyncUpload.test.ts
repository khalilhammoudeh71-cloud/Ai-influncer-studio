import test from 'node:test';
import assert from 'node:assert/strict';
import {lipSyncVideo} from './lipSyncUpload';

test('lip-sync passes the original MOV directly, including the 50 MB boundary',()=>{
  for(const size of [27621005,50000000]){
    const file={type:'video/quicktime',name:'clip.mov',size} as File;
    assert.equal(lipSyncVideo(file),file);
  }
});
test('lip-sync rejects oversized, empty or unsupported sources before upload',()=>{
  assert.throws(()=>lipSyncVideo({size:50000001} as File),/50 MB/);
  assert.throws(()=>lipSyncVideo({size:0} as File),/empty/);
  assert.throws(()=>lipSyncVideo({size:5,name:'x.jpg',type:'image/jpeg'} as File),/MP4/);
});
test('infer a missing MOV MIME type without encoding the clip as text',()=>{
  const file=new File(['example'],'clip.MOV');
  assert.equal(lipSyncVideo(file).type,'video/quicktime');
});
