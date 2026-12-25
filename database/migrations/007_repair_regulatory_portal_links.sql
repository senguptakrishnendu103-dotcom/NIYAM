begin;

update public.regulatory_sources
set
  title = 'West Bengal Clinical Establishment application portal and required documents',
  official_source_url = 'https://ce.wb.gov.in/login.do',
  source_notes = 'The official Clinical Establishment portal provides a Documents Required to Apply section. Confirm the current facility-specific list and the 2025 amendment before giving customer guidance.',
  source_status = 'unknown',
  verification_status = 'unverified',
  human_review_status = 'needs_research',
  last_verified_at = null
where official_source_url = 'https://www.wbhealth.gov.in/FileServer/MigratedFiles/uploaded_files/eodb/iii)_Supporting_documents_checklist1.pdf'
  and not exists (
    select 1 from public.regulatory_sources existing
    where existing.official_source_url = 'https://ce.wb.gov.in/login.do'
  );

update public.regulatory_requirements
set
  official_application_url = 'https://ce.wb.gov.in/login.do',
  verification_url = 'https://ce.wb.gov.in/login.do',
  source_status = 'unknown',
  human_review_status = 'needs_research',
  last_verified_at = null
where requirement_id = 'WB_CE_DIAGNOSTIC_LAB_STARTUP';

update public.regulatory_requirements
set official_application_url = 'https://aerb.gov.in/english/elora'
where requirement_id = 'IN_AERB_DIAGNOSTIC_LAB_XRAY';

commit;
