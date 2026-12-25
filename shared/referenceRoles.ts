export const locationPrompt = (destination:string) =>
  'Place this person in '+destination+'. Replace the setting only. Preserve facial geometry, hair, pose, hand position and clothing exactly. Match light direction, edge light, perspective, shadows and color temperature to the destination. Preserve the original crop and subject size.';

const directions = {
  'group': 'Each reference is a DIFFERENT person. Follow the assigned positions from the viewer’s perspective. Never merge identities or reuse a face. For a portrait, use a close camera crop from just above the heads to the upper chest. Fill the width with faces, keep each face at least one third of the frame height and keep heads upright. When the requested framing allows, show the setting through softly focused background details only.',
  'scene': 'Image 1 supplies identity and clothing only. Image 2 is the fixed camera view and set. Produce one photograph in that set.',
  'location': 'Use image 1 as the foreground and framing reference. Keep the same aspect ratio, viewpoint and subject position.',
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
