begin;

alter table public.compliance_evidence_links
  add column expiry_date date,
  add column review_notes text;

alter table public.compliance_evidence_links
  add constraint compliance_evidence_links_review_notes_length
  check (review_notes is null or length(review_notes) <= 1000);

grant update (expiry_date, review_notes)
  on public.compliance_evidence_links to authenticated;

commit;
