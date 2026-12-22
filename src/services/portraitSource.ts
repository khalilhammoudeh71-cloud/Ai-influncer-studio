export async function portraitSource(
  candidates: (string | undefined | null)[],
  resolve: (source:string) => Promise<string>
) {
  for (const value of new Set(candidates)) {
    if (!value) continue;
    try {
      const source = await resolve(value.trim());
      if (/^(https:\/\/\S+|data:image\/(jpeg|png|webp|jpg);base64,[A-Za-z0-9+/]+=*)$/i.test(source)) return source;
    } catch {
      // A missing main portrait can still have a usable saved avatar.
    }
  }
  throw new Error('Could not open a saved portrait. Upload that photo or reselect the persona.');
}
