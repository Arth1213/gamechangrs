begin;
create table public.t20_evaluation_reservation (
 id uuid primary key default gen_random_uuid(),
 reservation_key text not null unique check(reservation_key ~ '^[a-f0-9]{64}$'),
 dataset_hash text not null, policy_hash text not null, config_hash text not null,
 model_family text not null, test_match_ids text[] not null,
 development_only boolean not null, status text not null default 'reserved' check(status in ('reserved','exposed','invalidated')),
 created_at timestamptz not null default now(), expires_at timestamptz not null default (now()+interval '30 minutes'), exposed_at timestamptz
);
create index t20_eval_family on public.t20_evaluation_reservation(model_family);
create index t20_eval_membership on public.t20_evaluation_reservation using gin(test_match_ids);
create table public.t20_evaluation_receipt (
 run_key text primary key references public.t20_model_run(run_key),
 reservation_id uuid not null references public.t20_evaluation_reservation(id),
 body jsonb not null, created_at timestamptz not null default now()
);
create index t20_receipt_reservation on public.t20_evaluation_receipt(reservation_id);
create trigger t20_receipt_immutable before update or delete on public.t20_evaluation_receipt
 for each row execute function public.t20_reject_mutation();
alter table public.t20_evaluation_reservation enable row level security;
alter table public.t20_evaluation_receipt enable row level security;
revoke all on public.t20_evaluation_reservation,public.t20_evaluation_receipt from public,anon,authenticated;
grant select,insert,update on public.t20_evaluation_reservation to service_role;
grant select,insert on public.t20_evaluation_receipt to service_role;
commit;
