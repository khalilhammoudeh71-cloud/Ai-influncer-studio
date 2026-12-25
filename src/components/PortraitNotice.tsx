import toast from 'react-hot-toast';

export function notifyPortrait(original:string,status:'review'|'corrected'){
  if(status==='review'){
    toast('Facial likeness may vary. Compare the photo with your reference.',{id:'portrait-review'});
    return;
  }
  toast(<span>Face corrected on this device. <a className="underline font-semibold" href={original}
    download="original-portrait" target="_blank" rel="noopener noreferrer">Original photo</a></span>,
    {id:'portrait-corrected',duration:12000});
}
