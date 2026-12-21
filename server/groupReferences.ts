type Participant = {name:string; visualStyle?:string; image?:string; avatar?:string};

export function groupReferences(people:Participant[]) {
  if (!Array.isArray(people) || people.length < 2 || people.length > 3) return null;
  const images = people.map(p=>p?.image || p?.avatar || '');
  if (!images.every(url=>typeof url==='string' && /^(https:\/\/\S+|data:image\/(jpeg|png|webp|jpg);base64,[A-Za-z0-9+/]+=*)$/i.test(url))) return null;
  const positions = people.length===3 ? ['left','center','right'] : ['left','right'];
  const subjects = people.map((p,i)=>`Reference ${i+1} on the ${positions[i]}: ${p.name} ${p.visualStyle || ''}`).join('. ');
  return {images, prompt:`Photorealistic editorial group photo of exactly ${images.length} distinct people. Preserve each person's identity from their own reference. ${subjects}.`};
}
