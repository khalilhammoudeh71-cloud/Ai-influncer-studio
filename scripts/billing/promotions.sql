-- Requires the v2 wallet. No campaigns or credits created during installation.
create table if not exists studio_billing.promotions (
 code text primary key check(code ~ '^[A-Z0-9_-]{3,64}$'),
 credits integer not null check(credits between 1 and 1000000),
 cents integer not null default 0 check(cents=0 or cents between 50 and credits-1),
 expires timestamptz not null,
 claim_limit integer not null check(claim_limit between 1 and 1000000),
 enabled boolean not null default true
);
create table if not exists studio_billing.promo_claims (
 id bigint generated always as identity primary key,
 -- Deleting an account must not reopen a campaign slot.
 owner_id text unique references public.users(id) on delete set null,
 code text not null references studio_billing.promotions(code),
 claimed timestamptz not null default now(),
 credits integer not null, cents integer not null,
 session_id text unique, paid_at timestamptz
);
revoke all on studio_billing.promotions,studio_billing.promo_claims from public,anon,authenticated;
create index if not exists promo_claims_code on studio_billing.promo_claims(code);
