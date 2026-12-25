begin;

create table public.compliance_evidence_links (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  requirement_id text not null references public.regulatory_requirements(requirement_id) on delete cascade,
  evidence_label text not null check (length(trim(evidence_label)) between 1 and 300),
  uploaded_document_id uuid not null references public.uploaded_documents(id) on delete cascade,
  linked_by uuid not null references auth.users(id) on delete restrict,
  review_status text not null default 'pending_review'
    check (review_status in ('pending_review', 'reviewed', 'needs_follow_up')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (review_status = 'pending_review' and reviewed_by is null and reviewed_at is null)
    or (review_status in ('reviewed', 'needs_follow_up') and reviewed_by is not null and reviewed_at is not null)
  ),
  unique (facility_id, requirement_id, evidence_label, uploaded_document_id)
);

create index compliance_evidence_links_facility_requirement_idx
  on public.compliance_evidence_links(facility_id, requirement_id);

alter table public.compliance_evidence_links enable row level security;
grant select, insert, delete on public.compliance_evidence_links to authenticated;
grant update (review_status, reviewed_by, reviewed_at) on public.compliance_evidence_links to authenticated;

create policy "Facility members read linked compliance evidence"
  on public.compliance_evidence_links for select to authenticated
  using (public.has_facility_role(facility_id));

create policy "Facility members link own facility documents"
  on public.compliance_evidence_links for insert to authenticated
  with check (
    public.has_facility_role(facility_id)
    and linked_by = (select auth.uid())
    and review_status = 'pending_review'
    and reviewed_by is null
    and reviewed_at is null
    and exists (
      select 1 from public.uploaded_documents document
      where document.id = uploaded_document_id
        and document.facility_id = compliance_evidence_links.facility_id
    )
    and exists (
      select 1
      from public.regulatory_requirements requirement
      join public.regulatory_sources source on source.id = requirement.source_id
      where requirement.requirement_id = compliance_evidence_links.requirement_id
        and requirement.human_review_status = 'approved'
        and requirement.source_status = 'current'
        and source.source_status = 'current'
        and source.verification_status = 'verified'
        and source.human_review_status = 'approved'
        and exists (
          select 1 from public.regulatory_rule_versions rule_version
          where rule_version.requirement_id = requirement.requirement_id
            and rule_version.human_review_status = 'approved'
            and (rule_version.effective_from is null or rule_version.effective_from <= current_date)
            and (rule_version.effective_until is null or rule_version.effective_until >= current_date)
        )
    )
  );

create policy "Facility members unlink compliance evidence"
  on public.compliance_evidence_links for delete to authenticated
  using (public.has_facility_role(facility_id));

create policy "Facility members review linked compliance evidence"
  on public.compliance_evidence_links for update to authenticated
  using (public.has_facility_role(facility_id))
  with check (
    public.has_facility_role(facility_id)
    and (
      (review_status = 'pending_review' and reviewed_by is null and reviewed_at is null)
      or (review_status in ('reviewed', 'needs_follow_up') and reviewed_by = (select auth.uid()) and reviewed_at is not null)
    )
  );

commit;
