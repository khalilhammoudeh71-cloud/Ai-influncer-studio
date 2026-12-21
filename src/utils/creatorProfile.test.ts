import test from 'node:test';
import assert from 'node:assert/strict';

test('profile defaults follow the signed-in account and preserve saved nicknames', async t => {
  const entries = new Map<string,string>();
  const storage = {
    getItem: (key:string) => entries.get(key) ?? null,
    setItem: (key:string,value:string) => entries.set(key,value),
  };
  for (const key of ['localStorage','sessionStorage']) {
    const previous = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value:storage});
    t.after(()=>{ if(previous) Object.defineProperty(globalThis,key,previous); else Reflect.deleteProperty(globalThis,key); });
  }
  const {setActiveStorageUserId,accountStorageKey}=await import('./accountStorage');
  const {getCreatorProfile,setCreatorSession,CREATOR_PROFILE_KEY}=await import('./creatorProfile');
  setActiveStorageUserId('one');
  setCreatorSession({id:'one',user_metadata:{display_name:'Alex'}});
  assert.equal(getCreatorProfile().name,'Alex');
  assert.equal(getCreatorProfile().appearance,'');
  assert.equal(getCreatorProfile().gender,undefined);
  storage.setItem(accountStorageKey(CREATOR_PROFILE_KEY,'one'),JSON.stringify({name:'Lex'}));
  assert.equal(getCreatorProfile().name,'Lex');
  setActiveStorageUserId('two');
  assert.equal(getCreatorProfile().name,'Creator');
  setCreatorSession({id:'two',user_metadata:{full_name:'Taylor'}});
  assert.equal(getCreatorProfile().name,'Taylor');
  setCreatorSession(null);
  setActiveStorageUserId(null);
});
