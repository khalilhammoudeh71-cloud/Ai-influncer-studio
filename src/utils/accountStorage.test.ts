import assert from 'node:assert/strict';
import test from 'node:test';
class MemoryStorage {
  data = new Map<string,string>();
  get length(){return this.data.size;}
  key(i:number){return [...this.data.keys()][i] ?? null;}
  getItem(k:string){return this.data.get(k) ?? null;}
  setItem(k:string,v:string){this.data.set(k,v);}
  removeItem(k:string){this.data.delete(k);}
  clear(){this.data.clear();}
}
Object.defineProperty(globalThis,'localStorage',{value:new MemoryStorage(),configurable:true});
Object.defineProperty(globalThis,'sessionStorage',{value:new MemoryStorage(),configurable:true});
const storage = await import('./accountStorage');

test('normal queued saves never report a failed sync warning', async () => {
  const events: string[] = [];
  Object.defineProperty(globalThis, 'window', { value: { dispatchEvent: (event: CustomEvent) => { events.push(event.detail.status); } }, configurable: true });
  localStorage.clear(); storage.setActiveStorageUserId('status-test');
  let release!: () => void;
  const gate = new Promise<void>(resolve => release = resolve);
  let started!: () => void;
  const ready = new Promise<void>(resolve => started = resolve);
  storage.configureAccountStorageSync({ list: async () => [], save: async (key, value) => {
    if (key === 'chat_history_second') { started(); await gate; }
    return { key, value, updatedAt: new Date().toISOString() };
  }, remove: async () => {} });
  storage.accountLocalStorage.setItem('chat_history_first', 'first');
  storage.accountLocalStorage.setItem('chat_history_second', 'second');
  await ready;
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(events.includes('syncing'));
  assert.ok(!events.includes('pending'), events.join(', '));
  release(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(events.at(-1), 'synced');
  storage.setActiveStorageUserId(null);
  Reflect.deleteProperty(globalThis, 'window');
});

test('an unrelated successful save cannot clear a real failure warning', async () => {
  const events: string[] = [];
  Object.defineProperty(globalThis, 'window', { value: { dispatchEvent: (event: CustomEvent) => { events.push(event.detail.status); } }, configurable: true });
  localStorage.clear(); storage.setActiveStorageUserId('failure-status');
  let failed!: () => void;
  const failure = new Promise<void>(resolve => failed = resolve);
  storage.configureAccountStorageSync({ list: async () => [], save: async (key, value) => {
    if (key === 'chat_history_broken') { failed(); throw new Error('Workspace sync conflict'); }
    return { key, value, updatedAt: new Date().toISOString() };
  }, remove: async () => {} });
  storage.accountLocalStorage.setItem('chat_history_broken', 'keep locally');
  await failure; await new Promise(resolve => setImmediate(resolve));
  storage.accountLocalStorage.setItem('chat_history_ok', 'another conversation');
  await new Promise(resolve => setTimeout(resolve, 500));
  assert.equal(events.at(-1), 'pending');
  storage.configureAccountStorageSync({ list: async () => [], save: async (key, value) => ({ key, value, updatedAt: new Date().toISOString() }), remove: async () => {} });
  storage.retryAccountWorkspaceSync('failure-status');
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(events.at(-1), 'synced');
  storage.setActiveStorageUserId(null);
  Reflect.deleteProperty(globalThis, 'window');
});

test('unsynced local history survives a later timestamp on an older cloud snapshot', async () => {
  localStorage.clear(); storage.setActiveStorageUserId('qa');
  const saved:string[]=[];
  storage.configureAccountStorageSync({list:async()=>[{key:'chat_history_super_agent',value:'old',updatedAt:'2099-01-01T00:00:00Z'}],save:async(key,value)=>{saved.push(value);return {key,value,updatedAt:'2099-01-02T00:00:00Z'};},remove:async()=>{}});
  storage.accountLocalStorage.setItem('chat_history_super_agent','newest');
  await storage.hydrateAccountLocalStorage('qa');
  assert.equal(storage.accountLocalStorage.getItem('chat_history_super_agent'),'newest');
  assert.ok(saved.includes('newest'));
  storage.setActiveStorageUserId(null);
});

test('cloud hydration cannot overwrite changes made while media is being prepared', async () => {
  localStorage.clear(); storage.setActiveStorageUserId('qa');
  let release!:(value:string)=>void;
  const waiting = new Promise<string>(resolve=>release=resolve);
  let started!:()=>void; const preparing=new Promise<void>(resolve=>started=resolve);
  storage.configureAccountStorageSync({list:async()=>[{key:'chat_history_super_agent',value:'old',updatedAt:'2099-01-01T00:00:00Z'}],prepareForLocal:()=>{started();return waiting;},save:async(key,value)=>({key,value,updatedAt:new Date().toISOString()}),remove:async()=>{}});
  const hydration=storage.hydrateAccountLocalStorage('qa');
  await preparing;
  storage.accountLocalStorage.setItem('chat_history_super_agent','newest');
  release('old'); await hydration;
  assert.equal(storage.accountLocalStorage.getItem('chat_history_super_agent'),'newest');
  storage.setActiveStorageUserId(null);
});

test('an old upload finishing last is followed by the latest value, not lost history', async () => {
  localStorage.clear(); storage.setActiveStorageUserId('qa');
  let releaseOld!:()=>void, oldStarted!:()=>void, newStarted!:()=>void, repaired!:()=>void;
  const oldGate=new Promise<void>(resolve=>releaseOld=resolve);
  const oldReady=new Promise<void>(resolve=>oldStarted=resolve);
  const newReady=new Promise<void>(resolve=>newStarted=resolve);
  const repairedReady=new Promise<void>(resolve=>repaired=resolve);
  let cloud='',newSaves=0;
  storage.configureAccountStorageSync({list:async()=>[],save:async(key,value)=>{
    if(value==='old'){oldStarted();await oldGate;}
    cloud=value;
    if(value==='new'){newSaves++;newStarted();if(newSaves===2)repaired();}
    return {key,value,updatedAt:new Date().toISOString()};
  },remove:async()=>{}});
  storage.accountLocalStorage.setItem('chat_history_super_agent','old');
  await oldReady;
  storage.accountLocalStorage.setItem('chat_history_super_agent','new');
  await newReady;releaseOld();await repairedReady;
  assert.equal(cloud,'new');
  assert.equal(storage.accountLocalStorage.getItem('chat_history_super_agent'),'new');
  storage.setActiveStorageUserId(null);
});

test('failed hydration upload reports pending sync and preserves the local history', async () => {
  localStorage.clear(); storage.setActiveStorageUserId('qa');
  storage.configureAccountStorageSync({list:async()=>[],save:async()=>{throw new Error('offline');},remove:async()=>{}});
  storage.accountLocalStorage.setItem('chat_history_super_agent','keep this conversation');
  await assert.rejects(storage.hydrateAccountLocalStorage('qa'), /local changes are preserved/);
  assert.equal(storage.accountLocalStorage.getItem('chat_history_super_agent'),'keep this conversation');
  storage.setActiveStorageUserId(null);
});

test('retry includes legacy local values after their first cloud upload fails', async () => {
  localStorage.clear(); storage.setActiveStorageUserId('qa');
  const base='chat_history_super_agent';
  localStorage.setItem(storage.accountStorageKey(base,'qa'),'legacy local draft');
  storage.configureAccountStorageSync({list:async()=>[],save:async()=>{throw new Error('offline');},remove:async()=>{}});
  await assert.rejects(storage.hydrateAccountLocalStorage('qa'));
  let uploaded!:()=>void;
  const finished=new Promise<void>(resolve=>uploaded=resolve);
  storage.configureAccountStorageSync({list:async()=>[],save:async(key,value)=>{uploaded();return {key,value,updatedAt:new Date().toISOString()};},remove:async()=>{}});
  storage.retryAccountWorkspaceSync('qa');
  await finished;
  assert.equal(storage.accountLocalStorage.getItem(base),'legacy local draft');
  storage.setActiveStorageUserId(null);
});

test('the Super Agent photo syncs and resets only for the account that saved it', { timeout: 5000 }, async () => {
  const key = 'super_agent_call_photo';
  const photo = 'supabase-media://owner/image/portrait.jpg';
  let onSave!: (entry: [string, string]) => void;
  let onRemove!: (key: string) => void;
  const saved = new Promise<[string, string]>(resolve => { onSave = resolve; });
  const removed = new Promise<string>(resolve => { onRemove = resolve; });
  localStorage.clear();
  storage.setActiveStorageUserId('owner');
  storage.configureAccountStorageSync({
    list: async () => [],
    save: async (key, value) => {
      onSave([key, value]);
      return { key, value, updatedAt: new Date().toISOString() };
    },
    remove: async key => { onRemove(key); },
  });
  try {
    storage.accountLocalStorage.setItem(key, photo);
    assert.deepEqual(await saved, [key, photo]);
    await new Promise(resolve => setImmediate(resolve));
    storage.setActiveStorageUserId('other');
    assert.equal(storage.accountLocalStorage.getItem(key), null);
    storage.setActiveStorageUserId('owner');
    assert.equal(storage.accountLocalStorage.getItem(key), photo);
    storage.accountLocalStorage.removeItem(key);
    assert.equal(await removed, key);
    assert.equal(storage.accountLocalStorage.getItem(key), null);
  } finally {
    storage.setActiveStorageUserId(null);
  }
});

test('large local chat caches round-trip intact and workspace sync receives ordinary JSON', async () => {
  localStorage.clear();
  storage.setActiveStorageUserId('chat-size');
  const events: string[]=[];
  const raw=JSON.stringify(Array.from({length:150},(_,id)=>({id:String(id),content:'هيدي محادثة عن المشروع 📸 '+id,type:'text',role:'persona'})));
  const key='chat_history_rawan';
  const scoped=storage.accountStorageKey(key,'chat-size');
  const date='2026-08-22T20:00:00.000Z';
  storage.configureAccountStorageSync({
    list:async()=>[{key,value:raw,updatedAt:date}],
    save:async (k,v)=>{events.push(v);return {key:k,value:v,updatedAt:new Date().toISOString()};},remove:async()=>{},
  });
  await storage.hydrateAccountLocalStorage('chat-size');
  assert.ok(localStorage.getItem(scoped)!.length<raw.length/2);
  assert.equal(storage.accountLocalStorage.getItem(key),raw);
  const changed=raw.replace('📸','💛');
  storage.accountLocalStorage.setItem(key,changed);
  await new Promise(resolve=>setTimeout(resolve,550));
  assert.deepEqual(events,[changed]);
  assert.equal(storage.accountLocalStorage.getItem(key),changed);
  storage.setActiveStorageUserId('another');
  assert.equal(storage.accountLocalStorage.getItem(key),null);
});

test('a full cache recovers by compacting only the active account’s older chat without deleting data',()=>{
  localStorage.clear();
  storage.setActiveStorageUserId('owner');
  const legacy=JSON.stringify([{content:'أهلا فيك. '.repeat(1500)}]);
  const key='chat_archive_p_1';
  const scoped=storage.accountStorageKey(key,'owner');
  const other=storage.accountStorageKey(key,'other');
  localStorage.setItem(scoped,legacy);
  localStorage.setItem(other,legacy);
  const old=localStorage.setItem;
  try {
    localStorage.setItem=function(k,v) {
      if(k.startsWith('chat_history_') && this.getItem(scoped)===legacy) throw new DOMException('Full','QuotaExceededError');
      old.call(this,k,v);
    };
    storage.accountLocalStorage.setItem('chat_history_p','[{"content":"latest"}]');
    assert.equal(storage.accountLocalStorage.getItem(key),legacy);
    assert.equal(localStorage.getItem(other),legacy);
    assert.equal(storage.accountLocalStorage.getItem('chat_history_p'),'[{"content":"latest"}]');
  } finally {
    localStorage.setItem=old;
    storage.setActiveStorageUserId(null);
  }
});
