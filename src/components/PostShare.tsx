import {useEffect,useState} from 'react';
import {useStudioLibraryRecords} from '../services/studioLibraryService';
import {accountLocalStorage} from '../utils/accountStorage';
import {buildStudioLibrary} from '../utils/studioLibrary';
import type {Persona} from '../types';
import toast from 'react-hot-toast';

export default function PostShare({platform,persona,caption}:{platform:string;persona:Persona;caption:string}) {
  const {records,legacy}=useStudioLibraryRecords();
  const [file,setFile]=useState<File>();
  const [preview,setPreview]=useState('');
  const [busy,setBusy]=useState(false);
  const [sharing,setSharing]=useState(false);
  const [error,setError]=useState('');
  const [expanded,expand]=useState(false);
  let trash=new Set<string>();
  try{trash=new Set(JSON.parse(accountLocalStorage.getItem('gallery_trash_v1')||'[]'));}catch{}
  const items=buildStudioLibrary([persona],records,legacy).filter(i=>i.personaId===persona.id&&i.source==='generated'&&!trash.has(i.id)).sort((a,b)=>b.timestamp-a.timestamp);
  useEffect(()=>{
    if(!file){setPreview('');return;}
    const url=URL.createObjectURL(file);setPreview(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  function choose(input?:File){
    setError('');
    if(input&&!/^(image\/(jpeg|png|webp)|video\/(mp4|quicktime|webm))$/i.test(input.type)){
      setFile(undefined);setError('Choose a JPEG, PNG, WebP, MP4, MOV or WebM file.');return;
    }
    setFile(input);
  }
  async function load(url:string){
    setBusy(true);setFile(undefined);setError('');
    try{
      const response=await fetch(url);
      if(!response.ok)throw Error();
      const blob=await response.blob();
      if(!blob.size)throw Error();
      const ext=blob.type.split('/')[1];
      choose(new File([blob],'studio-post.'+(ext==='quicktime'?'mov':ext),{type:blob.type}));
    }catch{setError('Could not open that Library file. Download it from Library and choose the file here.');}
    finally{setBusy(false);}
  }
  const shareable=file && !!navigator.share && !!navigator.canShare?.({files:[file]});
  async function share(){
    if(!file||sharing)return;
    setSharing(true);setError('');
    try{
      const data={files:[file],text:caption};
      await navigator.share(navigator.canShare(data)?data:{files:[file]});
      toast('Finish posting in the destination app. Check the caption before publishing.');
    }catch(e){if((e as Error).name!=='AbortError')setError('Sharing failed. Save the file and copy your caption instead.');}
    finally{setSharing(false);}
  }
  const button='rounded-xl px-3 py-2 border border-white/20 disabled:opacity-50';
  return <div className="space-y-3 text-sm text-zinc-200">
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} onClick={()=>expand(!expanded)} aria-expanded={expanded}>Share a photo or video</button>
      <button type="button" className={button} disabled={!caption.trim()} onClick={async()=>{
        try{await navigator.clipboard.writeText(caption);toast.success('Caption copied');}
        catch{setError('Select and copy your caption from the text box.');}
      }}>Copy caption</button>
    </div>
    {expanded&&<>
      <p>Choose {platform} in the share menu if available. Some apps require you to paste the caption. Sharing does not schedule or publish this post.</p>
      {items.length>0&&<select aria-label="Choose from Library" className="w-full rounded-lg bg-zinc-900 p-3" value="" disabled={busy} onChange={e=>{const item=items.find(i=>i.id===e.target.value);if(item)void load(item.url);}}>
        <option value="">Choose from Library</option>
        {items.map((i,index)=><option key={i.id} value={i.id}>{index+1}. {i.mediaType==='video'?'Video':'Photo'} · {i.prompt?.slice(0,60)||persona.name}</option>)}
      </select>}
      <input aria-label="Choose local media" type="file" className="w-full" disabled={busy} accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" onChange={e=>{choose(e.target.files?.[0]);e.target.value='';}}/>
      {busy&&<p role="status">Preparing file…</p>}
      {preview&&file&&<>
        {file.type.startsWith('video/')?<video controls className="max-h-48 mx-auto" src={preview}/>:<img className="max-h-48 mx-auto" src={preview} alt="Post preview"/>}
        <div className="flex flex-wrap gap-2">
          {shareable&&<button type="button" className={button} onClick={share} disabled={sharing}>Open share menu</button>}
          <a href={preview} download={file.name} className={button}>Download media</a>
          <button type="button" className={button} onClick={()=>choose()}>Remove</button>
        </div>
        {!shareable&&<p>Save the file and paste the caption in {platform}. This browser cannot share this file directly.</p>}
      </>}
    </>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}
