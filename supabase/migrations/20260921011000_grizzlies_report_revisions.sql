-- Preserve every report body, including existing published content.
begin;
alter table public.grizzlies_match_analysis_report add column report_revision_key text;
update public.grizzlies_match_analysis_report set report_revision_key = encode(sha256(convert_to(
 'legacy:' || id::text || ':' || analysis_model_version || ':' || source_data_checksum,'UTF8')),'hex');
alter table public.grizzlies_match_analysis_report alter column report_revision_key set not null;
alter table public.grizzlies_match_analysis_report add constraint grizzlies_report_revision_hash check(report_revision_key ~ '^[a-f0-9]{64}$');
alter table public.grizzlies_match_analysis_report drop constraint grizzlies_match_analysis_report_version_key;
alter table public.grizzlies_match_analysis_report add constraint grizzlies_match_analysis_report_revision_key
 unique(series_id,match_id,report_type,report_revision_key);
create or replace function public.grizzlies_preserve_report_body() returns trigger
language plpgsql set search_path=pg_catalog as $$
begin
 if tg_op='DELETE' then raise exception 'immutable report revision'; end if;
 if row(new.id,new.series_id,new.match_id,new.report_type,new.report_revision_key,new.analysis_model_version,new.source_data_checksum,new.evidence_json,new.analysis_json,new.generated_at,new.created_at)
  is distinct from row(old.id,old.series_id,old.match_id,old.report_type,old.report_revision_key,old.analysis_model_version,old.source_data_checksum,old.evidence_json,old.analysis_json,old.generated_at,old.created_at)
 then raise exception 'immutable report revision'; end if;
 return new;
end $$;
revoke all on function public.grizzlies_preserve_report_body() from public,anon,authenticated;
create trigger grizzlies_immutable_body before update or delete on public.grizzlies_match_analysis_report
 for each row execute function public.grizzlies_preserve_report_body();
commit;
