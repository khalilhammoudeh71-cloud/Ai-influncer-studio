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
