export const termsVersion='2026-12-20-draft-1';

export function signupProfile(form:FormData){
  const name=String(form.get('displayName')??'').trim();
  const age=String(form.get('age')??'').trim();
  if(!name||name.length>80)throw Error('Enter a name of up to 80 characters.');
  if(!/^\d{1,3}$/.test(age)||Number(age)<18||Number(age)>120)
    throw Error('Enter your age in years. You must be at least 18 to join.');
  if(form.get('terms')!=='on')throw Error('Please review and accept the Terms of Service.');
  const code=String(form.get('promotionalCode')??'').trim();
  if(code.length>64)throw Error('Use a promotional code of up to 64 characters.');
  return {...(code?{promotional_code:code}:{}),display_name:name,age_at_signup:Number(age),terms_version:termsVersion,terms_accepted_at:new Date().toISOString()};
}

export function needsSignupProfile(user:{created_at:string;user_metadata?:Record<string,unknown>}){
  // Keep accounts created before the registration change on their existing flow.
  if(Date.parse(user.created_at)<Date.parse('2026-12-20T00:00:00Z'))return false;
  const m=user.user_metadata;
  return !(typeof m?.display_name==='string' && m.display_name.trim() &&
    typeof m.age_at_signup==='number' && Number.isInteger(m.age_at_signup) &&
    m.age_at_signup>=18 && m.age_at_signup<=120 && m.terms_version===termsVersion &&
    typeof m.terms_accepted_at==='string' && Number.isFinite(Date.parse(m.terms_accepted_at)));
}
