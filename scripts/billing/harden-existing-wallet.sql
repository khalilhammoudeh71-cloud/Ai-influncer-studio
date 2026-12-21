-- Existing installations with the legacy reservation trigger only.
alter function studio_billing.refresh(text) set search_path = '';
alter function studio_billing.persona_limit() set search_path = '';
alter function studio_billing.spend(text,text,integer,integer) set search_path = '';
alter function studio_billing.restore(text,text,integer) set search_path = '';
alter function studio_billing.guard_old_reservations() set search_path = '';
