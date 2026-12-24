const preserve = 'Edit the original photograph in place. Preserve the canvas, any gray padding, crop, head size, pose and exact position of the eyes. Keep the original face pixels including the smile, teeth, skin texture, eyes, nose and jaw. No face retouching, age change, reframing or zoom.';

export function eraDirection(era:{name:string;label:string;desc:string}){
  return [preserve, `Treat the entire head from forehead through chin as an immutable cutout. Retain the exact original photograph inside this region, including the original lighting and color. Restyle only the visible clothing, accessories outside the face and background for ${era.name} (${era.label}). ${era.desc}.`,
    'Keep the hairline and all facial features unobstructed. Match the existing light. Use period fabrics and a simple empty studio backdrop. Apply vintage tones, grain and other effects exclusively to the backdrop and fabric. Keep the face in clean natural color, free of grain and makeup. One person only.'].join(' ');
}

export function outfitDirection(worn:boolean,description:string){
  return [preserve,'Change only the clothing visible in image 1. Keep its hair, hands, skin, lighting and background untouched.',
    'Image 2 is only a wardrobe reference. Copy its garment design, colors, fastenings, textures and layering.',
    worn ? 'Ignore the other model, their face, pose, proportions and surroundings.' : 'Ignore the hanger, mannequin and product backdrop.',
    'Fit the outfit within the existing crop. Do not extend the body to show the rest of the outfit.',description.trim()].join(' ').trim();
}
