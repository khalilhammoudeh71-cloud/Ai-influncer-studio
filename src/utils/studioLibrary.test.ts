import assert from 'node:assert/strict';
import test from 'node:test';
import type { Persona } from '../types';
import { buildStudioLibrary, libraryMediaKey, parseLegacyLibrary, referenceUploadId } from './studioLibrary';

const url = (name: string) => 'https://example.test/' + name + '.png';
const item = (id: string, name: string, model?: string) => ({id,url:url(name),prompt:name,timestamp:12,mediaType:'image' as const,model});
const alpha = {id:'a', name:'Alpha', avatar:url('head'), referenceImage:url('head'), additionalReferenceImages:[url('side')], identityReferences:[{image:url('identity')}], alternateReferenceImage:url('other'), visualLibrary:[item('old','landscape')]} as Persona;
const beta = {...alpha,id:'b',name:'Beta',avatar:url('head'),referenceImage:undefined,additionalReferenceImages:[],identityReferences:[],alternateReferenceImage:undefined,visualLibrary:[]};

test('includes every profile photo, uploaded references and generated pictures by persona', () => {
  const rows = [
    {...item('up','studio-upload','reference-upload'),personaId:'a'},
    {...item('new','brand-new'),personaId:'b'},
    {...item('global','without-persona','reference-upload'),personaId:'none'},
  ];
  const items=buildStudioLibrary([alpha,beta],rows);
  assert.equal(items.filter(i=>i.personaId==='a'&&i.source==='profile').length,4);
  assert.equal(items.filter(i=>i.url===url('head')).length,2, 'same image can belong to different personas');
  assert.deepEqual(items.filter(i=>i.source==='upload').map(i=>[i.id,i.personaName]),[['up','Alpha'],['global','No persona']]);
  assert.deepEqual(items.filter(i=>i.source==='generated').map(i=>[i.id,i.personaName]),[['new','Beta'],['old','Alpha']]);
});

test('canonicalizes signed private copies and deduplicates legacy records without inventing a persona', () => {
  const base='https://test.supabase.co/storage/v1/object/sign/workspace-media/u/image/a.png';
  const original='supabase-media://u/image/a.png';
  const items=buildStudioLibrary([{...alpha,avatar:original,referenceImage:base+'?token=one',additionalReferenceImages:[],identityReferences:[],alternateReferenceImage:undefined}],[
    {...item('fresh','test'),url:base+'?token=two',personaId:'a'},
  ],[item('dup','landscape'),item('older','old-cache')]);
  assert.equal(libraryMediaKey(base+'?token=three'),original);
  assert.equal(items.filter(i=>libraryMediaKey(i.url)===original).length,1);
  assert.equal(items[0].url,base+'?token=one');
  assert.equal(items[0].source,'profile');
  assert.equal(items.some(i=>i.id==='dup'),false);
  assert.equal(items.find(i=>i.id==='older')?.personaId,'none');
  assert.deepEqual(parseLegacyLibrary('not JSON'),[]);
});

test('repeat upload ids are stable and persona-specific', async () => {
  assert.equal(await referenceUploadId('a','image'), await referenceUploadId('a','image'));
  assert.notEqual(await referenceUploadId('a','image'), await referenceUploadId('b','image'));
});
