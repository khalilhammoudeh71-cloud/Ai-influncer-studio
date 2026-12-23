export const faceEdit = 'Image one is the target photograph. Image two is the face donor. Edit only the facial region of the main person in image one, even if small. Replace the entire visible facial identity with the donor’s facial proportions, eyes, nose, lips, jaw and facial hair. Match the target pose, light and skin transitions. Preserve the original scalp hair, clothing, body, hands, framing and background exactly. No other changes. Return the complete original composition.';

export const shotDirections = [
  'Very wide establishing photograph. Show the surroundings prominently. The whole person takes up at most one quarter of the frame height, positioned on the left third.',
  'Full-length walking photograph. Fill 85% of frame height from head to shoes. Freeze a clear mid-stride step, both feet visible.',
  'Waist-up portrait. Crop at the belt, hands relaxed.',
  'Tight portrait. Face fills most of the frame. Crop at shoulders.',
  'Over the shoulder from behind the subject looking into the scene. Show the back of their shoulder in the foreground. No extra observer.',
  'Candid side profile at ninety degrees to the camera, looking ahead.',
  'Ground-level camera by the shoes pointing sharply upward. Show sky above the subject.',
  'Overhead camera looking steeply down from directly above the person. Ground fills the background.',
  'Extreme close-up of a specified accessory being worn, prioritizing a wristwatch if present. Otherwise focus on one visible garment detail. Fill the frame with that detail. Exclude the face and full body.',
];

export function shootPrompt(brief:string, index:number) {
  return [brief, 'Change camera position and crop for this shot. Preserve wardrobe and location. Framing takes priority over the general action.', shotDirections[index]].join(' ');
}

export function productPhoto(name:string, detail:string, presenter:boolean) {
  return [
    presenter ? 'Show the presenter from image one holding the product from image two.' :
      'The uploaded image is the product. Photograph the product alone, without people or hands. Place it directly on the requested surface with a realistic contact shadow.',
    name, detail,
    'Preserve the product shape, proportions, cap, materials, colors, logos and lettering exactly. Leave blank surfaces blank. No added text.',
  ].filter(Boolean).join(' ');
}

export const focusedFaceEdit = faceEdit + ' Keep the exact position and scale of the head in this close crop. Reproduce the donor’s actual jaw width, cheekbones, chin shape, brow spacing, skin texture and any beard coverage. Do not slim, beautify or reshape the donor to fit the original face.';

export const batchFaceEdit = 'Use image 2 as the ONLY source of facial identity. Rephotograph this exact person in image 1. First match the donor’s facial geometry, brow shape and spacing, eyelids, iris color, nose bridge and tip, lip outline, and chin. Preserve distinctive skin detail, freckles and moles. Do not retain the original subject’s facial features. Adapt only the expression, head angle and lighting to the scene. Keep the donor recognizable when smiling or looking away. No beautification or retouching. Replace only the face, keeping image 1’s hairstyle, ears, earrings and background. Preserve exact placement, scale, crop and alignment of the head in image 1.';

export const batchSheetEdit = batchFaceEdit + ' Image 2 is a reference sheet of the SAME donor. Use the left portrait as the anchor and the remaining views to resolve details. Reconstruct the donor’s own expression in the pose of image 1. When smiling, keep the donor’s characteristic eye spacing, nose base, cheek contours, lip thickness and jaw, allowing natural smile lines. Return one square photograph only.';

export const guidedBatchEdit = batchSheetEdit + ' The soft area in image 1 marks where to recreate the sharp, detailed face from image 2. Preserve expression and head pose.';
