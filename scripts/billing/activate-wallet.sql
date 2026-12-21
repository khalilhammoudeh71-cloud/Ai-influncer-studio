-- Apply only during a coordinated v2 cutover with legacy writers stopped.
begin;
do $$ begin
 if not exists (
   select 1 from pg_constraint where conrelid='public.generation_costs'::regclass
   and conname='generation_costs_kind_check' and convalidated
   and position('''analysis''' in pg_get_constraintdef(oid))>0
 ) then
   raise exception 'Apply 20261219000000_generation_analysis_kind.sql before activating credits';
 end if;
end $$;
create schema if not exists studio_billing;
revoke all on schema studio_billing from public,anon,authenticated;
create table if not exists studio_billing.receipts(
  receipt text primary key, owner_id text not null references public.users(id) on delete cascade,
  sku text not null, amount_cents int not null check(amount_cents>0),
  granted int not null check(granted>0), remaining int not null check(remaining between 0 and granted),
  expires timestamptz, subscription text, period_end timestamptz, created timestamptz not null default now(),
  unique(subscription,period_end)
);
create index if not exists receipt_owner on studio_billing.receipts(owner_id,expires);
create table if not exists studio_billing.allocations(
  reservation text not null, receipt text references studio_billing.receipts(receipt) on delete cascade,
  amount int not null check(amount>0),primary key(reservation,receipt)
);
create table if not exists studio_billing.version(version int primary key);
do $$ begin
 if not exists(select 1 from studio_billing.version where version=2) then
   if exists(select 1 from public.generation_costs where status='reserved') then raise exception 'Settle outstanding reservations first'; end if;
   insert into studio_billing.version values(2);
   update public.users set credits=credits*4;
 end if;
end $$;
create or replace function studio_billing.refresh(uid text) returns integer language plpgsql set search_path = '' as $$
declare balance int; expired int;
begin
 select credits into strict balance from public.users where id=uid for update;
 with due as (select receipt,remaining from studio_billing.receipts where owner_id=uid and expires<=now() and remaining>0),
 cleared as (update studio_billing.receipts r set remaining=0 from due where r.receipt=due.receipt returning due.remaining)
 select coalesce(sum(remaining),0) into expired from cleared;
 if expired>0 then
   update public.users set credits=credits-expired where id=uid;
 end if;
 return balance-expired;
end $$;
create table if not exists studio_billing.adjustments(
  receipt text primary key references studio_billing.receipts(receipt) on delete cascade,
  charge text not null unique, reversed int not null check(reversed>=0),
  withheld int not null check(withheld between 0 and reversed), updated timestamptz not null default now()
);
create table if not exists studio_billing.adjustment_events(
  event_id text primary key, receipt text not null references studio_billing.receipts(receipt) on delete cascade,
  target int not null, created timestamptz not null default now()
);
create or replace function studio_billing.adjust(rid text, target int, eid text, cid text)
returns void language plpgsql set search_path = '' as $$
declare lot record; prior record; delta int; uid text;
begin
 select owner_id into strict uid from studio_billing.receipts where receipt=rid;
 perform studio_billing.refresh(uid);
 select * into strict lot from studio_billing.receipts where receipt=rid for update;
 if target<0 or target>lot.granted then raise exception 'Invalid reversal'; end if;
 insert into studio_billing.adjustment_events values(eid,rid,target,now()) on conflict do nothing;
 if not found then return; end if;
 insert into studio_billing.adjustments(receipt,charge,reversed,withheld) values(rid,cid,0,0) on conflict(receipt) do nothing;
 select * into strict prior from studio_billing.adjustments where receipt=rid and charge=cid;
 -- Only reclaim unused credits from this purchase. Flag any shortfall for review.
 delta:=least(lot.remaining+prior.withheld,target)-prior.withheld;
 if lot.expires<=now() then delta:=0; end if;
 update studio_billing.receipts set remaining=remaining-delta where receipt=rid;
 update public.users set credits=credits-delta,updated_at=now() where id=uid;
 update studio_billing.adjustments set reversed=target,
   withheld=case when lot.expires<=now() then target else withheld+delta end,updated=now() where receipt=rid;
end $$;
create or replace function studio_billing.spend(uid text, rid text, amount int, capacity int) returns void language plpgsql set search_path = '' as $$
declare lot record; used int; outstanding int:=amount;
begin
 if amount<=0 or studio_billing.refresh(uid)<amount then raise exception 'Insufficient credits'; end if;
 if exists(select 1 from studio_billing.adjustments a join studio_billing.receipts r using(receipt)
   where r.owner_id=uid and a.reversed>a.withheld and (r.expires is null or r.expires>now())) then
   raise exception 'Payment reversal requires review'; end if;
 if capacity>0 and (select count(*) from public.generation_costs where user_id=uid and status='reserved' and reserved_credits>0)>=capacity then
   raise exception 'Generation limit reached. Wait for a running job to finish.';
 end if;
 for lot in select * from studio_billing.receipts where owner_id=uid and remaining>0 order by expires nulls last, created, receipt loop
   exit when outstanding=0;
   used:=least(outstanding,lot.remaining);
   update studio_billing.receipts set remaining=remaining-used where receipt=lot.receipt;
   insert into studio_billing.allocations values(rid,lot.receipt,used);
   outstanding:=outstanding-used;
 end loop;
 perform set_config('studio.wallet_reservation',rid,true);
 update public.users set credits=credits-amount, updated_at=now() where id=uid;
end $$;
create or replace function studio_billing.restore(uid text, rid text, amount int) returns void language plpgsql set search_path = '' as $$
declare adj record;
begin
 perform studio_billing.refresh(uid);
 with returned as (delete from studio_billing.allocations where reservation=rid and receipt in (select receipt from studio_billing.receipts where owner_id=uid) returning *)
 update studio_billing.receipts r set remaining=remaining+a.amount from returned a where r.receipt=a.receipt and owner_id=uid;
 update public.users set credits=credits+amount,updated_at=now() where id=uid;
 for adj in select a.receipt,a.reversed,a.charge from studio_billing.adjustments a
   join studio_billing.receipts r using(receipt) where r.owner_id=uid and a.reversed>a.withheld loop
   perform studio_billing.adjust(adj.receipt,adj.reversed,'restore:'||rid||':'||adj.receipt,adj.charge);
 end loop;
 perform studio_billing.refresh(uid);
end $$;
create or replace function studio_billing.persona_limit() returns trigger language plpgsql set search_path = '' as $$
declare cap int;
begin
 perform 1 from public.users where id=new.user_id for update;
 select case sku when 'starter' then 3 when 'creator' then 10 when 'pro' then 30 else null end into cap
 from studio_billing.receipts where owner_id=new.user_id and period_end>now() order by period_end desc limit 1;
 if cap is not null and not exists(select 1 from public.personas where user_id=new.user_id and client_id=new.client_id)
 and (select count(*) from public.personas where user_id=new.user_id)>=cap then raise exception 'Persona plan limit reached'; end if;
 return new;
end $$;
drop trigger if exists studio_persona_limit on public.personas;
create trigger studio_persona_limit before insert on public.personas for each row execute function studio_billing.persona_limit();
revoke all on all tables in schema studio_billing from public,anon,authenticated;
revoke all on all functions in schema studio_billing from public,anon,authenticated;
commit;
