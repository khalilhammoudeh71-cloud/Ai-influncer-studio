import test from 'node:test';
import assert from 'node:assert/strict';
import {signupProfile,needsSignupProfile} from './signupProfile';
test('rejects missing consent, invalid ages and blank names',()=>{
  const f=new FormData();
  f.set('displayName',' Kai ');f.set('age','18');
  assert.throws(()=>signupProfile(f),/Terms/);
  f.set('terms','on');
  for(const age of ['17','-5','18.5','','121','1e2']){
    f.set('age',age);assert.throws(()=>signupProfile(f),/age/);
  }
  f.set('age','18');f.set('displayName','  ');assert.throws(()=>signupProfile(f),/name/);
});
test('new social accounts need a profile once, legacy accounts are unaffected',()=>{
  const account={created_at:'2026-12-21T01:00:00Z'};
  assert(needsSignupProfile(account));
  assert(!needsSignupProfile({created_at:'2026-12-19T01:00:00Z'}));
  const f=new FormData();
  f.set('displayName',' Kai ');f.set('age','18');f.set('terms','on');
  const profile=signupProfile(f);
  assert.equal(profile.display_name,'Kai');
  assert.equal(profile.age_at_signup,18);
  assert(!needsSignupProfile({...account,user_metadata:profile}));
});
test('promotional code is optional and preserves case without extra whitespace',()=>{
  const f=new FormData();
  f.set('displayName','Kai');f.set('age','25');f.set('terms','on');
  assert(!('promotional_code' in signupProfile(f)));
  f.set('promotionalCode','   ');
  assert(!('promotional_code' in signupProfile(f)));
  f.set('promotionalCode','  Launch-01  ');
  assert.equal(signupProfile(f).promotional_code,'Launch-01');
  f.set('promotionalCode','x'.repeat(65));
  assert.throws(()=>signupProfile(f),/promotional code/);
});
