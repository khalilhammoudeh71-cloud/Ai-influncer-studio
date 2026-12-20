import {sql,type SQL} from 'drizzle-orm';

export async function walletReady(db:{execute:(query:SQL)=>Promise<{rows:unknown[]}>}){
  try {
    const result=await db.execute(sql`
      select 1 from studio_billing.version
      where version=2 and to_regclass('studio_billing.adjustments') is not null
      and exists (
        select 1 from pg_constraint where conrelid='public.generation_costs'::regclass
        and conname='generation_costs_kind_check' and convalidated
        and position('''analysis''' in pg_get_constraintdef(oid))>0
      )`);
    return result.rows.length===1;
  } catch {
    return false;
  }
}
