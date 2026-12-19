export const providers = {google:'Google',apple:'Apple'} as const;
export type LoginProvider = keyof typeof providers;

export function authAvailability(settings:unknown) {
  const external=(settings as {external?:Record<string,unknown>} | null)?.external;
  if(typeof external?.google!=='boolean'||typeof external.apple!=='boolean')throw Error('Unable to check sign-in methods.');
  return {google:external.google,apple:external.apple};
}
export function socialError(code?:string) {
  switch(code) {
    case 'manual_linking_disabled': return 'Account linking is off in Supabase. Keep using your existing login until it’s enabled.';
    case 'identity_already_exists':
    case 'email_exists': return 'That login belongs to another Studio account. Your workspace hasn’t changed.';
    case 'access_denied': return 'Sign-in canceled. You can try again.';
    case 'provider_disabled': return 'This sign-in method is unavailable.';
    default: return 'Couldn’t complete sign-in. Try again or use your email.';
  }
}
