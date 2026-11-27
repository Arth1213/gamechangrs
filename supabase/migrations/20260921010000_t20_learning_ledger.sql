-- Analytics project only. Server-owned audit records; no browser access.
begin;
create or replace function public.t20_reject_mutation() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin raise exception 'immutable learning record'; end $$;
revoke all on function public.t20_reject_mutation() from public, anon, authenticated;

create table public.t20_learning_snapshot (
 hash text primary key check(hash ~ '^[a-f0-9]{64}$'),
 manifest jsonb not null check(jsonb_typeof(manifest)='object'),
 created_at timestamptz not null default now()
);
create table public.t20_model_run (
 run_key text primary key,
 snapshot_hash text not null references public.t20_learning_snapshot(hash),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 created_at timestamptz not null default now()
);
create index t20_run_snapshot_idx on public.t20_model_run(snapshot_hash);
create table public.t20_model_run_event (
 id uuid primary key default gen_random_uuid(),
 event_key text not null unique,
 run_key text not null references public.t20_model_run(run_key),
 kind text not null check(kind in ('evaluated','promoted','invalidated','rolled_back','retired')),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 created_at timestamptz not null default now()
);
create index t20_run_event_lookup_idx on public.t20_model_run_event(run_key,created_at desc,id);
create table public.t20_decision (
 id uuid primary key default gen_random_uuid(),
 decision_key text not null unique,
 report_id bigint not null references public.grizzlies_match_analysis_report(id),
 snapshot_hash text not null references public.t20_learning_snapshot(hash),
 run_key text references public.t20_model_run(run_key),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 created_at timestamptz not null default now()
);
create index t20_decision_report_idx on public.t20_decision(report_id);
create index t20_decision_snapshot_idx on public.t20_decision(snapshot_hash);
create index t20_decision_run_idx on public.t20_decision(run_key);
create table public.t20_outcome (
 id bigint generated always as identity primary key,
 decision_id uuid not null references public.t20_decision(id),
 source_revision text not null,
 status text not null check(status in ('unobserved','not_used','unavailable','observed')),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 source_available_at timestamptz,
 created_at timestamptz not null default now(),
 unique(decision_id,source_revision)
);
create index t20_outcome_current_idx on public.t20_outcome(decision_id,coalesce(source_available_at,created_at) desc,id desc);
create table public.t20_feedback (
 id uuid primary key default gen_random_uuid(),
 idempotency_key text not null unique,
 decision_id uuid not null references public.t20_decision(id),
 author text not null,
 category text not null check(category in ('availability','use','correction','commentary')),
 correction_ref text,
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 created_at timestamptz not null default now(),
 check(category <> 'correction' or nullif(trim(correction_ref),'') is not null)
);
create index t20_feedback_decision_idx on public.t20_feedback(decision_id,created_at,id);

do $$ declare relation text; begin
 foreach relation in array array['t20_learning_snapshot','t20_model_run','t20_model_run_event','t20_decision','t20_outcome','t20_feedback'] loop
  execute format('create trigger immutable_record before update or delete on public.%I for each row execute function public.t20_reject_mutation()',relation);
  execute format('alter table public.%I enable row level security',relation);
  execute format('revoke all on public.%I from public, anon, authenticated, service_role',relation);
  execute format('grant select, insert on public.%I to service_role',relation);
 end loop;
end $$;
revoke all on sequence public.t20_outcome_id_seq from public, anon, authenticated;
grant usage, select on sequence public.t20_outcome_id_seq to service_role;
commit;
