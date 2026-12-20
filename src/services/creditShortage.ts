export async function checkCreditShortage(response:Response){
  if(response.status!==402||typeof window==='undefined')return;
  window.dispatchEvent(new Event('studio:balance'));
  const reason=await response.clone().json().catch(()=>null);
  if(/^(insufficient credits|cannot reserve .*credits|could not reserve credits)/i.test(reason?.error??reason?.message??''))
    window.dispatchEvent(new Event('studio:shortage'));
}
