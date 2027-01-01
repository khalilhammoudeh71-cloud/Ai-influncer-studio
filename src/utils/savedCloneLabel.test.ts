import test from 'node:test';
import assert from 'node:assert/strict';
import { VOICE_CLONING_MODELS } from '../../shared/voiceCloningModels';
import { savedCloneLabel } from './savedCloneLabel';

test('show every clone model and its aliases, excluding stock presets',()=>{
  for(const model of VOICE_CLONING_MODELS) {
    for(const key of [model.id,...model.aliases||[]]){
      const label=savedCloneLabel(key,'12345678901234567890');
      if(model.kind==='preset')assert.equal(label,null);
      else if(model.id==='elevenlabs')assert.equal(label,'ElevenLabs');
      else assert.equal(label,model.provider+' · '+model.name);
    }
  }
});
test('retain unknown services and recordings without guessing a live provider',()=>{
  assert.equal(savedCloneLabel('Future service','12345678901234567890'),'Future service');
  assert.equal(savedCloneLabel(),'Saved recording');
});

test('suggest a matching listed clone only for a confirmed missing voice, never switch automatically',async()=>{
  const {replacementClone}=await import('./savedCloneLabel');
  const id='0123456789012345ABCD';
  const active='0123456789012345WXYZ';
  const other={voice_id:active,name:'Rawan Hasan'};
  const error='ElevenLabs could not find the selected voice (…ABCD). Choose an available voice in the Voice tab before calling.';
  const check=(message=error,options=[other],current=id)=>replacementClone(message,current,' Rawan  Hasan ',options);
  assert.equal(check()?.voice_id,active);
  assert.equal(check('Service unavailable'),undefined);
  assert.equal(check(error,[other],active),undefined);
  assert.equal(check(error,[other,{...other,voice_id:id}]),undefined);
  assert.equal(check(error,[other,{...other,voice_id:'0123456789012345ABCE'}]),undefined);
  assert.equal(check(error,[{...other,name:'Rawan'}]),undefined);
});
