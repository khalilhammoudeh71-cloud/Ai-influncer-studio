import assert from 'node:assert/strict';
import test from 'node:test';
import {suggestedSlot, calendarFile, postTime} from './postCalendar';
test('Planner retains afternoon times and uses local calendar days',()=>{
 const now=new Date(2027,11,31,12);
 assert.deepEqual(suggestedSlot('6:00 PM — 9:00 PM',1,now),{date:'2027-12-31',time:'18:00'});
 assert.deepEqual(suggestedSlot('8:00 AM — 10:00 AM',1,now),{date:'2028-01-01',time:'08:00'});
 assert.ok(Number.isNaN(postTime('2027-02-30','12:00')));
 assert.ok(Number.isNaN(postTime('','')));
});
test('calendar reminder preserves multilingual captions without injecting new fields',()=>{
 const date=postTime('2030-02-03','17:31');
 const file=calendarFile(date,'Post, Instagram','🎉'.repeat(50)+'\nEND:VEVENT');
 assert.ok(file.includes('TRIGGER:-PT15M\r\n'));
 assert.ok(file.includes('DTSTART:'+new Date(date).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'));
 assert.equal(file.split('\r\n').filter(l=>l==='END:VEVENT').length,1);
 assert.ok(file.split('\r\n').every(l=>Buffer.byteLength(l)<=75));
});
