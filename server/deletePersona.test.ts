import test from 'node:test';
import assert from 'node:assert/strict';
import {deletePersonaRecords} from './deletePersona';

test('persona removal rolls back all related records and isolates matching ids across owners',{skip:!process.env.PGLITE_MODULE},async()=>{
 const {PGlite}=await import(process.env.PGLITE_MODULE!);
 const {drizzle}=await import('drizzle-orm/pglite');
 const pg=new PGlite();
 const tables=['generated_images','planned_posts','revenue_entries','workspace_states','personas'];
 try {
   for(const t of tables){
     const field=t==='personas'?'client_id':t==='workspace_states'?'state_key':'persona_client_id';
     const prefix=t==='workspace_states'?'persona-identity:':'';
     await pg.exec(`CREATE TABLE ${t}(user_id text,${field} text);
       INSERT INTO ${t} VALUES ('${prefix}a','p'),('${prefix}b','p'),('${prefix}a','other');`);
   }
   await pg.exec("CREATE FUNCTION stop_delete() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'busy'; END; $$ LANGUAGE plpgsql; CREATE TRIGGER blocked BEFORE DELETE ON personas FOR EACH ROW EXECUTE FUNCTION stop_delete();");
   const db=drizzle(pg);
   await assert.rejects(deletePersonaRecords(db,'a','p'));
   for(const t of tables)assert.equal((await pg.query('select * from '+t)).rows.length,3);
   await pg.exec('DROP TRIGGER blocked ON personas');
   await deletePersonaRecords(db,'a','p');
   for(const t of tables){
     const rows=(await pg.query('select * from '+t)).rows;
     assert.equal(rows.length,2);
     assert.ok(rows.some((row:any)=>row.user_id.endsWith('b')));
     assert.ok(rows.some((row:any)=>Object.values(row).includes('other')));
   }
 }finally{await pg.close();}
});
