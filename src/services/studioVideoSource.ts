// Leave room under the default hosted JSON body limit for settings and other fields.
const MAX_INLINE_STUDIO_VIDEO_CHARS = 3_500_000;

export async function prepareStudioVideoSource(
  source: string,
  persist: (values: string[]) => Promise<string[]>,
): Promise<string> {
  if (source.length <= MAX_INLINE_STUDIO_VIDEO_CHARS || !/^data:video\//i.test(source)) return source;
  const [signedUrl] = await persist([source]);
  if (!signedUrl || !/^https?:\/\//i.test(signedUrl)) throw new Error('Could not securely prepare the video. Try uploading it again.');
  return signedUrl;
}
