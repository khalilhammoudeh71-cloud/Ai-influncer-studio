import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import type { Response } from 'express';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { voiceAccount, VoiceLifecycleError } from './personaVoiceLifecycle';
import type { AuthenticatedRequest } from './auth';
import { dubCodes, dubModel, type DubInput, type DubStatus, type DubTrack } from '../shared/dubbing';

type Store = {
  get(owner:string,key:string):Promise<any>;
  put(owner:string,key:string,value:unknown):Promise<void>;
  claim(owner:string,key:string,value:unknown):Promise<boolean>;
  signedAudio(path:string):Promise<string>;
};
type Project = {account:string; audio:string; source:string; model:string; preserve:boolean;
  first:string; reference:string; projectId?:string; error?:string};
const providerId = (v:unknown):v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v);
const fail = (message:string,status=400):never => {throw new VoiceLifecycleError(message,status);};
const unknown = 'Submission unconfirmed. Check status before starting a new project to avoid paying twice.';
function projectKey(id:string) {
  if (!/^[a-f0-9-]{36}$/i.test(id)) fail('Invalid dubbing operation.');
  return 'dub:'+id;
}

export class VoiceDubbing {
  constructor(private store:Store,private transport:typeof fetch=fetch) {}

  private async request(key:string,path:string,body?:FormData | object) {
    if (!key) fail('Connect ElevenLabs in Settings to start dubbing.',503);
    const form = body instanceof FormData;
    const res = await this.transport('https://api.elevenlabs.io/v1/dubbing/project'+path,{
      method:body?'POST':'GET',
      headers:{'xi-api-key':key,...(body && !form ? {'Content-Type':'application/json'}:{})},
      body:form ? body : body ? JSON.stringify(body) : undefined,
      redirect:'error',signal:AbortSignal.timeout(body ? 40000 : 14000),
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) fail('Check the ElevenLabs API key and its dubbing permissions.',403);
      if (res.status === 429) fail('ElevenLabs is busy or has reached its usage limit. Check your account before trying again.',429);
      if (res.status === 402) fail('ElevenLabs needs more credits for this dub.',402);
      if (res.status === 404) fail('This dubbing project or track is unavailable.',404);
      if (res.status === 400 || res.status === 422) fail('ElevenLabs rejected this language or recording. Check the source language and file.',422);
      fail(body ? unknown : 'ElevenLabs status is temporarily unavailable.',503);
    }
    return await res.json() as any;
  }

  private async owned(owner:string,key:string,id:string):Promise<Project> {
    const entry:Project = await this.store.get(owner,projectKey(id));
    if (!entry || entry.account !== voiceAccount(key)) fail('Dubbing project not found for this account.',404);
    if (entry.error) fail(entry.error,409);
    if (!entry.projectId) {
      // Reconcile a lost create response against the provider without another
      // paid request. The reference is generated on the server per claim.
      const page = await this.request(key,'?page_size=100').catch(()=>fail(unknown,409));
      const match = page.projects?.find((item:any)=>item.reference===entry.reference);
      if (!providerId(match?.project_id)) fail(unknown,409);
      entry.projectId = match.project_id;
      await this.store.put(owner,projectKey(id),entry);
    }
    return entry;
  }

  async submit(owner:string,key:string,input:DubInput) {
    if (!key) fail('Connect ElevenLabs in Settings to start dubbing.',503);
    if (input?.authorized !== true || typeof input.preserve !== 'boolean') fail('Confirm permission to dub the recording.');
    const {id,source,target,preserve,audio} = input;
    const k = projectKey(id);
    const prefix = 'supabase-media://'+owner+'/audio/';
    if (typeof audio !== 'string' || !audio.startsWith(prefix) || !/^[0-9a-f]{64}\.mp3$/.test(audio.slice(prefix.length)))
      fail('Choose an audio file from your own workspace.');
    if (!dubCodes.includes(target) || (source !== 'auto' && (!dubCodes.includes(source) || source.includes('-'))) || source===target)
      fail('Choose a different supported target language.');
    const entry:Project = {account:voiceAccount(key),audio,source,preserve,model:dubModel(target),first:target,reference:randomUUID()};
    // A durable claim is written before every billable request. A browser
    // retry or a second tab can check status without repeating a charge.
    if (!await this.store.get(owner,k)) {
      const url = await this.store.signedAudio(audio.slice('supabase-media://'.length));
      if (await this.store.claim(owner,k,entry)) {
        const form = new FormData();
        form.append('source_url',url);
        form.append('reference',entry.reference);
        form.append('model_id',entry.model);
        if (source !== 'auto') form.append('source_language',source);
        form.append('disable_voice_cloning',String(!preserve));
        form.append('target_language',target);
        try {
          const result = await this.request(key,'',form);
          if (!providerId(result.project_id)) fail(unknown,503);
          await this.store.put(owner,k,{...entry,projectId:result.project_id});
          return {accepted:true};
        } catch (e) {
          if (e instanceof VoiceLifecycleError && e.statusCode < 500)
            await this.store.put(owner,k,{...entry,error:e.message});
          throw e;
        }
      }
    }
    const project = await this.owned(owner,key,id);
    if (project.audio!==audio || project.source!==source || project.preserve!==preserve || project.model!==entry.model)
      fail('This dubbing project uses different settings.',409);
    if (project.first===target) return {accepted:true};
    const claim = k+':'+target;
    if (!await this.store.claim(owner,claim,{pending:true})) {
      const previous = await this.store.get(owner,claim);
      if (!previous?.accepted) fail(previous?.error || unknown,409);
      return {accepted:true};
    }
    try {
      const result = await this.request(key,'/'+project.projectId+'/language',{target_language:target});
      if (!providerId(result.language_id)) fail(unknown,503);
      await this.store.put(owner,claim,{accepted:true});
      return {accepted:true};
    } catch (e) {
      if (e instanceof VoiceLifecycleError && e.statusCode < 500) await this.store.put(owner,claim,{error:e.message});
      throw e;
    }
  }

  async status(owner:string,key:string,id:string):Promise<DubStatus> {
    const project = await this.owned(owner,key,id);
    const base = '/'+project.projectId;
    const info = await this.request(key,base);
    const tracks:DubTrack[] = [];
    let cursor = '';
    const seen = new Set<string>();
    do {
      const page = await this.request(key,base+'/language?page_size=100'+(cursor ? '&cursor='+encodeURIComponent(cursor) : ''));
      for (const lang of page.languages) {
        if (!providerId(lang.language_id) || !dubCodes.includes(lang.target_language)) continue;
        tracks.push({id:lang.language_id,code:lang.target_language,status:lang.status,
          audio:!!lang.outputs?.lossless_audio,captions:!!lang.outputs?.subtitles});
      }
      cursor = page.next_cursor;
      if (cursor && seen.has(cursor)) fail('Could not load all languages. Refresh the status.',503);
      seen.add(cursor);
    } while (cursor);
    return {status:info.status,tracks};
  }

  async output(owner:string,key:string,id:string,track:string,kind:string) {
    const project = await this.owned(owner,key,id);
    if (!providerId(track) || !['audio','captions'].includes(kind)) fail('Invalid download.');
    // Resolve a fresh URL at download time. Provider links expire and may lack CORS.
    const lang = await this.request(key,'/'+project.projectId+'/language/'+track);
    if (lang.project_id!==project.projectId || lang.language_id!==track) fail('Track does not belong to this project.',404);
    const raw = kind==='audio' ? lang.outputs?.lossless_audio : lang.outputs?.subtitles;
    if (!raw) fail('This output is not ready yet.',409);
    const url = new URL(raw);
    if (url.protocol!=='https:' || url.username || url.password || url.port ||
        !/^(?:[a-z0-9-]+\.)*(?:storage\.googleapis\.com|elevenlabs\.io)$/.test(url.hostname))
      fail('Unexpected dubbing download location.',502);
    const res = await this.transport(url,{redirect:'error',signal:AbortSignal.timeout(120000)});
    if (!res.ok || !res.body) fail('The output could not be downloaded. Refresh the status and try again.',502);
    return res;
  }
}

export function createDubbingRouter(service:VoiceDubbing,apiKey:()=>string) {
  const router = Router();
  router.use((req:AuthenticatedRequest,res,next)=>{
    res.setHeader('Cache-Control','private, no-store');
    if (!req.user?.id) return res.status(401).json({error:'Sign in to use Dubbing.'});
    next();
  });
  function error(res:Response,e:unknown,post=false) {
    if (res.headersSent) {res.destroy();return;}
    if (e instanceof VoiceLifecycleError) {res.status(e.statusCode).json({error:e.message});return;}
    res.status(503).json({error:post ? unknown : 'Dubbing is temporarily unavailable. Check your project again.'});
  }
  router.post('/',async(req:AuthenticatedRequest,res)=>{
    try {res.json(await service.submit(req.user.id,apiKey(),req.body));} catch(e) {error(res,e,true);}
  });
  router.get('/:id',async(req:AuthenticatedRequest,res)=>{
    try {res.json(await service.status(req.user.id,apiKey(),String(req.params.id)));} catch(e) {error(res,e);}
  });
  router.get('/:id/:track/:kind',async(req:AuthenticatedRequest,res)=>{
    try {
      const {id,track,kind} = req.params;
      const file = await service.output(req.user.id,apiKey(),String(id),String(track),String(kind));
      res.setHeader('Content-Type',kind==='captions'?'text/vtt':'application/octet-stream');
      res.setHeader('X-Content-Type-Options','nosniff');
      await pipeline(Readable.fromWeb(file.body! as any),res);
    } catch(e) {error(res,e);}
  });
  return router;
}
