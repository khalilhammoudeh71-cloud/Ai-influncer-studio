import {useAgentBrief} from './AgentBrief';
import { useEffect, useRef, useState } from 'react';

const formats = { 'Square · 1:1': [1080,1080], 'Portrait · 4:5': [1080,1350], 'Story · 9:16': [1080,1920], 'Landscape · 16:9': [1920,1080] };
type Format = keyof typeof formats;
export default function PhotoWorkbench() {
  const brief = useAgentBrief('crop');
  const canvas = useRef<HTMLCanvasElement>(null);
  const [format, changeFormat] = useState<Format>(() => {
    const prompt = brief?.prompt || '';
    if (/\b(?:story|vertical|9:16)\b/i.test(prompt)) return 'Story · 9:16';
    if (/\b(?:landscape|horizontal|16:9)\b/i.test(prompt)) return 'Landscape · 16:9';
    if (/\b(?:portrait|4:5)\b/i.test(prompt)) return 'Portrait · 4:5';
    return 'Square · 1:1';
  });
  const [img, setImage] = useState<HTMLImageElement | null>(null);
  const [x,setX] = useState(50);
  const [y,setY] = useState(50);
  const [zoom, scale] = useState(100);
  const [error, report] = useState('');
  const request = useRef(0);
  async function load(source:File|string) {
    const version = ++request.current;
    const image = new Image();
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    report('');
    setImage(null);
    try {
      image.src = url;
      await image.decode();
      if (request.current === version) setImage(image);
    } catch {
      if (request.current === version) report('Could not open the image. Try a JPG or PNG.');
    } finally { if (typeof source !== 'string') URL.revokeObjectURL(url); }
  }
  useEffect(()=>{
    const photo=brief?.files.find(file=>file.type.startsWith('image/'));
    if (photo) void load(photo);
    return ()=>{request.current++};
  },[brief]);
  useEffect(()=>{
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!img || !el || !ctx) return;
    const [w,h] = formats[format];
    el.width=w; el.height=h;
    const ratio = Math.max(w/img.naturalWidth,h/img.naturalHeight)*zoom/100;
    const width = ratio*img.naturalWidth, height = ratio*img.naturalHeight;
    ctx.drawImage(img,(w-width)*x/100,(h-height)*y/100,width,height);
  },[img,format,x,y,zoom]);
  function slider(label:string,value:number,set:(n:number)=>void,min=0,max=100) {
    return <label className="block">{label} · {value}%<input className="block w-full accent-[#e7c477]" type="range" min={min} max={max} value={value} onChange={e=>set(Number(e.target.value))}/></label>;
  }
  return <>
    <label className="block">Photo
      <input className="mt-2 block w-full text-xs" type="file" accept="image/jpeg,image/webp,image/png" onChange={e=>{const file=e.target.files?.[0];if(file) void load(file);}}/>
    </label>
    <button className="underline" onClick={()=>void load('/toolkit/crop-sample.jpg')}>Try with sample photo</button>
    {error && <p role="alert">{error}</p>}
    {img && <>
      <label className="block">Format <select className="rounded-lg p-2 bg-[var(--bg-input)]" value={format} onChange={e=>changeFormat(e.target.value as Format)}>{Object.keys(formats).map(k=><option key={k}>{k}</option>)}</select></label>
      <canvas ref={canvas} aria-label="Crop preview" className="max-w-full max-h-[42vh] mx-auto rounded-lg bg-black"/>
      {slider('Horizontal position',x,setX)}
      {slider('Vertical position',y,setY)}{slider('Zoom',zoom,scale,100,300)}
        <button className="btn-gold-primary px-4 py-3" onClick={()=>canvas.current?.toBlob(blob=>{
          if(!blob) return report('Unable to export the crop.');
          const a=document.createElement('a');
          a.href=URL.createObjectURL(blob); a.download='crop-'+formats[format].join('x')+'.png'; a.click();
          brief?.result?.('Exported a '+formats[format].join(' × ')+' PNG.', new File([blob],a.download,{type:'image/png'}));
          setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        })}>Download PNG · {formats[format].join(' × ')}</button>
    </>}
  </>;
}
