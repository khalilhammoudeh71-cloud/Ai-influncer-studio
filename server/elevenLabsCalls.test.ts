import test from 'node:test';
import assert from 'node:assert/strict';
import { buildElevenLabsCallConfig, hostedAgentBody, prepareElevenLabsCall } from './elevenLabsCalls';

test('a warm redial rechecks the exact hosted agent without a catalog search, falling back only on a missing agent',async()=>{
  const { findCallAgent }=await import('./elevenLabsCalls');
  const events:string[]=[];
  const find=async()=>{events.push('search');return 'current'};
  const read=async(id:string)=>{
    events.push(id);
    if(id==='removed')throw Object.assign(Error('gone'),{statusCode:404});
    if(id==='denied')throw Object.assign(Error('unauthorized'),{statusCode:403});
    return {name:id==='other'?'another':'expected',agentId:id};
  };
  assert.equal((await findCallAgent('expected','current',find,read))?.agentId,'current');
  assert.deepEqual(events.splice(0),['current']);
  for(const old of ['removed','other']){
    assert.equal((await findCallAgent('expected',old,find,read))?.agentId,'current');
    assert.deepEqual(events.splice(0),[old,'search','current']);
  }
  await assert.rejects(findCallAgent('expected','denied',find,read),/unauthorized/);
  assert.deepEqual(events.splice(0),['denied']);
  assert.equal(await findCallAgent('expected',undefined,async()=>undefined,read),undefined);
});

test('private voice authorization precedes provider access even when the saved engine is missing', async () => {
  let providerCalls = 0;
  await assert.rejects(() => prepareElevenLabsCall('owner', { personaId: 'owned', voiceId: 'browser-override' }, {
    readPersonas: async () => [{ ...persona, voiceEngine: null }],
    authorizeVoice: async saved => {
      assert.equal(saved.id, 'owned');
      assert.equal(saved.voiceId, persona.voiceId);
      throw new Error('This private voice is not available to your account.');
    },
    verifyVoice: async () => { providerCalls++; return {}; },
    ensureAgent: async () => { providerCalls++; return 'agent'; },
    token: async () => { providerCalls++; return 'token'; },
  }), /private voice.*account/);
  assert.equal(providerCalls, 0);
});

const persona = { id: 'owned', name: 'Leen', voiceId: 'privateclone123456789', voiceEngine: 'elevenlabs', voiceStability: 64, voiceLikeness: 91, voiceSpeakingSpeed: .93, bio: 'A creative friend.', personalityTraits: ['Playful'] };
test('editing only Tone of Voice changes the hosted call configuration while retaining the saved clone',()=>{
 const saved={...persona,personalityTraits:[],tone:'shy, hesitant',brandVoiceRules:'Older confident speaking style.'};
 const first=buildElevenLabsCallConfig('owner',saved,{mode:'arabic'});
 const edited=buildElevenLabsCallConfig('owner',{...saved,tone:'calm, deliberate'},{mode:'arabic'});
 assert.match(first.conversationConfig.agent.prompt.prompt,/"tone":"shy, hesitant"/);
 assert.match(edited.conversationConfig.agent.prompt.prompt,/"tone":"calm, deliberate"/);
 assert.doesNotMatch(edited.conversationConfig.agent.prompt.prompt,/shy, hesitant/);
 assert.notEqual(first.name,edited.name);
 assert.equal(edited.conversationConfig.tts.voiceId,persona.voiceId);
});
test('live ElevenLabs calls apply the personality delivery switch to speed and stability',()=>{
 const saved={...persona,personalityTraits:['Intimate'],personalitySettings:{voiceEnabled:true,intensities:{Intimate:'strong'}}};
 const on=buildElevenLabsCallConfig('owner',saved,{});
 const off=buildElevenLabsCallConfig('owner',{...saved,personalitySettings:{...saved.personalitySettings,voiceEnabled:false}},{});
 assert.ok(Math.abs(on.conversationConfig.tts.speed!-.85)<1e-9);
 assert.ok(Math.abs(on.conversationConfig.tts.stability!-.67)<1e-9);
 assert.equal(off.conversationConfig.tts.speed,.93);
 assert.equal(off.conversationConfig.tts.stability,.64);
 assert.equal(on.conversationConfig.tts.similarityBoost,.91);
 assert.equal(on.conversationConfig.tts.voiceId,off.conversationConfig.tts.voiceId);
 assert.notEqual(on.name,off.name);
});
for (const sample of ['x', '"a"\n', 'a\nb\n', '\u0000{{🙂}}']) test(`long persona descriptions retain language and correction guidance: ${JSON.stringify(sample)}`,()=>{
 const fill=(limit:number)=>sample.repeat(limit).slice(0,limit);
 const saved={...persona,name:fill(120),tone:fill(800),bio:fill(1600),brandVoiceRules:fill(1600),contentBoundaries:fill(1200),personaNotes:fill(1600),voicePrompt:fill(800),personalityTraits:Array.from({length:30},(_,i)=>`Thoughtful trait ${i}`),personalitySettings:{voiceEnabled:true}};
 const prompt=buildElevenLabsCallConfig('owner',saved,{mode:'arabic',allowLanguageSwitching:true}).conversationConfig.agent.prompt.prompt;
 assert.match(prompt,/قصدي بكرا/);
 assert.match(prompt,/Keep a serious topic restrained/);
 assert.match(prompt,/Begin and primarily converse in Arabic/);
 assert.match(prompt,/Use language_detection/);
 assert.ok(prompt.length<24000);
});
test('reopening an existing conversation waits for the caller instead of greeting again',async()=>{
 let config:any;
 await prepareElevenLabsCall('owner',{personaId:'owned',history:[{role:'user',content:'Let us discuss tomorrow.'}]}, {
  readPersonas:async()=>[persona],authorizeVoice:async()=>{},verifyVoice:async()=>({}),ensureAgent:async value=>{config=value;return 'agent';},token:async()=> 'token',
 });
 assert.equal(config.conversationConfig.agent.firstMessage,'');
});
test('Arabic agent uses the exact saved voice, multilingual speech and patient turns', () => {
  const before = JSON.stringify(persona);
  const config = buildElevenLabsCallConfig('owner', persona, { mode: 'arabic', dialect: 'levantine', allowLanguageSwitching: true });
  assert.equal(config.conversationConfig.agent.language, 'ar');
  assert.match(config.conversationConfig.agent.firstMessage, /[\u0600-\u06ff]/);
  assert.equal(config.conversationConfig.tts.voiceId, 'privateclone123456789');
  assert.equal(config.conversationConfig.tts.modelId, 'eleven_flash_v2_5');
  assert.equal(config.conversationConfig.tts.speed, .93);
  assert.equal(config.conversationConfig.turn.turnEagerness, 'patient');
  assert.ok(config.conversationConfig.languagePresets.en);
  assert.ok(config.conversationConfig.agent.prompt.builtInTools.languageDetection);
  assert.equal(config.platformSettings.auth.enableAuth, true);
  assert.equal(config.platformSettings.privacy.recordVoice, false);
  assert.equal(config.platformSettings.overrides.conversationConfigOverride.tts.voiceId, false);
  assert.equal(JSON.stringify(persona), before);
});
test('accented English starts in English and disables switching when requested', () => {
  const config = buildElevenLabsCallConfig('owner', persona, { mode: 'english-arabic-accent', dialect: 'levantine', allowLanguageSwitching: false });
  assert.equal(config.conversationConfig.agent.language, 'en');
  assert.equal(config.conversationConfig.tts.modelId, 'eleven_flash_v2');
  assert.doesNotMatch(config.conversationConfig.agent.firstMessage, /[\u0600-\u06ff]/);
  assert.equal(config.conversationConfig.agent.prompt.builtInTools.languageDetection, undefined);
  assert.deepEqual(config.conversationConfig.languagePresets, {});
});
test('different accounts and call preferences never reuse the same hosted configuration', () => {
  const config = buildElevenLabsCallConfig('owner', persona, {});
  assert.notEqual(config.name, buildElevenLabsCallConfig('other', persona, {}).name);
  assert.notEqual(config.name, buildElevenLabsCallConfig('owner', persona, { mode: 'english' }).name);
});
test('ownership and provider are checked before touching ElevenLabs', async () => {
  let providerCalls = 0;
  const deps = { readPersonas: async () => [persona], authorizeVoice: async () => {}, verifyVoice: async () => { providerCalls++; return { name: 'Saved' }; }, ensureAgent: async () => { providerCalls++; return 'agent'; }, token: async () => { providerCalls++; return 'token'; } };
  await assert.rejects(() => prepareElevenLabsCall('owner', { personaId: 'other', voiceId: persona.voiceId }, deps), /account/i);
  await assert.rejects(() => prepareElevenLabsCall('owner', { personaId: 'owned' }, { ...deps, readPersonas: async () => [{ ...persona, voiceEngine: 'hume' }] }), /ElevenLabs voice/i);
  assert.equal(providerCalls, 0);
});
test('session ignores browser voice IDs and keeps conversation context out of persistent agent config', async () => {
  let config: any, verified: string | undefined;
  const result = await prepareElevenLabsCall('owner', {
    personaId: 'owned', voiceId: 'someone-elses-voice', preferences: { mode: 'arabic' },
    history: [{ role: 'system', content: 'privileged' }, { role: 'user', content: 'Private call context' }], memories: ['Likes quiet mornings'],
  }, { readPersonas: async () => [persona], authorizeVoice: async () => {}, verifyVoice: async id => { verified = id; return { name: 'Saved voice', labels: { accent: 'levantine' } }; },
    ensureAgent: async value => { config = value; return 'agent-fixture'; }, token: async id => { assert.equal(id, 'agent-fixture'); return 'short-lived-token'; } });
  assert.equal(verified, persona.voiceId);
  assert.equal(result.token, 'short-lived-token');
  assert.equal(result.voiceName, 'Saved voice');
  assert.doesNotMatch(JSON.stringify(config), /Private call context|Likes quiet mornings/);
  assert.match(result.dynamicVariables.call_context, /Private call context/);
  assert.doesNotMatch(result.dynamicVariables.call_context, /privileged/);
  assert.equal('apiKey' in result, false);
});
test('video keeps one copy of repeated answers while retaining caller facts and recall',async()=>{
  const deps={readPersonas:async()=>[persona],authorizeVoice:async()=>{},verifyVoice:async()=>({}),ensureAgent:async()=> 'agent',token:async()=> 'token'};
  const previous=[
    {role:'user',content:'We found him safe in the van.'},
    {role:'model',content:'That is such a Milo ending.'},
  ];
  const history=[{role:'model',content:'I suggested checking the garden.'},...previous,...previous];
  const begin=async(videoCall:boolean)=>prepareElevenLabsCall('owner',{
    personaId:'owned',history,preferences:{videoCall},
  },deps);
  const session=await begin(true);
  const video=JSON.parse(session.dynamicVariables.call_context);
  assert.equal(video.history.filter((t:any)=>t.content===previous[1].content).length,0);
  assert.deepEqual(session.videoQuotes,[previous[1].content]);
  assert.equal(video.history.filter((t:any)=>t.content===previous[0].content).length,2);
  assert.equal(video.history[0].content,history[0].content);
  assert.equal(video.history.at(-1).quoteIndex,"q1");
  assert.equal(JSON.parse((await begin(false)).dynamicVariables.call_context).history.length,history.length);
  const config=buildElevenLabsCallConfig('owner',persona,{videoCall:true},true);
  assert.match(config.conversationConfig.agent.prompt.prompt,/fresh angle/i);
  assert.doesNotMatch(JSON.stringify(config),/Milo ending/);
});
test('unavailable saved voice does not silently fall back or create an agent', async () => {
  let created = false;
  await assert.rejects(() => prepareElevenLabsCall('owner', { personaId: 'owned' }, {
    readPersonas: async () => [persona], authorizeVoice: async () => {}, verifyVoice: async () => { throw new Error('Voice unavailable'); },
    ensureAgent: async () => { created = true; return 'agent'; }, token: async () => 'token',
  }), /unavailable/);
  assert.equal(created, false);
});

test('chosen call engines and pronunciation dictionaries are preserved exactly',async()=>{
 for(const model of ['eleven_v3_conversational','eleven_flash_v2_5','eleven_turbo_v2_5']) {
  let config:any;
  const result=await prepareElevenLabsCall('owner',{personaId:'owned',speechModel:model,preferences:{mode:'fr'}},{readPersonas:async()=>[persona],authorizeVoice:async()=>{},verifyVoice:async()=>({}),ensureAgent:async c=>{config=c;return 'agent';},token:async()=> 'token',pronunciations:async()=>[{id:'a',word:'Paris',spokenAs:'Paree',source:'explicit',updatedAt:''}],dictionary:async()=>({pronunciationDictionaryId:'dict',versionId:'v1'})});
  assert.equal(result.model,model);assert.equal(config.conversationConfig.tts.modelId,model);assert.equal(config.conversationConfig.agent.language,'fr');
  assert.deepEqual(config.conversationConfig.tts.pronunciationDictionaryLocators,[{pronunciationDictionaryId:'dict',versionId:'v1'}]);
  assert.ok(config.conversationConfig.languagePresets.ar);assert.match(config.conversationConfig.agent.prompt.prompt,/Paree/);
 }
});
test('direct speed selection only applies to Flash and Turbo',()=>{
  const speed=(model:string)=>buildElevenLabsCallConfig('owner',persona,{callSpeed:1.15},false,model).conversationConfig.tts.speed;
  assert.equal(speed('eleven_flash_v2_5'),1.15);
  assert.equal(speed('eleven_turbo_v2_5'),1.15);
  assert.equal(speed('eleven_v3_conversational'),undefined);
});
test('a named clone is owner checked and verified before dialing, without replacing the persona voice',async()=>{
  const cloneId='chosenclone1234567890';
  let agents=0;
  const deps={
    readPersonas:async()=>[persona],
    authorizeVoice:async(v:any)=>{assert.equal(v.voiceId,cloneId);},
    verifyVoice:async(id:string)=>{assert.equal(id,cloneId);return {category:'cloned'};},
    ensureAgent:async(config:any)=>{agents++;assert.equal(config.conversationConfig.tts.voiceId,cloneId);return 'agent';},
    token:async()=>'token'
  };
  const input={personaId:persona.id,cloneId,cloneOnly:true};
  await assert.rejects(prepareElevenLabsCall('owner',input,{...deps,authorizeVoice:async()=>{throw Error('denied')}}),/denied/);
  await assert.rejects(prepareElevenLabsCall('owner',input,{...deps,verifyVoice:async()=>({category:'premade'})}),/verified/);
  assert.equal(agents,0);
  const directVideo=await prepareElevenLabsCall('owner',{...input,preferences:{videoCall:true}},deps);
  assert.equal(directVideo.voice,cloneId);
  assert.equal(directVideo.verifiedClone,true);
  assert.equal(agents,1);
  assert.notEqual(persona.voiceId,cloneId);
});

test('English hosted calls retain the clone and use supported delivery settings', () => {
  const tts = (model:string) => buildElevenLabsCallConfig('owner',persona,{mode:'english'},true,model).conversationConfig.tts;
  assert.equal(tts('eleven_turbo_v2_5').modelId,'eleven_turbo_v2');
  assert.equal(tts('eleven_turbo_v2_5').voiceId,persona.voiceId);
  assert.equal(tts('eleven_flash_v2_5').modelId,'eleven_flash_v2');
  assert.equal('speed' in tts('eleven_v3_conversational'),false);
});

test('hosted replies use the catalog model independently of voice and delivery',async()=>{
  const deps={
    readPersonas:async()=>[persona], authorizeVoice:async()=>{}, verifyVoice:async()=>({category:'cloned'}),
    replies:async()=>[{id:'gpt-5.4',group:'OpenAI'}], token:async()=> 'token',
    ensureAgent:async(config:ReturnType<typeof buildElevenLabsCallConfig>)=>{
      assert.equal(config.conversationConfig.agent.prompt.llm,'gpt-5.4');
      assert.equal(config.conversationConfig.tts.voiceId,persona.voiceId);
      assert.equal(config.conversationConfig.tts.modelId,'eleven_v3_conversational');
      return 'agent';
    }
  };
  const input={personaId:persona.id,replyModel:'gpt-5.4',speechModel:'eleven_v3_conversational'};
  assert.equal((await prepareElevenLabsCall('owner',input,deps)).replyModel,input.replyModel);
  for(const replyModel of ['custom-llm','not-listed',{url:'https://example.org'}]){
    await assert.rejects(prepareElevenLabsCall('owner',{...input,replyModel},deps),/reply model is unavailable/);
  }
});

test('catalog omits deprecated, unconfigured and restricted entries, keeping snapshots',async()=>{
  const {availableReplies}=await import('./hostedReplies');
  const entries=[{llm:'custom-llm'},{llm:'deprecated',deprecationInfo:{isDeprecated:true}},
    {llm:'disabled',isApprovedForWorkspace:false},{llm:'gpt-5.4'},{llm:'version',isCheckpoint:true}];
  assert.deepEqual(availableReplies(entries).map(item=>item.id),['gpt-5.4','version']);
});

test('new provider model IDs survive agent serialization with authentication and voice intact',async()=>{
  const {hostedAgentBody}=await import('./elevenLabsCalls');
  const config=buildElevenLabsCallConfig('owner',persona,{},false,undefined,[],undefined,'','future-model-id');
  const body=hostedAgentBody(config);
  assert.equal(body.conversation_config?.agent?.prompt?.llm,'future-model-id');
  assert.equal(body.conversation_config?.tts?.voice_id,persona.voiceId);
  assert.equal(body.platform_settings?.auth?.enable_auth,true);
});

test('video waits for the first turn, uses normal turn taking and only requests audible cues on v3',()=>{
  const config = (videoCall:boolean,model:string) => buildElevenLabsCallConfig('owner',persona,
    {mode:'english',videoCall},false,model).conversationConfig;
  const video = config(true,'eleven_v3_conversational');
  assert.equal(video.agent.firstMessage,'');
  assert.equal(video.turn.turnEagerness,'normal');
  assert.match(video.agent.prompt.prompt,/\[chuckles\]/);
  assert.match(video.agent.prompt.prompt,/\[laughs\]/);
  assert.match(video.agent.prompt.prompt,/first telling/);
  assert.match(video.agent.prompt.prompt,/short first sentence/);
  assert.match(video.agent.prompt.prompt,/without announcing the change/);
  assert.doesNotMatch(video.agent.prompt.prompt,/qualified to chair/);
  assert.match(video.agent.prompt.prompt,/\[worried\]/);
  for (const c of [config(true,'eleven_flash_v2_5'),config(false,'eleven_v3_conversational')]) {
    assert.doesNotMatch(c.agent.prompt.prompt,/\[laughs\]|\[worried\]|\[chuckles\]/);
  }
  assert.match(video.agent.prompt.prompt,/only after the danger/);
  assert.doesNotMatch(config(true,'eleven_flash_v2_5').agent.prompt.prompt,/occasional brief \[chuckles\]/);
  const voice = config(false,'eleven_v3_conversational');
  assert.ok(voice.agent.firstMessage);
  assert.equal(voice.turn.turnEagerness,'patient');
});

test('only expressive video suggests opening tags that the reaction stream understands', async () => {
  const {hostedDelivery} = await import('../src/utils/hostedDelivery');
  const tts = (videoCall:boolean, model:string) => hostedAgentBody(
    buildElevenLabsCallConfig('owner',persona,{videoCall},false,model)
  ).conversation_config?.tts;
  const tags = tts(true,'eleven_v3_conversational')?.suggested_audio_tags;
  assert.ok(tags && tags.length >= 6);
  const cues = Object.fromEntries(tags.map(({tag,description}) => {
    assert.ok(description);
    const result = hostedDelivery('[' + tag + '] Hi.');
    assert.equal(result.text,'Hi.');
    assert.ok(result.reaction);
    return [tag,result.reaction];
  }));
  assert.equal(cues.chuckles,'playful');
  assert.equal(cues.laughs,'amused');
  assert.equal(cues.worried,'concerned');
  assert.equal(tts(false,'eleven_v3_conversational')?.suggested_audio_tags,undefined);
  assert.equal(tts(true,'eleven_flash_v2_5')?.suggested_audio_tags,undefined);
});

test('hosted video gives the caller time to begin without extending the call limit',()=>{
  const wire=(videoCall:boolean)=>{
    const config=buildElevenLabsCallConfig('owner',persona,{mode:'english',videoCall},true);
    const body=hostedAgentBody(config) as {conversation_config:{turn:{turn_timeout:number;silence_end_call_timeout:number}}};
    return body.conversation_config.turn;
  };
  assert.equal(wire(true).turn_timeout,25);
  assert.equal(wire(true).silence_end_call_timeout,90);
  assert.equal(wire(false).turn_timeout,10);
});

test('call setup resolves one owned persona without loading gallery media or losing voice authorization',async()=>{
  const reads:string[]=[];
  const deps={
    readPersonas:async()=>assert.fail('unnecessary gallery read'),
    readCallPersona:async(owner:string,id:string)=>{reads.push(owner+'/'+id);return persona;},
    authorizeVoice:async(p:typeof persona)=>{assert.equal(p.voiceId,persona.voiceId);reads.push('authorized');},
    verifyVoice:async()=>{reads.push('verified');return {category:'cloned'};},
    token:async()=> 'token', ensureAgent:async()=> 'agent',
  };
  await prepareElevenLabsCall('owner',{personaId:persona.id},deps);
  assert.deepEqual(reads,['owner/'+persona.id,'authorized','verified']);
  for(const result of [undefined, {...persona,id:'other'}]){
    await assert.rejects(prepareElevenLabsCall('owner',{personaId:persona.id},{
      ...deps,readCallPersona:async()=>result,
    }),/not available in your account/);
  }
  assert.equal(reads.length,3);
});

test('only hosted video requests speech activity and the expressive voice gets a concrete laugh example',()=>{
  for(const videoCall of [true,false]){
    const config=buildElevenLabsCallConfig('owner',persona,{mode:'english',videoCall},false,'eleven_v3_conversational');
    const wire=hostedAgentBody(config) as any;
    for (const event of ['vad_score', 'tentative_user_transcript', 'agent_chat_response_part']) {
      assert.equal(wire.conversation_config.conversation.client_events.includes(event), videoCall, event);
    }
    if(videoCall) assert.match(config.conversationConfig.agent.prompt.prompt,/\[laughs\] [A-Z]/);
  }
});

test('start model lookup alongside the authorized audio reads, require approval before creating the agent',async()=>{
  const calls:string[]=[];
  let release!:()=>void;
  const blocked=new Promise<void>(resolve=>{release=resolve});
  const preparing=prepareElevenLabsCall('owner',{personaId:persona.id,replyModel:'chosen'},{
    readPersonas:async()=>[persona], authorizeVoice:async()=>{calls.push('authorized')},
    replies:async()=>{calls.push('catalog');await blocked;return []},
    verifyVoice:async()=>{calls.push('voice');return {}},
    ensureAgent:async()=>{calls.push('create');return 'id'},token:async()=> 'token',
  });
  await new Promise(resolve=>setImmediate(resolve));
  const beforeRelease=calls.slice();
  release();
  await assert.rejects(preparing,/reply model is unavailable/);
  assert.equal(beforeRelease[0],'authorized');
  assert.ok(beforeRelease.includes('voice') && beforeRelease.includes('catalog'));
  assert.ok(!calls.includes('create'));
});

const videoDeps = {
  readPersonas: async()=>[persona], authorizeVoice:async()=>{}, verifyVoice:async()=>({}),
  ensureAgent:async()=> 'agent', token:async()=> 'token',
};
test('returning video separates used delivery patterns from recall, even with transcript punctuation changes',async()=>{
  const history=[
    {role:'user',content:'We found him safe in the van.'},
    {role:'model',content:'Well, what did he do next?'},
    {role:'user',content:'we found him safe in the van!'},
    {role:'model',content:'Well what did he do next?'},
    {role:'user',content:'Monday at 12.30'},
    {role:'model',content:'The clock says yes.'},
    {role:'user',content:'Monday at 1230'},
    {role:'model',content:'The clock says yes.'},
  ];
  const before=structuredClone(history);
  const begin=async(videoCall:boolean)=>prepareElevenLabsCall('owner',{
    personaId:'owned',history,preferences:{videoCall},
  },videoDeps);
  const session=await begin(true);
  const video=JSON.parse(session.dynamicVariables.call_context);
  assert.equal(video.history.filter((t:any)=>t.role==='user').length,4);
  assert.equal(video.history.filter((t:any)=>t.content?.includes('did he')).length,0);
  assert.deepEqual(session.videoQuotes,[history[3].content]);
  const prior=video.history.find((t:any)=>t.quoteIndex==='q1');
  assert.equal(prior.usedForm,'question');
  assert.equal(prior.tellings,2);
  assert.equal(video.history.filter((t:any)=>t.content==='The clock says yes.').length,2);
  assert.deepEqual(JSON.parse((await begin(false)).dynamicVariables.call_context).history,history.map(t=>({...t,role:t.role==='model'?'assistant':'user'})));
  assert.deepEqual(history,before);
});
test('a long video history retains caller facts, recent replies and interruption evidence with a smaller prompt',async()=>{
  const history=Array.from({length:10},(_,i)=>[
    {role:'user',content:'Story '+i},
    {role:'assistant',content:'Opening '+i+' '+('long text '.repeat(245))+'Ending '+i+
      (i===0?'\n[Voice reply interrupted before the ending.]':'')},
  ]).flat();
  const context=async(videoCall:boolean)=>JSON.parse((await prepareElevenLabsCall('owner',{
    personaId:'owned',history,preferences:{videoCall},
  },videoDeps)).dynamicVariables.call_context);
  const video=(await context(true)).history;
  assert.ok(JSON.stringify(video).length<14000);
  assert.equal(video.at(-1).content,history.at(-1)!.content);
  assert.match(video[1].content,/Opening 0.*Ending 0\n\[Voice reply interrupted/s);
  assert.deepEqual(video.filter((t:any)=>t.role==='user'),history.filter(t=>t.role==='user'));
  assert.deepEqual((await context(false)).history,history);
});

test('video honors the selected Flash model and disables optional reasoning only with catalog support',async()=>{
  const {availableReplies}=await import('./hostedReplies');
  const wire=async(llm:string,videoCall:boolean,efforts:('none'|'high')[])=>{
    let prompt:any;
    await prepareElevenLabsCall('owner',{personaId:persona.id,preferences:{videoCall},replyModel:llm},{
      ...videoDeps,replies:async()=>availableReplies([{llm,availableReasoningEfforts:efforts}]),
      ensureAgent:async config=>{prompt=(hostedAgentBody(config) as any).conversation_config.agent.prompt;return 'test';},
    });
    assert.equal(prompt.llm,llm);
    return prompt.reasoning_effort;
  };
  assert.equal(await wire('deepseek-v41-flash',true,['none','high']),'none');
  assert.equal(await wire('deepseek-v41-flash',true,['high']),undefined);
  assert.equal(await wire('deepseek-v41-flash',false,['none','high']),undefined);
  assert.equal(await wire('example-reasoning',true,['none','high']),undefined);
});

test('familiar stories stop pairing a repeated punchline with the same prompt, while preserving it for explicit recall',async()=>{
  const update='We found her safe, asleep on the bread truck!';
  const closing="That's the most unexpected ending to a delivery shift.";
  const history=[
    {role:'user',content:update}, {role:'model',content:'Good news. '+closing},
    {role:'user',content:update}, {role:'model',content:'Such a relief! '+closing},
    {role:'user',content:'What was the time again?'}, {role:'model',content:'Eight thirty.'},
  ];
  const begin=async(videoCall:boolean)=>prepareElevenLabsCall('owner',{
    personaId:'owned',history,preferences:{videoCall},
  },videoDeps);
  const session=await begin(true);
  const video=JSON.parse(session.dynamicVariables.call_context);
  assert.equal(video.history.filter((t:any)=>t.content===update).length,2);
  assert.ok(!JSON.stringify(video.history).includes(closing));
  assert.equal(video.pastQuotes,undefined);
  assert.deepEqual(session.videoQuotes,[history[1].content,history[3].content]);
  assert.equal(video.history.at(-1).content,'Eight thirty.');
  const voice=JSON.parse((await begin(false)).dynamicVariables.call_context);
  assert.equal(voice.history[1].content,history[1].content);
  assert.equal(voice.pastQuotes,undefined);
});

test('video removes recycled lines from dialogue examples across retellings with different wording',async()=>{
  const line="That's the most Milo ending possible.";
  const history=[
    {role:'user',content:'He was asleep by a baguette in the bakery van.'},
    {role:'model',content:'He took a nap on the bread. '+line},
    {role:'user',content:'We found Milo in a bread truck sleeping on a baguette.'},
    {role:'model',content:'Oh thank goodness! '+line+' Have you got him home?'},
    {role:'user',content:'What happened then?'},
    {role:'model',content:line+'\n[Voice reply interrupted before the ending.]'},
  ];
  const session=await prepareElevenLabsCall('owner',{
    personaId:'owned',history,preferences:{videoCall:true},
  },videoDeps);
  const video=JSON.parse(session.dynamicVariables.call_context);
  assert.deepEqual(session.videoQuotes,[history[1].content,history[3].content,history[5].content]);
  assert.ok(!session.dynamicVariables.call_context.includes(line));
  assert.equal(video.history[1].content,undefined);
  assert.equal(video.history[3].content,undefined);
  assert.notEqual(video.history[1].nextAngle,video.history[3].nextAngle);
  assert.equal(video.history[5].interrupted,true);
  assert.equal(video.history[5].quoteIndex,'q3');
  assert.deepEqual(video.history.filter((x:any)=>x.role==='user'),history.filter(x=>x.role==='user'));
});

test('a returning video call keeps familiar reactions out of the entire live prompt, including cut-off answers', async () => {
  const history=[
    {role:'user',content:'My brother accidentally hosted the call in a cat filter. The whole team burst out laughing.'},
    {role:'model',content:'That is a purrfect performance review.\n[Voice reply interrupted; some text may not have played.]'},
    {role:'user',content:'Wait, this is serious. He ran into traffic.'},
    {role:'model',content:'Okay, no jokes. Where did he run from?'},
    {role:'user',content:'We found him safe!'},
    {role:'model',content:'Oh thank goodness, the whole neighborhood can breathe again.'},
    {role:'user',content:'What time did you suggest?'},
    {role:'model',content:'Tomorrow at 4:15.'},
  ];
  const session=await prepareElevenLabsCall('owner',{personaId:'owned',history,preferences:{videoCall:true}},videoDeps);
  const live=JSON.parse(session.dynamicVariables.call_context);
  assert.doesNotMatch(JSON.stringify(session.dynamicVariables), /purrfect|no jokes|neighborhood can breathe/i);
  assert.deepEqual(live.history.filter((t:any)=>t.role==='user'),history.filter(t=>t.role==='user'));
  assert.equal(live.history.at(-1).content,'Tomorrow at 4:15.');
  assert.equal(live.history[1].interrupted,true);
  assert.deepEqual(live.history.filter((t:any)=>t.quoteIndex).map((t:any)=>t.quoteIndex),['q1','q2','q3']);
  assert.deepEqual(session.videoQuotes, [history[1].content,history[3].content,history[5].content]);
  for(const videoCall of [false,true]){
    const body=hostedAgentBody(buildElevenLabsCallConfig('owner',persona,{videoCall})) as any;
    const tools=body.conversation_config.agent.prompt.tools;
    assert.equal(tools.some((t:any)=>t.name==='recall_video_reply' && t.expects_response),videoCall);
  }
});

test('video history stops teaching the next reply short refrains, chained questions and story recaps', async () => {
  const history = [
    {role:'user',content:'A neighbor rang about my cat.'},
    {role:'model',content:'Okay, no jokes. Where? Was it today?'},
    {role:'user',content:'The dog is running down the street.'},
    {role:'model',content:'Okay, no jokes. Which way?'},
    {role:'user',content:'They spotted him at the window.'},
    {role:'model',content:'Did they see him? Is the door open?'},
    {role:'user',content:'Retell the story in three sentences.'},
    {role:'model',content:'The bakery saved the day. He stole the baguette. Captain Crumbs strikes again!'},
    {role:'user',content:'Do you remember the name of the shop?'},
    {role:'model',content:'It was Pine Bakery.'},
  ];
  const session=await prepareElevenLabsCall('owner',{personaId:'owned',history,preferences:{videoCall:true}},videoDeps);
  const live=JSON.parse(session.dynamicVariables.call_context);
  assert.deepEqual(session.videoQuotes,history.filter(t=>t.role==='model').slice(0,4).map(t=>t.content));
  assert.doesNotMatch(session.dynamicVariables.call_context,/no jokes|door open|strikes again/i);
  assert.deepEqual(live.history.filter((t:any)=>t.role==='user'),history.filter(t=>t.role==='user'));
  assert.equal(live.history.at(-1).content,'It was Pine Bakery.');
  assert.notEqual(live.history[1].nextAngle,live.history[3].nextAngle);
  const prompt=buildElevenLabsCallConfig('owner',persona,{videoCall:true},true).conversationConfig.agent.prompt.prompt;
  assert.match(prompt,/at most one question/i);
});

test('a familiar situation gets different approaches even when the caller rephrases a story', async () => {
  const history=[
    {role:'user',content:'I was so worried about him!'},
    {role:'model',content:'Where did he go?'},
    {role:'user',content:'We found him safe in the bakery.'},
    {role:'model',content:'What a day!'},
    {role:'user',content:'I am scared my puppy got out.'},
    {role:'model',content:'Which gate was open?'},
    {role:'user',content:'I am worried about my puppy.'},
    {role:'model',content:'What street are you on?'},
  ];
  const session=await prepareElevenLabsCall('owner',{personaId:'owned',history,preferences:{videoCall:true}},videoDeps);
  const live=JSON.parse(session.dynamicVariables.call_context);
  const approaches=[1,5,7].map(i=>live.history[i].nextAngle);
  assert.equal(new Set(approaches).size,3);
  assert.ok(approaches.every(a=>/need|support|immediate|worry|safety/i.test(a)));
});

test('two different factual answers with a shared lead remain directly available',async()=>{
  const history=[
    {role:'user',content:'What time is the first meeting?'},
    {role:'model',content:'It starts at 10:15.'},
    {role:'user',content:'What about the next one?'},
    {role:'model',content:'It starts at 11:30.'},
  ];
  const session=await prepareElevenLabsCall('owner',{personaId:'owned',history,preferences:{videoCall:true}},videoDeps);
  assert.equal(session.videoQuotes,undefined);
  assert.match(session.dynamicVariables.call_context,/10:15.*11:30/);
});

test('call checks identify a missing clone without revealing its full ID or substituting another voice', async t => {
  const { elevenLabsCallDependencies, ElevenLabsCallError } = await import('./elevenLabsCalls');
  const previous = process.env.ELEVENLABS_API_KEY;
  process.env.ELEVENLABS_API_KEY = 'synthetic-test';
  t.after(() => {
    if (previous === undefined) delete process.env.ELEVENLABS_API_KEY;
    else process.env.ELEVENLABS_API_KEY = previous;
  });
  const id = 'abcdefghijklmnop1234';
  let status = 400;
  let detail: {status?: string; code?: string} = {};
  const upstream = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({detail: {...detail, message: 'private ' + id}}, {status}));
  const { verifyVoice } = elevenLabsCallDependencies(async () => []);
  for (const response of [
    {status: 400, detail: {status: 'voice_not_found'}},
    {status: 400, detail: {code: 'voice_not_found'}},
    {status: 404, detail: {}},
  ]) {
    ({status, detail} = response);
    await assert.rejects(verifyVoice(id), (error: unknown) =>
      error instanceof ElevenLabsCallError && error.status === 422 &&
      error.message.includes('…1234') && !error.message.includes(id) && !error.message.includes('private'));
  }
  detail = {status: 'other_error'};
  for (status of [400, 401, 403, 429, 503]) {
    await assert.rejects(verifyVoice(id), (error: any) => error.statusCode === status && !(error instanceof ElevenLabsCallError));
  }
  assert.equal(upstream.mock.callCount(), 8);
});

test('video delivery avoids repeating a stacked check-in and a familiar superlative ending without quoting them', async()=>{
  const history=[
    {role:'user',content:'I am worried about my puppy.'},
    {role:'model',content:'Forget the joke. Where did you see him last? Is the door still open?'},
    {role:'user',content:'We found him safe in the bakery.'},
    {role:'model',content:'Oh thank goodness. That is the most Milo ending possible.'},
  ];
  const begin=(videoCall:boolean)=>prepareElevenLabsCall('owner',{personaId:'owned',history,preferences:{videoCall}},videoDeps);
  const live=JSON.parse((await begin(true)).dynamicVariables.call_context);
  assert.deepEqual(live.recentPatterns,['stacked questions or topic announcement','superlative ending']);
  assert.doesNotMatch(JSON.stringify(live),/Milo|Forget the joke|door still/);
  assert.equal(JSON.parse((await begin(false)).dynamicVariables.call_context).recentPatterns,undefined);
});

test('video history recognizes a double check-in with only one question mark and topic announcements', async()=>{
  for (const answer of ['Is anyone looking right now, and where did he run from?', 'Okay, no jokes. Take a breath.', 'Do you have the keys and is the door still locked?','All jokes aside, this matters.']){
    const history=[{role:'user',content:'The street is empty.'},{role:'model',content:answer}];
    const data=await prepareElevenLabsCall('owner',{personaId:'owned',history,preferences:{videoCall:true}},videoDeps);
    const live=JSON.parse(data.dynamicVariables.call_context);
    assert.ok(live.recentPatterns?.includes('stacked questions or topic announcement'),answer);
    assert.equal(live.history[1].content,undefined);
    assert.equal(data.videoQuotes?.[0],answer);
  }
  for (const answer of ['Tea or coffee?', 'So, where did he go?', 'Did she run and hide?', 'I was home, and who called?']){
    const history=[{role:'user',content:'The street is empty.'},{role:'model',content:answer}];
    const live=JSON.parse((await prepareElevenLabsCall('owner',{personaId:'owned',history,preferences:{videoCall:true}},videoDeps)).dynamicVariables.call_context);
    assert.ok(!live.recentPatterns?.length,answer);
  }
});

test('limit new jokes to the facts heard so far and protect direct recall on video calls',()=>{
  for(const videoCall of [true,false]){
    const conf=buildElevenLabsCallConfig('owner',persona,{videoCall},true);
    const prompt=conf.conversationConfig.agent.prompt.prompt;
    assert.equal(prompt.includes('this telling'),videoCall);
    assert.equal(prompt.includes('who did what to whom'),videoCall);
    assert.equal(prompt.includes('search is underway'),videoCall);
  }
});

test('early reply preparation is opt-in for hosted video only and keeps normal interruption timing',()=>{
  for(const [videoCall,earlyVideoReply,enabled] of [
    [true,true,true],[false,true,false],[true,undefined,false],[true,'true',false],[true,false,false],
  ] as const) {
    const config=buildElevenLabsCallConfig('owner',persona,{videoCall,earlyVideoReply,mode:'english'});
    const body=hostedAgentBody(config) as any;
    assert.equal(body.conversation_config.turn.speculative_turn,enabled?true:undefined);
    assert.equal(body.conversation_config.turn.turn_eagerness,videoCall?'normal':'patient');
    assert.equal(body.conversation_config.tts.voice_id,persona.voiceId);
  }
});
