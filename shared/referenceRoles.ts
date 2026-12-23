const directions = {
  'face-only': 'Image 1 is the scene to keep. Image 2 is a DIFFERENT person and supplies only the replacement face. Never average the two identities. Preserve facial proportions and beard density from image 2.',
  'product-only': 'The sole reference is merchandise. Reproduce the exact object. No model, presenter, hands or added props.',
  'product-presenter': 'Image 1 supplies the person. Image 2 is only the product. Never treat the merchandise as another person.',
  'shoot': 'Image 1 is the identity reference. Follow the shot framing exactly. If supplied, image 2 guides styling or scenery only. Do not duplicate its camera position.',
};
export type ReferenceRole = keyof typeof directions;
export function rolePrompt(role: unknown, prompt: string) {
  if (typeof role !== 'string' || !Object.prototype.hasOwnProperty.call(directions, role)) return;
  return directions[role as ReferenceRole] + ' ' + prompt;
}
