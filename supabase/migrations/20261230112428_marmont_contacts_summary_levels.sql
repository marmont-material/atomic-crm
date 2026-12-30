alter table public.contact_profiles alter column level set default 'lead';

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
    cp.email_trust,
    cp.level,
    cp.last_reply_at,
    cp.job_function,
    cp.department,
    cp.seniority,
    cp.location
from public.contacts co
    left join public.tasks t on co.id = t.contact_id
    left join public.companies c on co.company_id = c.id
    left join public.contact_profiles cp on cp.contact_id = co.id
group by co.id, c.name, cp.warmth, cp.contact_status, cp.email_trust, cp.level,
    cp.last_reply_at, cp.job_function, cp.department, cp.seniority, cp.location;
