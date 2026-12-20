// One cent buys one credit. Keep the entire payment path in integer cents.
export function validTopUp(cents:unknown):cents is number {
  return typeof cents==='number' && Number.isSafeInteger(cents) && cents>=50 && cents<=99_999_999;
}
export function parseTopUp(input:string){
  const match=/^(\d{0,6})(?:\.(\d{0,2}))?$/.exec(input.trim());
  if(!match)return;
  const cents=Number(match[1])*100+Number((match[2]??'').padEnd(2,'0'));
  return validTopUp(cents)?cents:undefined;
}
