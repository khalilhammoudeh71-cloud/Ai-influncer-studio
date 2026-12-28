export type VeniceSpeechModel = {id:string; name:string; voices:string[]; description:string};

// Keep a speaker paired with its own model, including across call turns.
export function veniceSelection(model:string, voice:string) {
  return 'venice:' + encodeURIComponent(model) + ':' + encodeURIComponent(voice);
}
export function parseVeniceSelection(value:string) {
  const parts=value.split(':');
  if(parts.length!==3 || parts[0]!=='venice') return;
  try {
    return {model:decodeURIComponent(parts[1]),voice:decodeURIComponent(parts[2])};
  } catch { return; }
}
