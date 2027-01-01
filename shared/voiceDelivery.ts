import { normalizeLanguage } from './personaLanguage';
import { personalityDelivery, type PersonalitySettings } from './personality';

/** Provider-specific delivery. The stored speaker binding is never changed here. */
export type VoiceEmotion = 'neutral' | 'comforting' | 'excited' | 'playful' | 'amused' | 'warm' | 'surprised' | 'curious' | 'serious';
export const DEFAULT_SPEECH_MODEL = 'eleven_turbo_v2_5';
export type DeliveryPersona = {studioConversation?:boolean;callPreferences?:import('./voiceCallPreferences').CallPreferences;voiceStability?:number;voiceLikeness?:number;voiceStyleExaggeration?:number;voiceSpeakingSpeed?:number;elevenLabsSpeakerBoost?:boolean;personalityTraits?:unknown;personalitySettings?:PersonalitySettings};
const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n));
const finite=(n:unknown,fallback:number)=>typeof n==='number'&&Number.isFinite(n)?n:fallback;
export function inferVoiceEmotion(text:string):VoiceEmotion {
 const arabic = text.replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا');
 if (/(?:^|[^\p{L}])(?:سلامتك|(?:خد|خذ|خدي) وقتك|انا معك|ولا يهمك)(?!\p{L})/u.test(arabic)) return 'comforting';
 if (/(?:^|[^\p{L}])(?:مبروك|يا سلام|الف مبروك)(?!\p{L})/u.test(arabic)) return 'excited';
 if (/(?:^|[^\p{L}])(?:مسكتك|عم بمزح|بمزح معك)(?!\p{L})/u.test(arabic)) return 'playful';
 if(/\b(?:i(?:’|'| a)?m here|one step at a time|take your time|sorry|overwhelmed|don.t have to)\b/i.test(text))return 'comforting';
 if(/\b(?:you did it|wonderful news|congratulations|so excited|can.t wait)\b/i.test(text))return 'excited';
 if(/\b(?:your secret|teasing|playful|caught you|look at you)\b/i.test(text))return 'playful';
 return 'neutral';
}
export function buildVoiceDelivery(provider:string,model:string,text:string,persona:DeliveryPersona={},overrides?:Record<string,number|undefined>,emotion?:VoiceEmotion,videoBeat?:'opening'|'continuation') {
 if(['eleven_v3','eleven_flash_v2_5','eleven_turbo_v2_5','eleven_multilingual_v2'].includes(provider))provider='elevenlabs';
 const video=videoBeat==='opening'||videoBeat==='continuation';
 const requested=emotion&&['neutral','comforting','excited','playful','amused','warm','surprised','curious','serious'].includes(emotion)?emotion:inferVoiceEmotion(text);
 // Only the opening gets the full reaction. Never repeat a laugh across queued sentences.
 const mood = video && persona.callPreferences?.expression==='Calm' ? 'neutral'
   : videoBeat==='continuation' && ['amused','excited','playful'].includes(requested) ? 'warm'
   : videoBeat==='continuation' && requested==='surprised' ? 'curious' : requested;
 const offsets={neutral:[0,0,0],comforting:[-.07,-.04,.08],excited:[.04,-.12,.16],playful:[.02,-.09,.12],
  warm:[-.02,-.04,.06],amused:[.03,-.12,.14],surprised:[.02,-.1,.12],curious:[-.01,-.06,.08],serious:[-.04,.04,0]}[mood];
 // The opt-in personality adjustments are relative to the caller's saved or
 // preview controls, so toggling them off restores that base exactly.
 const personality=personalityDelivery(persona);
 const speedOffset=(personality.speed ?? 1)-1;
 const stabilityOffset=(personality.stability ?? .5)-.5;
 const styleOffset=(personality.style ?? .3)-.3;
 const settings:Record<string,number|boolean>={
  stability:clamp(finite(overrides?.stability,finite(persona.voiceStability,50)/100)+stabilityOffset+offsets[1],0,1),
  similarity_boost:clamp(finite(overrides?.similarity_boost,finite(persona.voiceLikeness,88)/100),0,1),
  style:clamp(finite(overrides?.style,finite(persona.voiceStyleExaggeration,0)/100)+styleOffset+offsets[2],0,1),
  speed:clamp(finite(overrides?.speed,finite(persona.voiceSpeakingSpeed,1))+speedOffset+offsets[0],.7,1.2),use_speaker_boost:persona.elevenLabsSpeakerBoost !== false,
 };
 const unsupported:string[]=[];
 const americanCall=provider==='elevenlabs' && model==='eleven_v3_conversational' &&
  persona.studioConversation===true && persona.callPreferences?.mode==='english' &&
  persona.callPreferences.englishAccent==='american' && !persona.callPreferences.allowLanguageSwitching;
 if(provider==='elevenlabs'&&model.startsWith('eleven_v3')) {
  const steady=model==='eleven_v3_conversational' && persona.studioConversation===true;
  if(steady || video){
   // Keep the spoken words, removing performance cues supplied by the reply model.
   text=text.replace(/\[(?:[^\]\n]{0,50}accent|whisper(?:s|ing)?|soft(?:ly)?|warm(?:ly)?|laughs?|chuckles?|excited|curious|surprised|serious|reassuring|mischievously|sighs?|quickly|slowly|high pitch|low pitch)\]\s*/gi,'').trim();
   if(steady)settings.style=0;
  }
  settings.stability=Math.round(Number(settings.stability)*2)/2;
  // v3 uses performance directions; never forward the numeric speed control.
  const pace=Number(settings.speed);delete settings.speed;unsupported.push('numeric speed (v3 uses delivery tags)');
  const tag={neutral:'',comforting:'[reassuring]',excited:'[excited]',playful:'[mischievously]',
    warm:'[warmly]',amused:videoBeat==='opening'?'[chuckles]':'[amused]',surprised:'[surprised]',curious:'[curious]',serious:'[serious]'}[mood];
  const pacing=videoBeat==='opening' && mood==='comforting' ? '[slowly]' : steady?'':pace<.97?'[slowly]':pace>1.03?'[quickly]':'';
  const language = normalizeLanguage(persona);
  const accents = {'jordanian-syrian':'Jordanian Syrian',jordanian:'Jordanian',syrian:'Syrian',lebanese:'Lebanese',palestinian:'Palestinian',egyptian:'Egyptian',gulf:'Saudi',msa:''};
  const fixedEnglish=steady && persona.callPreferences?.mode==='english' && !persona.callPreferences.allowLanguageSwitching;
  const accent = americanCall ? '[General American accent]' : !fixedEnglish && /[\u0600-\u06ff]/.test(text) && accents[language.dialect]
    ? `[strong ${accents[language.dialect]} accent]` : persona.callPreferences?.englishAccent&&persona.callPreferences.englishAccent!=='natural'?`[strong ${persona.callPreferences.englishAccent} accent]`:'';
  text=[accent,tag,pacing,text].filter(Boolean).join(' ');
 }
 if(provider !== 'elevenlabs') {
  const supported = provider === 'chatterbox' ? ['style'] : ['openai','openai:tts','heygen','omnivoice','wavespeed:omnivoice'].includes(provider) ? ['speed'] : [];
  for(const key of Object.keys(settings)) if(!supported.includes(key)) { delete settings[key]; if(key !== 'use_speaker_boost') unsupported.push(key); }
 }
 // Other providers receive only fields supported by their adapter. No cross-provider emotion tags.
 // A seed is a best-effort repeatability hint, not a guarantee across different texts.
 return {text, ...(americanCall ? {generation:{seed:83941,language_code:'en'}} : {}),settings:settings as {stability:number;similarity_boost:number;style:number;speed?:number;use_speaker_boost:boolean},emotion:mood,unsupported};
}
