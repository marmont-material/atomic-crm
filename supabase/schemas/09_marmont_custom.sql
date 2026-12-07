-- Marmont custom tables.
-- These tables were created directly on the live database (project tbrlxieqpbrwjbuvqbjx)
-- and are captured here so that schema diffs never propose dropping them.
-- Source: live export of 2026-12-07 (stage 0 of the Marmont ERP build).

-- Business tables
-- Suppliers, ringfence rules, bounce and send logs, email formats, UK staging and merge history.

create sequence if not exists public.suppliers_id_seq;
create table public.suppliers (
  id bigint default nextval('suppliers_id_seq'::regclass) not null,
  name text not null,
  supplier_type text,
  speciality text,
  products text,
  markets text,
  notes text,
  created_at timestamp with time zone default now(),
  subject_template text,
  body_template text
);
alter table public.suppliers add constraint suppliers_name_key UNIQUE (name);
alter table public.suppliers add constraint suppliers_pkey PRIMARY KEY (id);
alter table public.suppliers enable row level security;
create policy "auth all" on public.suppliers as PERMISSIVE for ALL to authenticated using (true) with check (true);
alter sequence public.suppliers_id_seq owned by public.suppliers.id;

create sequence if not exists public.supplier_rules_id_seq;
create table public.supplier_rules (
  id bigint default nextval('supplier_rules_id_seq'::regclass) not null,
  supplier_id bigint,
  company text not null,
  group_scope boolean default false,
  rule text not null,
  reason text,
  source text,
  review_status text default 'seeded - please confirm'::text,
  created_at timestamp with time zone default now()
);
alter table public.supplier_rules add constraint supplier_rules_pkey PRIMARY KEY (id);
alter table public.supplier_rules add constraint supplier_rules_rule_check CHECK ((rule = ANY (ARRAY['protected'::text, 'custom_email'::text, 'allowed'::text, 'restricted_pending'::text])));
alter table public.supplier_rules add constraint supplier_rules_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES suppliers(id);
alter table public.supplier_rules enable row level security;
create policy "auth all" on public.supplier_rules as PERMISSIVE for ALL to authenticated using (true) with check (true);
alter sequence public.supplier_rules_id_seq owned by public.supplier_rules.id;

create sequence if not exists public.bounce_log_id_seq;
create table public.bounce_log (
  id bigint default nextval('bounce_log_id_seq'::regclass) not null,
  email text,
  email_norm text,
  company text,
  bounce_date text,
  kind text,
  reason text,
  mailbox text,
  source text,
  logged_at timestamp with time zone default now()
);
alter table public.bounce_log add constraint bounce_log_pkey PRIMARY KEY (id);
alter table public.bounce_log enable row level security;
create policy "auth all" on public.bounce_log as PERMISSIVE for ALL to authenticated using (true) with check (true);
alter sequence public.bounce_log_id_seq owned by public.bounce_log.id;

create sequence if not exists public.email_formats_id_seq;
create table public.email_formats (
  id bigint default nextval('email_formats_id_seq'::regclass) not null,
  domain text,
  accepted text,
  bounced text,
  best_guess text,
  confidence text,
  how_to_test text,
  updated_at timestamp with time zone default now(),
  pattern text
);
alter table public.email_formats add constraint email_formats_pkey PRIMARY KEY (id);
alter table public.email_formats enable row level security;
create policy "auth all" on public.email_formats as PERMISSIVE for ALL to authenticated using (true) with check (true);
alter sequence public.email_formats_id_seq owned by public.email_formats.id;

create sequence if not exists public.send_log_id_seq;
create table public.send_log (
  id bigint default nextval('send_log_id_seq'::regclass) not null,
  contact_id bigint,
  company text,
  name text,
  email text,
  email_norm text,
  supplier text,
  mailbox text,
  subject text,
  sent_at timestamp with time zone default now(),
  chase_due date,
  status text default 'sent'::text,
  note text
);
alter table public.send_log add constraint send_log_pkey PRIMARY KEY (id);
alter table public.send_log enable row level security;
create policy "auth all" on public.send_log as PERMISSIVE for ALL to authenticated using (true) with check (true);
alter sequence public.send_log_id_seq owned by public.send_log.id;

create sequence if not exists public.stg_uk_companies_id_seq;
create table public.stg_uk_companies (
  id bigint default nextval('stg_uk_companies_id_seq'::regclass) not null,
  company text not null,
  list_tab text,
  sources text,
  weichert_customer text,
  unitex_customer text,
  strategy_group text,
  size_note text,
  contacts_ok integer,
  contacts_dne integer,
  contacts_held integer,
  source_notes text,
  contacts_emailed integer,
  brand_turnover text,
  target_2027 text,
  three_yr text,
  priority_flag text,
  tier text,
  strategy_remark text,
  growth_flag text,
  review_status text default 'to review'::text,
  manual_edits jsonb default '{}'::jsonb,
  crm_company_id bigint,
  loaded_at timestamp with time zone default now(),
  group_name text
);
alter table public.stg_uk_companies add constraint stg_uk_companies_pkey PRIMARY KEY (id);
alter table public.stg_uk_companies enable row level security;
create policy "auth all" on public.stg_uk_companies as PERMISSIVE for ALL to authenticated using (true) with check (true);
alter sequence public.stg_uk_companies_id_seq owned by public.stg_uk_companies.id;

create sequence if not exists public.stg_uk_contacts_id_seq;
create table public.stg_uk_contacts (
  id bigint default nextval('stg_uk_contacts_id_seq'::regclass) not null,
  company text,
  name text,
  email text,
  email_norm text,
  action text,
  appears_in text,
  notes text,
  already_emailed text,
  bounce_record text,
  july_result text,
  review_status text default 'to review'::text,
  manual_edits jsonb default '{}'::jsonb,
  crm_contact_id bigint,
  loaded_at timestamp with time zone default now()
);
alter table public.stg_uk_contacts add constraint stg_uk_contacts_pkey PRIMARY KEY (id);
alter table public.stg_uk_contacts enable row level security;
create policy "auth all" on public.stg_uk_contacts as PERMISSIVE for ALL to authenticated using (true) with check (true);
alter sequence public.stg_uk_contacts_id_seq owned by public.stg_uk_contacts.id;

create table public.contacts_merged_backup (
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
  fts tsvector,
  merged_into bigint,
  merged_at timestamp with time zone
);
alter table public.contacts_merged_backup enable row level security;
