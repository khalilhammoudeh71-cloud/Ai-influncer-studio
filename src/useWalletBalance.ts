import {useEffect} from 'react';

// Ignore late responses from previous sessions or older balance requests.
export function useWalletBalance<T>(owner:string|undefined,load:()=>Promise<T>,update:(value:T|null)=>void){
  useEffect(()=>{
    update(null);
    if(!owner)return;
    let revision=0;
    const refresh=async()=>{
      const request=++revision;
      try{
        const value=await load();
        if(request===revision)update(value);
      }catch{
        // Preserve the last balance until the browser reconnects.
      }
    };
    const visible=()=>{if(!document.hidden)void refresh();};
    void refresh();
    window.addEventListener('online',refresh);
    window.addEventListener('studio:balance',refresh);
    document.addEventListener('visibilitychange',visible);
    return ()=>{
      ++revision;
      window.removeEventListener('online',refresh);
      window.removeEventListener('studio:balance',refresh);
      document.removeEventListener('visibilitychange',visible);
    };
  },[owner,load,update]);
}
