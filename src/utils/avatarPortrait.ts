// Signed workspace URLs rotate during sync. Match the owned object, not its token.
export function portraitKey(value: string) {
  if (!value.includes('/storage/v1/object/sign/workspace-media/')) return value;
  return value.split('?')[0];
}

export function currentPortrait(images: string[], choice: string) {
  if (!choice) return images[0] || '';
  return images.find(image => portraitKey(image) === portraitKey(choice)) || '';
}
