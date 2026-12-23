import {Jimp} from 'jimp';
import {reviewTask} from '../shared/repair';

// Keep the full image as the coordinate system. Overlap quadrants so a
// hand straddling a centre line can be inspected in one piece.
export async function repairParts(data:string,note:unknown){
  const image=await Jimp.read(Buffer.from(data,'base64'));
  const parts=[{inlineData:{mimeType:'image/jpeg',data}}];
  const w=Math.ceil(image.width*.6),h=Math.ceil(image.height*.6);
  for(const y of [0,image.height-h])for(const x of [0,image.width-w]){
    const crop=image.clone().crop({x,y,w,h}).scaleToFit({w:856,h:856});
    parts.push({inlineData:{mimeType:'image/jpeg',data:(await crop.getBuffer('image/jpeg',{quality:92})).toString('base64')}});
  }
  const task=reviewTask(note)+`
The first image is the whole photograph. Four overlapping close-ups follow in reading order.
Before reporting, trace each visible finger and inspect the eyes, teeth, and object contacts. In an extra JSON field "suggestions", list up to three features that are partly hidden, hard to verify or unclear, even if they may be natural. Include partly visible hands holding objects. Use [{"label":"short description","box":[ymin,xmin,ymax,xmax]}]. These are optional review areas only. Never put an uncertain issue in the confirmed boxes. Use the FIRST image coordinates for all regions.`;
  return [{text:task},...parts];
}
