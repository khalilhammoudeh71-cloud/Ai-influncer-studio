import {forwardRef,useImperativeHandle,useRef,useState,type PointerEvent} from 'react';

export function isolateSubject(image:HTMLImageElement, mask:HTMLCanvasElement){
  const {width:w,height:h}=mask;
  const pixels=mask.getContext('2d')!.getImageData(0,0,w,h).data;
  let left=w,top=h,right=-1,bottom=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(pixels[(y*w+x)*4+3]){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(right<0)throw Error('Brush over the part to add or choose Use entire photo.');
  const out=document.createElement('canvas');
  out.width=right-left+1;out.height=bottom-top+1;
  const ctx=out.getContext('2d')!;
  ctx.drawImage(mask,-left,-top);
  ctx.globalCompositeOperation='source-in';
  ctx.drawImage(image,-left,-top);
  ctx.globalCompositeOperation='destination-over';
  ctx.fillStyle='#eee';ctx.fillRect(0,0,out.width,out.height);
  return out.toDataURL('image/png');
}

export default forwardRef<()=>string,{src:string,disabled:boolean}>(function SubjectBrush({src,disabled},ref){
  const img=useRef<HTMLImageElement>(null), canvas=useRef<HTMLCanvasElement>(null);
  const [size,resize]=useState(24),[erase,toggle]=useState(false),[painted,set]=useState(false);
  useImperativeHandle(ref,()=>()=>painted?isolateSubject(img.current!,canvas.current!):src);
  function draw(e:PointerEvent<HTMLCanvasElement>){
    if(disabled||!e.isPrimary)return;
    const c=e.currentTarget,r=c.getBoundingClientRect(),ctx=c.getContext('2d')!;
    const x=(e.clientX-r.left)*c.width/r.width,y=(e.clientY-r.top)*c.height/r.height;
    if(e.type==='pointerdown'){
      c.setPointerCapture(e.pointerId);ctx.beginPath();ctx.moveTo(x,y);set(true);
    }else if(!c.hasPointerCapture(e.pointerId))return;
    ctx.globalCompositeOperation=erase?'destination-out':'source-over';
    ctx.lineWidth=size*c.width/r.width;ctx.lineCap='round';ctx.strokeStyle='#00efeb';
    ctx.lineTo(x+.001,y);ctx.stroke();ctx.beginPath();ctx.moveTo(x,y);
  }
  return <fieldset disabled={disabled} className="space-y-2 text-sm">
    <legend>Brush over what to copy</legend>
    <div className="relative w-fit mx-auto">
      <img ref={img} src={src} alt="Subject preview" className="block max-h-96 max-w-full" onLoad={({currentTarget:i})=>{
        canvas.current!.width=i.naturalWidth;canvas.current!.height=i.naturalHeight;
      }}/>
      <canvas ref={canvas} onPointerDown={draw} onPointerMove={draw} className="absolute inset-0 h-full w-full touch-none cursor-crosshair opacity-50"/>
    </div>
    <label className="flex gap-2">Size<input type="range" min="2" max="96" value={size} onChange={e=>resize(+e.target.value)}/></label>
    <div className="flex flex-wrap gap-3">{['Brush','Erase'].map((v,i)=><button type="button" key={v} aria-pressed={erase===!!i} className={erase===!!i?'text-amber-300 underline':''} onClick={()=>toggle(!!i)}>{v}</button>)}
    <button type="button" onClick={()=>{const c=canvas.current!;c.width=c.width;set(false);toggle(false)}}>Use entire photo</button></div>
    <p>{painted?'Only the highlighted area will be sent.':'Using the whole reference photo.'}</p>
  </fieldset>
});
