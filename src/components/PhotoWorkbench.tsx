import { useEffect, useRef, useState } from 'react';

const formats = { 'Square · 1:1': [1080,1080], 'Portrait · 4:5': [1080,1350], 'Story · 9:16': [1080,1920], 'Landscape · 16:9': [1920,1080] };
type Format = keyof typeof formats;
const samples = ['/demo/beautify_before.png', '/demo/beautify_after.png'];

export default function PhotoWorkbench({compare}: {compare:boolean}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [format, changeFormat] = useState<Format>('Square · 1:1');
  const [images, setImages] = useState<HTMLImageElement[]>([]);
  const [x,setX] = useState(50);
  const [y,setY] = useState(50);
  const [zoom, scale] = useState(100);
  const [error, report] = useState('');
  const request = useRef([0,0]);
  const count = compare ? 2 : 1;
  const ready = !!images[0] && (!compare || !!images[1]);
  async function load(source:File|string, index:number) {
    const version = ++request.current[index];
    const img = new Image();
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    report('');
    setImages(prev=> {const next = prev.slice(); delete next[index]; return next;});
    try {
      img.src = url;
      await img.decode();
      if (request.current[index] === version) setImages(prev=>{const next = prev.slice(); next[index]=img; return next;});
    } catch {
      if (request.current[index] === version) report('Could not open the image. Try a JPG or PNG.');
    } finally { if (typeof source !== 'string') URL.revokeObjectURL(url); }
  }
  useEffect(()=>{
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!ready || !el || !ctx) return;
    const [w,h] = compare ? [1200,1200] : formats[format];
    el.width=w; el.height=h;
    images.forEach((img,i)=>{
      const ratio = compare ? Math.min(w/img.naturalWidth,h/img.naturalHeight) : Math.max(w/img.naturalWidth,h/img.naturalHeight)*zoom/100;
      const width = ratio*img.naturalWidth, height = ratio*img.naturalHeight;
      ctx.save();
      if (i===1) {
        ctx.beginPath(); ctx.rect(w*x/100,0,w,h); ctx.clip(); ctx.clearRect(0,0,w,h);
      }
      ctx.drawImage(img,(w-width)*(compare?0.5:x/100),(h-height)*(compare?0.5:y/100),width,height);
      ctx.restore();
    });
    if(compare){ ctx.fillStyle='#e7c477'; ctx.fillRect(w*x/100,0,3,h); }
  },[images,format,x,y,zoom,compare,ready]);
  function slider(label:string,value:number,set:(n:number)=>void,min=0,max=100) {
    return <label className="block">{label} · {value}%<input className="block w-full accent-[#e7c477]" type="range" min={min} max={max} value={value} onChange={e=>set(Number(e.target.value))}/></label>;
  }
  return <>
    <div className="grid sm:grid-cols-2 gap-3">{samples.slice(0,count).map((sample,i)=><label key={sample}>{compare ? (i ? 'Right image' : 'Left image') : 'Photo'}
      <input className="mt-2 block w-full text-xs" type="file" accept="image/jpeg,image/webp,image/png" onChange={e=>{const file=e.target.files?.[0];if(file) void load(file,i);}}/>
    </label>)}</div>
    <button className="underline" onClick={()=>samples.slice(0,count).forEach((src,i)=>void load(src,i))}>Try with sample {compare?'photos':'photo'}</button>
    {error && <p role="alert">{error}</p>}
    {ready && <>
      {!compare && <label className="block">Format <select className="rounded-lg p-2 bg-[var(--bg-input)]" value={format} onChange={e=>changeFormat(e.target.value as Format)}>{Object.keys(formats).map(k=><option key={k}>{k}</option>)}</select></label>}
      <canvas ref={canvas} aria-label={compare?'Split image comparison':'Crop preview'} className="max-w-full max-h-[42vh] mx-auto rounded-lg bg-black"/>
      {slider(compare?'Reveal left photo':'Horizontal position',x,setX)}
      {!compare && <>{slider('Vertical position',y,setY)}{slider('Zoom',zoom,scale,100,300)}
        <button className="btn-gold-primary px-4 py-3" onClick={()=>canvas.current?.toBlob(blob=>{
          if(!blob) return report('Unable to export the crop.');
          const a=document.createElement('a');
          a.href=URL.createObjectURL(blob); a.download='crop-'+formats[format].join('x')+'.png'; a.click();
          setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        })}>Download PNG · {formats[format].join(' × ')}</button>
      </>}
    </>}
  </>;
}
