// Signed workspace URLs rotate during sync. Match the owned object, not its token.
export function portraitKey(value: string) {
  const marker = '/storage/v1/object/sign/workspace-media/';
  if (!value.startsWith('http') || !value.includes(marker)) return value;
  try {
    const { pathname } = new URL(value);
    if (pathname.startsWith(marker)) return 'supabase-media://' + decodeURIComponent(pathname.slice(marker.length));
  } catch { /* Keep unrecognized URLs distinct. */ }
  return value;
}

export function portraitOptions(sources: (string | null | undefined)[]) {
  const options = new Map<string, string>();
  for (const source of sources) {
    if (!source) continue;
    const key = portraitKey(source);
    const existing = options.get(key);
    if (!existing || existing.startsWith('supabase-media://')) options.set(key, source);
  }
  return [...options.values()];
}

export function currentPortrait(images: string[], choice: string) {
  if (!choice) return images[0] || '';
  return images.find(image => portraitKey(image) === portraitKey(choice)) || '';
}
