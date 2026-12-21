export type SkinArea = 'Face' | 'Body' | 'Face & body';
export function skinPrompt(area: SkinArea, strength:number) {
  const scope = area === 'Body' ? 'Only visible body skin, including neck, shoulders, arms, hands and legs. Leave the face untouched.'
    : area === 'Face' ? 'Only facial skin. Leave the neck and body untouched.'
    : 'All visible skin on the face and body, including neck, shoulders, arms, hands and legs.';
  return `Natural skin retouch. ${scope} Strength ${Math.round(strength*100)}% (${strength<0.4?'subtle':strength<0.8?'moderate':'strong'}). Reduce temporary blemishes and uneven texture. Retain pores, freckles, tattoos, skin tone, identity, facial features, body shape, pose, clothes, lighting and background.`;
}

export function selection(data:Uint8ClampedArray,width:number){
  let left=width,top=Infinity,right=-1,bottom=-1;
  for(let i=3;i<data.length;i+=4){
    if(!data[i]) continue;
    const pixel=(i-3)/4,x=pixel%width,y=Math.floor(pixel/width);
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(right<0) throw new Error('Brush over the area you want to change first.');
  const size=Math.max(256,Math.ceil(2*Math.max(right-left+1,bottom-top+1)));
  return {x:Math.floor((left+right+1-size)/2),y:Math.floor((top+bottom+1-size)/2),size};
}

export function blend(original:Uint8ClampedArray,edited:Uint8ClampedArray,mask:Uint8ClampedArray){
  for(let i=0;i<original.length;i+=4){
    const weight=Math.min(1,mask[i+3]/191);
    if(!weight)continue;
    for(let c=0;c<3;c++) original[i+c]+=weight*(edited[i+c]-original[i+c]);
  }
}

export function prepareRetake(source:HTMLImageElement,brush:HTMLCanvasElement,markSelection=false){
  const {width,height}=brush;
  const mask=brush.getContext('2d')!.getImageData(0,0,width,height);
  const {x,y,size}=selection(mask.data,width);
  const crop=document.createElement('canvas');
  crop.width=crop.height=Math.min(size,1536);
  const c=crop.getContext('2d')!;
  c.fillStyle='#808080';
  c.fillRect(0,0,crop.width,crop.height);
  c.drawImage(source,x,y,size,size,0,0,crop.width,crop.height);
  if(markSelection) c.drawImage(brush,x,y,size,size,0,0,crop.width,crop.height);
  return {
    input:crop.toDataURL('image/jpeg',0.95),
    async apply(url:string){
      const img=new Image();
      img.crossOrigin='anonymous';
      img.src=url;
      await img.decode();
      if(Math.abs(img.naturalWidth/img.naturalHeight-1)>0.025) throw new Error('The edit changed framing. The original was kept.');
      const output=document.createElement('canvas');
      output.width=width;output.height=height;
      const ctx=output.getContext('2d')!;
      ctx.drawImage(source,0,0);
      const pixels=ctx.getImageData(0,0,width,height);
      ctx.drawImage(img,x,y,size,size);
      blend(pixels.data,ctx.getImageData(0,0,width,height).data,mask.data);
      ctx.putImageData(pixels,0,0);
      return output.toDataURL('image/png');
    }
  };
}

export const inpaintActions = ['Remove', 'Replace with text', 'Add from image'] as const;
export type InpaintAction = typeof inpaintActions[number];
export const subjectModel = 'openai:gpt-image-2.6-sunburst';
export function inpaintRequest(action:InpaintAction,text:string,reference:string,model:string,insertModel=subjectModel) {
  const note=text.trim();
  if(action==='Replace with text'&&!note) throw new Error('Describe the replacement first.');
  const insert=action==='Add from image';
  if(insert&&!reference) throw new Error('Choose a subject photo first.');
  const instruction=action==='Remove'
    ? 'Remove the marked object completely. Reconstruct the background behind it with no new objects.'
    : insert ? `Insert the main subject from image 2, excluding its background. Preserve its likeness and details. Fit the entire subject inside the marked region at a realistic scale. ${note}`
    : `Replace or modify the marked content as follows: ${note}`;
  return {
    model:insert?insertModel:model,
    reference:insert?reference:undefined,
    prompt:`Edit image 1. The pink brush overlay indicates the exact edit area. ${instruction} Remove all brush marks. Match local lighting, perspective, shadows and texture. Keep the original square crop and alignment without zooming or moving the camera. Return only the edited first image.`
  };
}
