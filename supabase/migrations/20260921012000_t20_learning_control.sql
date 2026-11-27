begin;
create table public.t20_evaluation_reservation (
 id uuid primary key default gen_random_uuid(),
 reservation_key text not null unique check(reservation_key ~ '^[a-f0-9]{64}$'),
 dataset_hash text not null, policy_hash text not null, config_hash text not null,
 model_family text not null, test_match_ids text[] not null,
 development_only boolean not null, status text not null default 'reserved' check(status in ('reserved','exposed','invalidated')),
 created_at timestamptz not null default now(), expires_at timestamptz not null default (now()+interval '30 minutes'), exposed_at timestamptz,
 attempts integer not null default 1 check(attempts>0),last_resumed_at timestamptz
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
create table public.t20_model_registry (
 family text not null, target text not null check(target in ('over_runs','over_wicket','over_dot_fraction','entry_runs6','entry_dismissed6')),
 run_key text not null references public.t20_model_run(run_key),
 selected_at timestamptz not null default now(), actor text not null,
 primary key(family,target)
);
create index t20_registry_run on public.t20_model_registry(run_key);
create table public.t20_model_selection_event (
 id uuid primary key default gen_random_uuid(),family text not null,target text not null,
 run_key text not null references public.t20_model_run(run_key),
 previous_run_key text references public.t20_model_run(run_key),
 action text not null check(action in ('promote','rollback')),actor text not null,reason text not null,created_at timestamptz not null default now()
);
create index t20_selection_run on public.t20_model_selection_event(run_key);
create index t20_selection_previous on public.t20_model_selection_event(previous_run_key);
create trigger t20_selection_immutable before update or delete on public.t20_model_selection_event
 for each row execute function public.t20_reject_mutation();
alter table public.t20_model_registry enable row level security;
alter table public.t20_model_selection_event enable row level security;
revoke all on public.t20_model_registry,public.t20_model_selection_event from public,anon,authenticated;
grant select,insert,update on public.t20_model_registry to service_role;
grant select,insert on public.t20_model_selection_event to service_role;
create table public.t20_learning_family (
 family text primary key, last_dataset_hash text, trained_match_ids text[] not null default '{}',
 lease_owner text,lease_expires_at timestamptz,fencing_token bigint not null default 0,heartbeat_at timestamptz,
 consumer_id text,consumer_heartbeat_at timestamptz
);
create table public.t20_learning_source (
 series_key text not null,match_id text not null,revision text not null,
 available_at timestamptz not null default now(),primary key(series_key,match_id)
);
create table public.t20_learning_job (
 id bigint generated always as identity primary key,family text not null references public.t20_learning_family(family),
 source_revision_key text not null,reason text not null check(reason in ('ingestion','manual','correction')),
 payload jsonb not null,status text not null default 'pending' check(status in ('pending','running','retry','complete','failed')),
 attempts integer not null default 0,lease_owner text,lease_expires_at timestamptz,fencing_token bigint,
 available_at timestamptz not null default now(),error_category text,receipt jsonb,created_at timestamptz not null default now(),
 unique(family,source_revision_key,reason)
);
create index t20_learning_pending_idx on public.t20_learning_job(available_at,id) where status in ('pending','retry');
create index t20_learning_expired_idx on public.t20_learning_job(lease_expires_at,id) where status='running';
create index t20_job_family on public.t20_learning_job(family);
do $$ declare relation text; begin
 foreach relation in array array['t20_learning_family','t20_learning_source','t20_learning_job'] loop
  execute format('alter table public.%I enable row level security',relation);
  execute format('revoke all on public.%I from public,anon,authenticated',relation);
  execute format('grant select,insert,update on public.%I to service_role',relation);
 end loop;
end $$;
revoke all on sequence public.t20_learning_job_id_seq from public,anon,authenticated;
grant usage,select on sequence public.t20_learning_job_id_seq to service_role;
commit;
