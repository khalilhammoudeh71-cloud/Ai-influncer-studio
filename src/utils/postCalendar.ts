export function localDay(d:Date){
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export function suggestedSlot(window:string,day:number,now=new Date()){
  const [,hours,minutes,period]=/^(\d{1,2}):(\d\d) (AM|PM)/.exec(window)||['','6','00','PM'];
  const date=new Date(now);
  date.setDate(date.getDate()+day-1);
  const hour=Number(hours)%12+(period==='PM'?12:0);
  date.setHours(hour,Number(minutes),0,0);
  if(date<=now)date.setDate(date.getDate()+1);
  return {date:localDay(date),time:String(hour).padStart(2,'0')+':'+minutes};
}
export function postTime(date:string,time:string){
  const when=new Date(date+'T'+time+':00');
  if(localDay(when)!==date||when.toTimeString().slice(0,5)!==time)return NaN;
  return when.getTime();
}
function escapeText(s:string){return s.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[,;]/g,'\\$&');}
function fold(line:string){
  const encoder=new TextEncoder();
  let bytes=0,out='';
  for(const ch of line){
    const size=encoder.encode(ch).length;
    if(bytes+size>75){out+='\r\n ';bytes=1;}
    out+=ch;bytes+=size;
  }
  return out;
}
export function calendarFile(when:number,title:string,caption:string){
  const stamp=(ms:number)=>new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//AI Influencer Studio//Planner//EN','BEGIN:VEVENT',
    'UID:'+crypto.randomUUID()+'@ai-influencerstudio.com','DTSTAMP:'+stamp(Date.now()),
    'DTSTART:'+stamp(when),'DTEND:'+stamp(when+900000),'SUMMARY:'+escapeText(title),
    'DESCRIPTION:'+escapeText(caption),'BEGIN:VALARM','TRIGGER:-PT15M','ACTION:DISPLAY',
    'DESCRIPTION:'+escapeText(title),'END:VALARM','END:VEVENT','END:VCALENDAR',''].map(fold).join('\r\n');
}
