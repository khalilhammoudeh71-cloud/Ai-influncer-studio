// BCP-47 targets for the Projects API. Use the newer model whenever both
// models accept a target. Filipino and Tagalog share a single picker entry.
// https://elevenlabs.io/docs/help-center/product/dubbing/which-languages-are-supported-in-dubbing
const current = 'af ak sq am ar hy as az eu be bs bg my yue ca ceb zh hr cs da dgo nl en et fil fi fr gl ka de el gu ha he hi hu is id it ja jv kn kk ki rw rn ko ky lv lt lg mk ms ml cmn mr mn ne no fa pl pt pa ro ru nso st sd sk sl es su sw ss sv tg ta te th bo ts tn tr uk ur ug uz ve vi war cy wo yo zu'.split(' ');
const additional = new Set('ast bn ny ga ln lb mt mi oc or ps sr so'.split(' '));
const dialects = 'ar-EG zh-TW en-AU en-CA en-GB en-US fr-CA fr-FR pt-BR pt-PT es-AR es-CL es-ES es-MX'.split(' ');
export const dubCodes = [...current,...additional,...dialects];
export const dubModel = (code:string) => additional.has(code) ? 'dubbing_v1' : 'dubbing_v2.5';
export const languageCount = current.length+additional.size;
export const dialectCount = dialects.length;

const display = new Intl.DisplayNames(['en'],{type:'language'});
const aliases:Record<string,string> = {
  bo:'Tibetan',ss:'Swati',ve:'Venda',ki:'Kikuyu',bn:'Bengali',lg:'Luganda',cmn:'Mandarin Chinese',zh:'Chinese',yue:'Cantonese',fil:'Filipino (Tagalog)',dgo:'Dogri',
  nso:'Sepedi (Northern Sotho)', st:'Sesotho',ny:'Chichewa',rn:'Kirundi',war:'Waray',sw:'Swahili',
  'ar-EG':'Arabic (Egypt)', 'zh-TW':'Chinese (Taiwan)', 'en-US':'English (US)', 'en-GB':'English (UK)',
  'en-AU':'English (Australia)', 'en-CA':'English (Canada)', 'fr-CA':'French (Canada)', 'fr-FR':'French (France)',
  'pt-BR':'Portuguese (Brazil)', 'pt-PT':'Portuguese (Portugal)', 'es-ES':'Spanish (Spain)',
  'es-AR':'Spanish (Argentina)', 'es-CL':'Spanish (Chile)', 'es-MX':'Spanish (Mexico)',
};
export const languageName = (code:string) => aliases[code] ?? display.of(code) ?? code;
export const languageOptions = [...dubCodes].sort((a,b)=>languageName(a).localeCompare(languageName(b),'en'));

export type DubInput = {
  id:string; audio:string; source:string; preserve:boolean; authorized:boolean; target:string;
};
export type DubTrack = {
  code:string; id:string; status:string; audio:boolean; captions:boolean;
};
export type DubStatus = {status:string; tracks:DubTrack[]};


const fold = (text:string) => text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'');
const terms = new Map<string,string>();
export function matchesLanguage(code:string,query:string) {
  if (!terms.has(code)) {
    const native = new Intl.DisplayNames([code],{type:'language'}).of(code);
    terms.set(code,fold([code,languageName(code),native,display.of(code)].join(' ')));
  }
  return terms.get(code)!.includes(fold(query.trim()));
}
