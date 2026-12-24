begin;

alter table public.regulatory_documents rename to regulatory_sources;

create table public.regulatory_authorities (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  jurisdiction text not null,
  official_website text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.regulatory_sources
  add column authority_id uuid references public.regulatory_authorities(id) on delete set null,
  add column source_type text not null default 'regulation'
    check (source_type in ('act', 'rule', 'regulation', 'guidance', 'portal', 'form', 'other')),
  add column source_status text not null default 'unknown'
    check (source_status in ('current', 'superseded', 'unavailable', 'unknown')),
  add column human_review_status text not null default 'needs_research'
    check (human_review_status in ('needs_research', 'pending_review', 'approved', 'rejected')),
  add column source_notes text,
  add column updated_at timestamptz not null default now();

update public.regulatory_sources
set source_status = 'unknown',
human_review_status = 'needs_research';

create table public.regulatory_reviewers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'reviewer')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_regulatory_reviewer(allowed_roles text[] default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.regulatory_reviewers rr
    where rr.user_id = (select auth.uid())
      and rr.is_active
      and (allowed_roles is null or rr.role = any(allowed_roles))
  );
$$;
revoke all on function public.is_regulatory_reviewer(text[]) from public, anon;
grant execute on function public.is_regulatory_reviewer(text[]) to authenticated;

create table public.regulatory_requirements (
  requirement_id text primary key,
  title text not null check (length(trim(title)) between 1 and 250),
  description text not null default '',
  jurisdiction text not null,
  applicable_facility_types text[] not null default '{}',
  applicable_conditions jsonb not null default '{}'::jsonb
    check (jsonb_typeof(applicable_conditions) = 'object'),
  issuing_authority_id uuid references public.regulatory_authorities(id) on delete set null,
  regulatory_basis text,
  source_id uuid references public.regulatory_sources(id) on delete restrict,
  provision_reference text,
  required_supporting_documents text[] not null default '{}',
  official_application_url text,
  official_proforma_url text,
  verification_url text,
  effective_from date,
  effective_until date,
  last_verified_at timestamptz,
  source_status text not null default 'unknown'
    check (source_status in ('current', 'superseded', 'unavailable', 'unknown')),
  human_review_status text not null default 'needs_research'
    check (human_review_status in ('needs_research', 'pending_review', 'approved', 'rejected')),
  created_by uuid references auth.users(id) on delete set null,
  last_reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (effective_until is null or effective_from is null or effective_until >= effective_from)
);

create table public.regulatory_rule_versions (
  id uuid primary key default gen_random_uuid(),
  requirement_id text not null references public.regulatory_requirements(requirement_id) on delete restrict,
  version integer not null check (version > 0),
  rule_definition jsonb not null check (jsonb_typeof(rule_definition) = 'object'),
  source_id uuid references public.regulatory_sources(id) on delete restrict,
  effective_from date,
  effective_until date,
  human_review_status text not null default 'needs_research'
    check (human_review_status in ('needs_research', 'pending_review', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (requirement_id, version),
  check (effective_until is null or effective_from is null or effective_until >= effective_from)
);

create table public.requirement_conditions (
  id uuid primary key default gen_random_uuid(),
  rule_version_id uuid not null references public.regulatory_rule_versions(id) on delete restrict,
  condition_group integer not null default 1 check (condition_group > 0),
  field_path text not null,
  operator text not null check (
    operator in ('eq', 'neq', 'in', 'not_in', 'gt', 'gte', 'lt', 'lte', 'exists', 'contains')
  ),
  expected_value jsonb,
  join_with_previous text not null default 'AND' check (join_with_previous in ('AND', 'OR')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (rule_version_id, condition_group, sort_order)
);

create table public.official_forms (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null,
  source_id uuid not null references public.regulatory_sources(id) on delete restrict,
  authority_id uuid references public.regulatory_authorities(id) on delete set null,
  applicable_facility_types text[] not null default '{}',
  download_url text not null,
  version text,
  last_verified_at timestamptz,
  source_status text not null default 'unknown'
    check (source_status in ('current', 'superseded', 'unavailable', 'unknown')),
  human_review_status text not null default 'needs_research'
    check (human_review_status in ('needs_research', 'pending_review', 'approved', 'rejected')),
  created_by uuid references auth.users(id) on delete set null,
  last_reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.regulatory_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  entity_name text not null,
  entity_id text not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.audit_regulatory_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  record_data jsonb;
  previous_data jsonb;
  current_data jsonb;
begin
  if tg_op = 'DELETE' then
    previous_data := to_jsonb(old);
    record_data := previous_data;
  else
    current_data := to_jsonb(new);
    record_data := current_data;
    if tg_op = 'UPDATE' then
      previous_data := to_jsonb(old);
    end if;
  end if;

  insert into public.regulatory_audit_logs (
    actor_id, action, entity_name, entity_id, before_data, after_data
  ) values (
    (select auth.uid()),
    tg_op,
    tg_table_name,
    record_data ->> tg_argv[0],
    previous_data,
    current_data
  );
  return null;
end;
$$;
revoke all on function public.audit_regulatory_change() from public, anon, authenticated;

create index regulatory_sources_authority_idx on public.regulatory_sources(authority_id);
create index regulatory_sources_jurisdiction_idx on public.regulatory_sources(jurisdiction);
create index regulatory_requirements_jurisdiction_idx on public.regulatory_requirements(jurisdiction);
create index regulatory_requirements_review_idx on public.regulatory_requirements(human_review_status);
create index rule_versions_requirement_effective_idx
  on public.regulatory_rule_versions(requirement_id, effective_from desc);
create index requirement_conditions_version_idx
  on public.requirement_conditions(rule_version_id, condition_group, sort_order);
create index official_forms_review_idx on public.official_forms(human_review_status);
create index regulatory_audit_entity_idx
  on public.regulatory_audit_logs(entity_name, entity_id, created_at desc);

create trigger regulatory_authorities_updated_at
  before update on public.regulatory_authorities
  for each row execute procedure public.set_updated_at();
create trigger regulatory_sources_updated_at
  before update on public.regulatory_sources
  for each row execute procedure public.set_updated_at();
create trigger regulatory_requirements_updated_at
  before update on public.regulatory_requirements
  for each row execute procedure public.set_updated_at();
create trigger official_forms_updated_at
  before update on public.official_forms
  for each row execute procedure public.set_updated_at();
create trigger regulatory_reviewers_updated_at
  before update on public.regulatory_reviewers
  for each row execute procedure public.set_updated_at();

create trigger regulatory_authorities_audit
  after insert or update or delete on public.regulatory_authorities
  for each row execute procedure public.audit_regulatory_change('id');
create trigger regulatory_sources_audit
  after insert or update or delete on public.regulatory_sources
  for each row execute procedure public.audit_regulatory_change('id');
create trigger regulatory_requirements_audit
  after insert or update or delete on public.regulatory_requirements
  for each row execute procedure public.audit_regulatory_change('requirement_id');
create trigger regulatory_rule_versions_audit
  after insert or update or delete on public.regulatory_rule_versions
  for each row execute procedure public.audit_regulatory_change('id');
create trigger requirement_conditions_audit
  after insert or update or delete on public.requirement_conditions
  for each row execute procedure public.audit_regulatory_change('id');
create trigger official_forms_audit
  after insert or update or delete on public.official_forms
  for each row execute procedure public.audit_regulatory_change('id');

alter table public.regulatory_authorities enable row level security;
alter table public.regulatory_sources enable row level security;
alter table public.regulatory_reviewers enable row level security;
alter table public.regulatory_requirements enable row level security;
alter table public.regulatory_rule_versions enable row level security;
alter table public.requirement_conditions enable row level security;
alter table public.official_forms enable row level security;
alter table public.regulatory_audit_logs enable row level security;

drop policy if exists "Authenticated users read regulatory sources" on public.regulatory_sources;
create policy "Authenticated users read regulatory authorities"
  on public.regulatory_authorities for select to authenticated using (true);
create policy "Reviewers manage regulatory authorities"
  on public.regulatory_authorities for all to authenticated
  using (public.is_regulatory_reviewer(array['admin', 'reviewer']))
  with check (public.is_regulatory_reviewer(array['admin', 'reviewer']));

create policy "Authenticated users read regulatory sources"
  on public.regulatory_sources for select to authenticated using (true);
create policy "Reviewers manage regulatory sources"
  on public.regulatory_sources for all to authenticated
  using (public.is_regulatory_reviewer(array['admin', 'reviewer']))
  with check (public.is_regulatory_reviewer(array['admin', 'reviewer']));

create policy "Reviewers read own reviewer record"
  on public.regulatory_reviewers for select to authenticated using (user_id = (select auth.uid()));

create policy "Authenticated users read reviewed requirements"
  on public.regulatory_requirements for select to authenticated
  using (
    human_review_status in ('approved', 'needs_research')
    or public.is_regulatory_reviewer(array['admin', 'reviewer'])
  );
create policy "Reviewers manage regulatory requirements"
  on public.regulatory_requirements for all to authenticated
  using (public.is_regulatory_reviewer(array['admin', 'reviewer']))
  with check (public.is_regulatory_reviewer(array['admin', 'reviewer']));

create policy "Authenticated users read approved rule versions"
  on public.regulatory_rule_versions for select to authenticated
  using (
    human_review_status = 'approved'
    or public.is_regulatory_reviewer(array['admin', 'reviewer'])
  );
create policy "Reviewers manage rule versions"
  on public.regulatory_rule_versions for all to authenticated
  using (public.is_regulatory_reviewer(array['admin', 'reviewer']))
  with check (public.is_regulatory_reviewer(array['admin', 'reviewer']));

create policy "Authenticated users read approved rule conditions"
  on public.requirement_conditions for select to authenticated
  using (
    exists (
      select 1
      from public.regulatory_rule_versions rv
      where rv.id = rule_version_id
        and rv.human_review_status = 'approved'
    )
    or public.is_regulatory_reviewer(array['admin', 'reviewer'])
  );
create policy "Reviewers manage requirement conditions"
  on public.requirement_conditions for all to authenticated
  using (public.is_regulatory_reviewer(array['admin', 'reviewer']))
  with check (public.is_regulatory_reviewer(array['admin', 'reviewer']));

create policy "Authenticated users read reviewed official forms"
  on public.official_forms for select to authenticated
  using (
    human_review_status in ('approved', 'needs_research')
    or public.is_regulatory_reviewer(array['admin', 'reviewer'])
  );
create policy "Reviewers manage official forms"
  on public.official_forms for all to authenticated
  using (public.is_regulatory_reviewer(array['admin', 'reviewer']))
  with check (public.is_regulatory_reviewer(array['admin', 'reviewer']));

create policy "Reviewers read regulatory audit logs"
  on public.regulatory_audit_logs for select to authenticated
  using (public.is_regulatory_reviewer(array['admin', 'reviewer']));

grant select, insert, update on public.regulatory_authorities to authenticated;
grant select, insert, update on public.regulatory_sources to authenticated;
grant select on public.regulatory_reviewers to authenticated;
grant select, insert, update on public.regulatory_requirements to authenticated;
grant select, insert, update on public.regulatory_rule_versions to authenticated;
grant select, insert, update on public.requirement_conditions to authenticated;
grant select, insert, update on public.official_forms to authenticated;
grant select on public.regulatory_audit_logs to authenticated;
revoke all on public.regulatory_reviewers from anon, authenticated;
grant select on public.regulatory_reviewers to authenticated;

insert into public.regulatory_authorities (code, name, jurisdiction, official_website)
values
  ('WB_HFW', 'Department of Health and Family Welfare, Government of West Bengal', 'West Bengal', 'https://wbhealth.gov.in/'),
  ('WBPCB', 'West Bengal Pollution Control Board', 'West Bengal', 'https://www.wbpcb.gov.in/'),
  ('WB_FES', 'Fire and Emergency Services Department, Government of West Bengal', 'West Bengal', 'https://wbfes.gov.in/'),
  ('AERB', 'Atomic Energy Regulatory Board', 'India', 'https://aerb.gov.in/'),
  ('MOHFW', 'Ministry of Health and Family Welfare, Government of India', 'India', 'https://mohfw.gov.in/')
on conflict (code) do update set
  name = excluded.name,
  jurisdiction = excluded.jurisdiction,
  official_website = excluded.official_website;

insert into public.regulatory_sources (
  title, issuing_authority, official_source_url, jurisdiction, source_type,
  authority_id, source_status, verification_status, human_review_status,
  last_verified_at, source_notes
)
select
  seed.title,
  seed.authority_name,
  seed.url,
  seed.jurisdiction,
  seed.source_type,
  authority.id,
  'current',
  'unverified',
  'needs_research',
  '2026-12-24 00:00:00+05:30'::timestamptz,
  'Official portal/page reachability checked on 2026-12-24. Legal applicability and current requirements have not been independently reviewed; do not use as a compliance recommendation until approved.'
from (values
  ('West Bengal Clinical Establishment - Verify Licence', 'Department of Health and Family Welfare, Government of West Bengal', 'https://ce.wb.gov.in/viewYourLicense.jsp', 'West Bengal', 'portal', 'WB_HFW'),
  ('West Bengal Clinical Establishment - Search Establishment', 'Department of Health and Family Welfare, Government of West Bengal', 'https://ce.wb.gov.in/viewYourEstablishment.jsp', 'West Bengal', 'portal', 'WB_HFW'),
  ('West Bengal Biomedical Waste Authorisation', 'West Bengal Pollution Control Board', 'https://www.wbpcb.gov.in/biomedical-waste-authorisation', 'West Bengal', 'portal', 'WBPCB'),
  ('West Bengal Fire and Emergency Services - eServices', 'Fire and Emergency Services Department, Government of West Bengal', 'https://wbfes.gov.in/eservices?language=en', 'West Bengal', 'portal', 'WB_FES'),
  ('AERB Diagnostic Radiology', 'Atomic Energy Regulatory Board', 'https://aerb.gov.in/english/regulatory-facilities/radiation-facilities/application-in-medicine/diagnostic-radiology', 'India', 'guidance', 'AERB'),
  ('West Bengal E-VESOJ - Verify Drug Licence', 'Department of Health and Family Welfare, Government of West Bengal', 'https://evesoj.wb.gov.in/WBDL/verifyLicense.jsp', 'West Bengal', 'portal', 'WB_HFW'),
  ('Clinical Establishments - Central Government Rules', 'Ministry of Health and Family Welfare, Government of India', 'http://clinicalestablishments.mohfw.gov.in/index.php/en/rules-central', 'India', 'portal', 'MOHFW')
) as seed(title, authority_name, url, jurisdiction, source_type, authority_code)
join public.regulatory_authorities authority on authority.code = seed.authority_code
where not exists (
  select 1
  from public.regulatory_sources existing
  where existing.official_source_url = seed.url
);

commit;
