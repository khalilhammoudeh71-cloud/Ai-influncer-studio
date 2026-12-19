export const cloneOnlyKey = (id: string) => 'clone-only:' + id;
export function allowsCall(locked: boolean, provider: string, verifiedClone = false) {
  return (provider === 'elevenlabs' && verifiedClone) || !locked || provider === 'grok' || provider === 'qwen';
}
