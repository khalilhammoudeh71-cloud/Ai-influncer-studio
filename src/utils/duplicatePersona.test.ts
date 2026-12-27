import test from 'node:test';
import assert from 'node:assert/strict';
import {duplicatePersona} from './duplicatePersona';
import type {Persona} from '../types';
test('duplicated drafts retain character details without sharing history, voice or generated media',()=>{
 const original={id:'one',name:'Lina',personalityTraits:['dry'],avatar:'photo',voiceId:'private',visualLibrary:[{}],relationshipState:{},voiceSampleUrl:'ref'} as Persona;
 const copy=duplicatePersona(original,[original,{...original,name:'Lina copy'}]);
 assert.equal(copy.name,'Lina copy 2');
 assert.notEqual(copy.id,original.id);
 assert.equal(copy.status,'Draft');
 assert.equal(copy.avatar,'photo');
 copy.personalityTraits.push('bold');
 assert.deepEqual(original.personalityTraits,['dry']);
 for(const key of ['voiceId','visualLibrary','relationshipState','voiceSampleUrl'])assert.ok(!(key in copy));
});
