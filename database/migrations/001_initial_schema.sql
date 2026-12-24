create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.facilities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 200),
  facility_type text not null check (facility_type in ('Hospital','Clinic','Diagnostic laboratory','Pathology laboratory','Other healthcare facility')),
  state text not null,
  city text not null,
  address text not null,
  registration_number text,
  organisation_size text not null,
  relevant_compliance_areas text[] not null default '{}',
  contact_name text not null,
  contact_email text not null,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id)
);

create table public.facility_members (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner','admin','member','viewer')),
  created_at timestamptz not null default now(),
  unique(facility_id, user_id)
);

create table public.regulatory_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  issuing_authority text,
  official_source_url text,
  jurisdiction text,
  publication_date date,
  effective_date date,
  version text,
  last_verified_at timestamptz,
  verification_status text not null default 'unverified',
  created_at timestamptz not null default now()
);

create table public.uploaded_documents (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id),
  file_name text not null,
  storage_path text not null unique,
  file_type text not null check (file_type = 'application/pdf'),
  file_size bigint not null check (file_size > 0 and file_size <= 20971520),
  document_category text not null,
  processing_status text not null default 'uploaded' check (processing_status in ('uploaded','pending','processing','processed','failed')),
  review_status text not null default 'Not reviewed',
  uploaded_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.compliance_assessments (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  assessment_name text not null,
  assessment_status text not null default 'Not yet assessed',
  overall_progress integer not null default 0 check (overall_progress between 0 and 100),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id, facility_id)
);

create table public.assessment_findings (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null,
  facility_id uuid not null references public.facilities(id) on delete cascade,
  requirement_title text not null,
  description text,
  evidence_status text not null check (evidence_status in ('Evidence found','Evidence missing','Needs human review','Not yet assessed')),
  regulatory_document_id uuid references public.regulatory_documents(id) on delete set null,
  source_reference text,
  human_review_status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (assessment_id, facility_id) references public.compliance_assessments(id, facility_id) on delete cascade
);

create table public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  uploaded_document_id uuid not null references public.uploaded_documents(id) on delete cascade,
  facility_id uuid not null references public.facilities(id) on delete cascade,
  chunk_text text not null,
  chunk_index integer not null,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique(uploaded_document_id, chunk_index)
);

do $$
declare
  vector_schema text;
begin
  if exists (select 1 from pg_available_extensions where name = 'vector') then
    create schema if not exists extensions;
    execute 'create extension if not exists vector with schema extensions';
    select n.nspname into vector_schema
    from pg_extension e join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'vector';
    if vector_schema is not null then
      execute format('alter table public.document_chunks add column if not exists embedding %I.vector', vector_schema);
    end if;
  end if;
end
$$;

create index facilities_owner_idx on public.facilities(owner_id);
create index facility_members_user_idx on public.facility_members(user_id, facility_id);
create index uploaded_documents_facility_idx on public.uploaded_documents(facility_id, uploaded_at desc);
create index assessments_facility_idx on public.compliance_assessments(facility_id, created_at desc);
create index findings_facility_idx on public.assessment_findings(facility_id);
create index chunks_facility_idx on public.document_chunks(facility_id);

create or replace function public.has_facility_role(facility_uuid uuid, allowed_roles text[] default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.facility_members fm
    where fm.facility_id = facility_uuid
      and fm.user_id = (select auth.uid())
      and (allowed_roles is null or fm.role = any(allowed_roles))
  );
$$;
revoke all on function public.has_facility_role(uuid, text[]) from public, anon;
grant execute on function public.has_facility_role(uuid, text[]) to authenticated;

create or replace function public.has_facility_role(facility_text text, allowed_roles text[] default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.facility_members fm
    where fm.facility_id::text = facility_text
      and fm.user_id = (select auth.uid())
      and (allowed_roles is null or fm.role = any(allowed_roles))
  );
$$;
revoke all on function public.has_facility_role(text, text[]) from public, anon;
grant execute on function public.has_facility_role(text, text[]) to authenticated;

create or replace function public.create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''), new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute procedure public.create_profile_for_auth_user();

create or replace function public.add_facility_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.facility_members (facility_id, user_id, role)
  values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;
create trigger on_facility_created_add_owner
  after insert on public.facilities
  for each row execute procedure public.add_facility_owner();

create or replace function public.keep_facility_owner_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.owner_id <> old.owner_id then
    raise exception 'Facility owner cannot be changed';
  end if;
  return new;
end;
$$;
create trigger facilities_owner_immutable
  before update of owner_id on public.facilities
  for each row execute procedure public.keep_facility_owner_immutable();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger profiles_updated_at before update on public.profiles for each row execute procedure public.set_updated_at();
create trigger facilities_updated_at before update on public.facilities for each row execute procedure public.set_updated_at();
create trigger uploaded_documents_updated_at before update on public.uploaded_documents for each row execute procedure public.set_updated_at();
create trigger assessments_updated_at before update on public.compliance_assessments for each row execute procedure public.set_updated_at();
create trigger findings_updated_at before update on public.assessment_findings for each row execute procedure public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.facilities enable row level security;
alter table public.facility_members enable row level security;
alter table public.regulatory_documents enable row level security;
alter table public.uploaded_documents enable row level security;
alter table public.document_chunks enable row level security;
alter table public.compliance_assessments enable row level security;
alter table public.assessment_findings enable row level security;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.facilities to authenticated;
grant select, insert, update, delete on public.facility_members to authenticated;
grant select on public.regulatory_documents to authenticated;
grant select, insert, delete on public.uploaded_documents to authenticated;
grant select on public.document_chunks to authenticated;
grant select, insert, update, delete on public.compliance_assessments to authenticated;
grant select, insert, update, delete on public.assessment_findings to authenticated;

create policy "Read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Update own profile" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Members read facilities" on public.facilities for select to authenticated using (public.has_facility_role(id));
create policy "Authenticated users create own facility" on public.facilities for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Owners and admins update facilities" on public.facilities for update to authenticated using (public.has_facility_role(id, array['owner','admin'])) with check (public.has_facility_role(id, array['owner','admin']));
create policy "Owners delete facilities" on public.facilities for delete to authenticated using (public.has_facility_role(id, array['owner']));

create policy "Facility members read membership" on public.facility_members for select to authenticated using (public.has_facility_role(facility_id));
create policy "Managers add facility members" on public.facility_members for insert to authenticated with check (
  role <> 'owner' and public.has_facility_role(facility_id, array['owner','admin'])
);
create policy "Managers change non-owner membership" on public.facility_members for update to authenticated
  using (role <> 'owner' and public.has_facility_role(facility_id, array['owner','admin']))
  with check (role <> 'owner' and public.has_facility_role(facility_id, array['owner','admin']));
create policy "Managers remove non-owner membership" on public.facility_members for delete to authenticated
  using (role <> 'owner' and public.has_facility_role(facility_id, array['owner','admin']));

create policy "Authenticated users read regulatory sources" on public.regulatory_documents for select to authenticated using (true);
revoke insert, update, delete on public.regulatory_documents from anon, authenticated;

create policy "Members read facility documents" on public.uploaded_documents for select to authenticated using (public.has_facility_role(facility_id));
create policy "Members add facility documents" on public.uploaded_documents for insert to authenticated with check (
  uploaded_by = (select auth.uid()) and public.has_facility_role(facility_id, array['owner','admin','member'])
);
create policy "Uploader or manager deletes documents" on public.uploaded_documents for delete to authenticated using (
  uploaded_by = (select auth.uid()) or public.has_facility_role(facility_id, array['owner','admin'])
);

create policy "Members read facility chunks" on public.document_chunks for select to authenticated using (public.has_facility_role(facility_id));
revoke insert, update, delete on public.document_chunks from anon, authenticated;

create policy "Members read assessments" on public.compliance_assessments for select to authenticated using (public.has_facility_role(facility_id));
create policy "Members create assessments" on public.compliance_assessments for insert to authenticated with check (
  created_by = (select auth.uid()) and public.has_facility_role(facility_id, array['owner','admin','member'])
);
create policy "Members update assessments" on public.compliance_assessments for update to authenticated
  using (public.has_facility_role(facility_id, array['owner','admin','member']))
  with check (public.has_facility_role(facility_id, array['owner','admin','member']));
create policy "Managers delete assessments" on public.compliance_assessments for delete to authenticated using (
  public.has_facility_role(facility_id, array['owner','admin'])
);

create policy "Members read assessment findings" on public.assessment_findings for select to authenticated using (public.has_facility_role(facility_id));
create policy "Members create assessment findings" on public.assessment_findings for insert to authenticated with check (
  public.has_facility_role(facility_id, array['owner','admin','member'])
);
create policy "Members update assessment findings" on public.assessment_findings for update to authenticated
  using (public.has_facility_role(facility_id, array['owner','admin','member']))
  with check (public.has_facility_role(facility_id, array['owner','admin','member']));
create policy "Managers delete assessment findings" on public.assessment_findings for delete to authenticated using (
  public.has_facility_role(facility_id, array['owner','admin'])
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('niyam-documents', 'niyam-documents', false, 20971520, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 20971520, allowed_mime_types = array['application/pdf'];

create policy "Facility members read private documents" on storage.objects for select to authenticated
using (
  bucket_id = 'niyam-documents'
  and public.has_facility_role((storage.foldername(name))[1])
);
create policy "Facility members upload private PDFs" on storage.objects for insert to authenticated
with check (
  bucket_id = 'niyam-documents'
  and lower(storage.extension(name)) = 'pdf'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and public.has_facility_role((storage.foldername(name))[1], array['owner','admin','member'])
);
create policy "Uploader or facility manager deletes private PDFs" on storage.objects for delete to authenticated
using (
  bucket_id = 'niyam-documents'
  and (
    (storage.foldername(name))[2] = (select auth.uid())::text
    or public.has_facility_role((storage.foldername(name))[1], array['owner','admin'])
  )
);
