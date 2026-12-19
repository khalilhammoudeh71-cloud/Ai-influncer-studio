export const studioPlans = [
  {id:'starter', name:'Starter', dollars:15, credits:1500, personas:3, parallel:1, rollover:1},
  {id:'creator', name:'Creator', dollars:29, credits:3000, personas:10, parallel:3, rollover:1},
  {id:'pro', name:'Pro', dollars:59, credits:6500, personas:30, parallel:5, rollover:2},
  {id:'studio', name:'Studio', dollars:99, credits:11500, personas:null, parallel:10, rollover:2},
] as const;
export const topUps = [
  {id:'pack500', name:'500 credits', dollars:5, credits:500},
  {id:'pack1900', name:'1,900 credits', dollars:19, credits:1900},
] as const;
export const products=[...studioPlans,...topUps];
export type Product=typeof products[number];
export const markup={image:70,premium:60,edit:80,video:50,avatar:50,speech:100,clone:100,call:100,analysis:150,chat:150};
export type Category=keyof typeof markup;
export function retailCredits(cost:number,percent:number,count=1){
  if(!Number.isFinite(cost)||cost<0||!Number.isFinite(percent)||percent<0||!Number.isSafeInteger(count)||count<1)throw new Error('Invalid generation quote');
  // Round the unit once so the menu and a batch of the same output agree.
  return Math.max(1,Math.ceil(Math.round(cost*1e6)*(100+percent)/1e6))*count;
}
