-- Relationship levels and opportunity cards (agreed 30 Dec).
-- Levels: blind, lead, qualified, engaged. Engaged with no reply for the
-- stale rule's months shows as "previously engaged".

alter table public.contact_profiles
  add column level text check (level in ('blind', 'lead', 'qualified', 'engaged')),
  add column level_set_by text not null default 'auto' check (level_set_by in ('auto', 'bradley')),
  add column last_reply_at timestamp with time zone;

insert into public.rule_settings (key, value, description)
values ('stale_after_months', '9'::jsonb, 'An engaged contact with no reply for this many months shows as previously engaged')
on conflict (key) do nothing;

insert into public.stage_definitions (pipeline, code, label, sort_order, is_terminal, active)
values ('supplier_candidate', 'enquiry', 'Enquiry', 0, false, true)
on conflict (pipeline, code) do nothing;

alter table public.supplier_candidates
  alter column supplier_id drop not null,
  alter column stage_code set default 'enquiry',
  add column next_step text,
  add column next_due date,
  add column size_note text;

alter table public.enquiries
  add column kind text not null default 'product' check (kind in ('product', 'sourcing_request'));

-- Supplier records themselves are business data and are loaded directly in the
-- database, never in this public repository.


alter table public.contact_profiles alter column level set default 'lead';
