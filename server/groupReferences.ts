type Participant = {name:string; visualStyle?:string; image?:string; avatar?:string};

export function groupReferences(people:Participant[]) {
  if (!Array.isArray(people) || people.length < 2 || people.length > 3) return null;
  const images = people.map(p=>p?.image || p?.avatar || '');
  if (!images.every(url=>typeof url==='string' && /^(https:\/\/\S+|data:image\/(jpeg|png|webp|jpg);base64,[A-Za-z0-9+/]+=*)$/i.test(url))) return null;
  const positions = people.length===3 ? ['left','center','right'] : ['left','right'];
  const subjects = people.map((p,i)=>`Reference ${i+1} on the ${positions[i]}: ${[p.name,p.visualStyle].filter(Boolean).join(' ')}`).join('. ');
  return {images, prompt:`Photorealistic editorial group photo of exactly ${images.length} distinct people. Preserve each person's identity from their own reference. ${subjects}. Unless the concept requires a different pose, use a tight shoulder-to-shoulder portrait with both eyes of every person visible, facing the camera. Use each original face as a fixed photographic element. Retain its exact head tilt, gaze, expression, smile, teeth visibility, hairline, eye shape, nose, mouth and jaw. Build the wardrobe and scene around those faces. Keep hands away from faces. Preserve natural skin texture. Keep faces large, unobstructed and equally sharp. No other people or reflections.`};
}
