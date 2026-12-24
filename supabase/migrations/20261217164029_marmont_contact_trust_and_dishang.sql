-- Contact trust, Dishang marker and summary columns (tidy-up after Bradley's review, 11 Dec).
alter table public.contact_profiles
  add column if not exists email_trust text not null default 'unconfirmed'
    check (email_trust in ('confirmed', 'unconfirmed', 'guessed', 'none'));

alter table public.organisation_profiles
  add column if not exists dishang text check (dishang in ('dishang', 'shared'));

-- Every new contact gets a profile, like every new company
create or replace function public.erp_add_contact_profile()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  insert into public.contact_profiles (contact_id, email_trust)
  values (
    new.id,
    case when new.email_jsonb is null or jsonb_array_length(new.email_jsonb) = 0 then 'none' else 'unconfirmed' end
  )
  on conflict (contact_id) do nothing;
  return new;
end;
$$;

create trigger contacts_add_contact_profile after insert on public.contacts
  for each row execute function public.erp_add_contact_profile();

-- Summary views gain the profile fields (new columns go at the end)
create or replace view public.contacts_summary with (security_invoker = on) as
select
    co.id,
    co.first_name,
    co.last_name,
    co.gender,
    co.title,
    co.background,
    co.avatar,
    co.first_seen,
    co.last_seen,
    co.has_newsletter,
    co.status,
    co.tags,
    co.company_id,
    co.sales_id,
    co.linkedin_url,
    co.email_jsonb,
    co.phone_jsonb,
    (jsonb_path_query_array(co.email_jsonb, '$[*]."email"'))::text as email_fts,
    (jsonb_path_query_array(co.phone_jsonb, '$[*]."number"'))::text as phone_fts,
    c.name as company_name,
    count(distinct t.id) filter (where t.done_date is null) as nb_tasks,
    cp.warmth,
    cp.contact_status,
    cp.email_trust
from public.contacts co
    left join public.tasks t on co.id = t.contact_id
    left join public.companies c on co.company_id = c.id
    left join public.contact_profiles cp on cp.contact_id = co.id
group by co.id, c.name, cp.warmth, cp.contact_status, cp.email_trust;

create or replace view public.companies_summary with (security_invoker = on) as
select
    c.id,
    c.created_at,
    c.name,
    c.sector,
    c.size,
    c.linkedin_url,
    c.website,
    c.phone_number,
    c.address,
    c.zipcode,
    c.city,
    c.state_abbr,
    c.sales_id,
    c.context_links,
    c.country,
    c.description,
    c.revenue,
    c.tax_identifier,
    c.logo,
    count(distinct d.id) as nb_deals,
    count(distinct co.id) as nb_contacts,
    count(distinct co.id) filter (where cp.email_trust = 'confirmed' and cp.contact_status = 'active') as nb_confirmed_contacts,
    op.level,
    op.company_type,
    op.dishang
from public.companies c
    left join public.deals d on c.id = d.company_id
    left join public.contacts co on c.id = co.company_id
    left join public.contact_profiles cp on cp.contact_id = co.id
    left join public.organisation_profiles op on op.company_id = c.id
group by c.id, op.level, op.company_type, op.dishang;
