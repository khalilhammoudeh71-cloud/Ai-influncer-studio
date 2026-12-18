export const cloneOnlyKey = (id: string) => 'clone-only:' + id;
export function allowsCall(locked: boolean, provider: string) {
  return !locked || provider === 'grok' || provider === 'qwen';
}
