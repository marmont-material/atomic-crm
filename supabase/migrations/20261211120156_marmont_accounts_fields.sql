-- Marmont ERP build stage 2: fields for the Accounts screen and the Weichert tracker export.
alter table public.suppliers add column if not exists sort_order smallint;
alter table public.organisation_profiles
  add column if not exists engagement text check (engagement in ('met', 'in_contact', 'planned', 'contacted')),
  add column if not exists report_name text,
  add column if not exists report_position smallint;

-- Every new company gets a profile, so it shows on the Accounts screen
create or replace function public.erp_add_organisation_profile()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  insert into public.organisation_profiles (company_id) values (new.id)
  on conflict (company_id) do nothing;
  return new;
end;
$$;

create trigger companies_add_organisation_profile after insert on public.companies
  for each row execute function public.erp_add_organisation_profile();
