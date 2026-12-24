-- Marmont custom tables.
-- These tables were created directly on the live database (project tbrlxieqpbrwjbuvqbjx)
-- and are captured here so that schema diffs never propose dropping them.
-- Source: live export of 2026-12-07 (stage 0 of the Marmont ERP build).

-- Point-in-time backup tables
-- Copies taken before the 2026-12-07 contact merge. Kept until Bradley agrees they can go.

create table public.backup_20261207_contacts (
  id bigint,
  first_name text,
  last_name text,
  gender text,
  title text,
  background text,
  avatar jsonb,
  first_seen timestamp with time zone,
  last_seen timestamp with time zone,
  has_newsletter boolean,
  status text,
  tags bigint[],
  company_id bigint,
  sales_id bigint,
  linkedin_url text,
  email_jsonb jsonb,
  phone_jsonb jsonb,
  fts tsvector
);
alter table public.backup_20261207_contacts enable row level security;

create table public.backup_20261207_contacts_after_merge (
  id bigint,
  first_name text,
  last_name text,
  gender text,
  title text,
  background text,
  avatar jsonb,
  first_seen timestamp with time zone,
  last_seen timestamp with time zone,
  has_newsletter boolean,
  status text,
  tags bigint[],
  company_id bigint,
  sales_id bigint,
  linkedin_url text,
  email_jsonb jsonb,
  phone_jsonb jsonb,
  fts tsvector
);
alter table public.backup_20261207_contacts_after_merge enable row level security;

create table public.backup_20261207_contact_notes (
  id bigint,
  contact_id bigint,
  text text,
  date timestamp with time zone,
  sales_id bigint,
  status text,
  attachments jsonb[],
  fts tsvector
);
alter table public.backup_20261207_contact_notes enable row level security;

create table public.backup_20261207_deals (
  id bigint,
  name text,
  company_id bigint,
  contact_ids bigint[],
  stage text,
  description text,
  amount bigint,
  created_at timestamp with time zone,
  updated_at timestamp with time zone,
  archived_at timestamp with time zone,
  expected_closing_date date,
  sales_id bigint,
  index smallint,
  categories text[],
  fts tsvector
);
alter table public.backup_20261207_deals enable row level security;

create table public.backup_20261207_tasks (
  id bigint,
  contact_id bigint,
  type text,
  text text,
  due_date timestamp with time zone,
  done_date timestamp with time zone,
  sales_id bigint,
  created_at timestamp with time zone,
  fts tsvector
);
alter table public.backup_20261207_tasks enable row level security;

-- Copies taken before the 2026-12-11 Accounts data load (build stage 2).
create table public.backup_20261211_companies (like public.companies);
alter table public.backup_20261211_companies enable row level security;

create table public.backup_20261211_supplier_rules (like public.supplier_rules);
alter table public.backup_20261211_supplier_rules enable row level security;

create table public.backup_20261211_suppliers (like public.suppliers);
alter table public.backup_20261211_suppliers enable row level security;

-- Copies taken before the 2026-12-17 contact trust and Dishang update.
create table public.backup_20261217_contact_profiles (like public.contact_profiles);
alter table public.backup_20261217_contact_profiles enable row level security;

create table public.backup_20261217_organisation_profiles (like public.organisation_profiles);
alter table public.backup_20261217_organisation_profiles enable row level security;
