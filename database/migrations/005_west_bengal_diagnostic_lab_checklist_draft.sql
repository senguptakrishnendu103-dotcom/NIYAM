begin;

insert into public.regulatory_sources (
  title,
  issuing_authority,
  official_source_url,
  jurisdiction,
  source_type,
  authority_id,
  source_status,
  verification_status,
  human_review_status,
  source_notes
)
select
  seed.title,
  seed.issuing_authority,
  seed.url,
  seed.jurisdiction,
  seed.source_type,
  authority.id,
  'unknown',
  'unverified',
  'needs_research',
  seed.source_notes
from (
  values
    (
      'West Bengal Clinical Establishment application portal and required documents',
      'Department of Health and Family Welfare, Government of West Bengal',
      'https://ce.wb.gov.in/login.do',
      'West Bengal',
      'form',
      'WB_HFW',
      'The official Clinical Establishment portal provides a Documents Required to Apply section. Confirm the current facility-specific list and the 2025 amendment before giving customer guidance.'
    ),
    (
      'West Bengal Clinical Establishment Rules, 2017',
      'Department of Health and Family Welfare, Government of West Bengal',
      'https://www.wbhealth.gov.in/FileServer/MigratedFiles/uploaded_files/eodb/v)_Acts_Rules_-_West_Bengal_Clinical_Establishment_(Registration,_Regulation_and_Transparency)_Rules,_2017.pdf',
      'West Bengal',
      'regulation',
      'WB_HFW',
      'Official rules identified; compare with subsequent amendments and current prescribed forms before approving any checklist item.'
    ),
    (
      'West Bengal Clinical Establishments Amendment Act, 2025',
      'Department of Health and Family Welfare, Government of West Bengal',
      'https://www.wbhealth.gov.in/FileServer/MigratedFiles/other_files/The_West_Bengal_Clinical_Establishments_(Registration,_Regulation_and_Transparency)_(Amendment)_Act,_2025.pdf',
      'West Bengal',
      'act',
      'WB_HFW',
      'Official amendment identified; reviewer must reconcile its commencement and provisions with the current consolidated Act and Rules.'
    ),
    (
      'Biomedical Waste Authorisation - West Bengal',
      'West Bengal Pollution Control Board',
      'https://www.wbpcb.gov.in/biomedical-waste-authorisation',
      'West Bengal',
      'guidance',
      'WBPCB',
      'Official authorisation page; confirm current application workflow, consent sequence, and document list with WBPCB.'
    ),
    (
      'Diagnostic Radiology - AERB',
      'Atomic Energy Regulatory Board',
      'https://aerb.gov.in/english/regulatory-facilities/radiation-facilities/application-in-medicine/diagnostic-radiology',
      'India',
      'guidance',
      'AERB',
      'AERB guidance applies only where the facility uses medical diagnostic X-ray equipment; confirm current modality-specific eLORA instructions.'
    ),
    (
      'Diagnostic Radiology eLORA application guidelines - AERB',
      'Atomic Energy Regulatory Board',
      'https://www.aerb.gov.in/images/PDF/DiagnosticRadiology/e-LORA-Diagnostic-Radiology-Guidelines.pdf',
      'India',
      'guidance',
      'AERB',
      'Official application guidance identified; verify the currently published revision and modality-specific requirements before approval.'
    )
) as seed(title, issuing_authority, url, jurisdiction, source_type, authority_code, source_notes)
join public.regulatory_authorities authority on authority.code = seed.authority_code
where not exists (
  select 1
  from public.regulatory_sources existing
  where existing.official_source_url = seed.url
);

with checklist_candidates (
  requirement_id,
  title,
  description,
  jurisdiction,
  applicable_facility_types,
  authority_code,
  source_url,
  regulatory_basis,
  required_supporting_documents,
  official_application_url
) as (
  values
    (
      'WB_CE_DIAGNOSTIC_LAB_STARTUP',
      'West Bengal clinical-establishment licence: startup documents (draft)',
      'The Department publishes a supporting-documents checklist. The candidate documents below are drawn from that official checklist, but the published copy must be checked against the current application and the 2025 amendment. This is a preparation aid, not a complete or approved legal list.',
      'West Bengal',
      array['Diagnostic laboratory']::text[],
      'WB_HFW',
      'https://ce.wb.gov.in/login.do',
      'West Bengal Clinical Establishments (Registration, Regulation and Transparency) Act and Rules; current consolidated requirements require reviewer confirmation.',
      array[
        'Current clinical-establishment application form and applicant/facility particulars',
        'Trade licence certificate',
        'Pollution-clearance certificate, if applicable to the premises and activities',
        'Clinical-waste / biomedical-waste disposal agreement or authorised disposal arrangement',
        'Current fee/rate chart for services offered',
        'Affidavit confirming the accuracy of information in the application',
        'Applicable professional registration certificates for clinical staff',
        'Applicant/licensee photo identity and address proof',
        'Premises ownership deed or the occupancy/rental documents requested for the premises',
        'Staff appointment and joining letters, where requested',
        'Electrical-installation records, where requested',
        'Entity formation papers such as Memorandum and Articles of Association, if applicable',
        'Other items on the current official checklist, to be confirmed by the reviewer'
      ]::text[],
      'https://ce.wb.gov.in/login.do'
    ),
    (
      'WB_BMW_DIAGNOSTIC_LAB_STARTUP',
      'West Bengal biomedical-waste authorisation (draft)',
      'WBPCB identifies pathological laboratories among biomedical-waste occupiers and describes an authorisation process. Confirm the laboratory’s waste streams and the current consent/application sequence before treating this as applicable.',
      'West Bengal',
      array['Diagnostic laboratory']::text[],
      'WBPCB',
      'https://www.wbpcb.gov.in/biomedical-waste-authorisation',
      'Bio-Medical Waste Management Rules, 2016 and the current WBPCB authorisation process; reviewer confirmation required.',
      array[
        'Completed online WBPCB biomedical-waste authorisation application',
        'Biomedical-waste categories and estimated quantities',
        'Description of collection, segregation, storage, and treatment/disposal arrangements',
        'Agreement or service details for an authorised common biomedical-waste treatment facility, if using off-site treatment',
        'Consent to Establish / Consent to Operate records where applicable to the project and stage',
        'Signed application, forwarding letter, and fee challan if WBPCB directs hard-copy submission'
      ]::text[],
      'https://www.wbpcb.gov.in/biomedical-waste-authorisation'
    ),
    (
      'WB_CE_DIAGNOSTIC_LAB_FIRE_SAFETY',
      'West Bengal clinical-establishment fire-safety evidence (draft)',
      'The 2017 West Bengal Clinical Establishment Rules describe fire-safety evidence or an affidavit/self-declaration in the prescribed form. Confirm the current rule text and Form III after the 2025 amendment and establish which route applies to this premises.',
      'West Bengal',
      array['Diagnostic laboratory']::text[],
      'WB_HFW',
      'https://www.wbhealth.gov.in/FileServer/MigratedFiles/uploaded_files/eodb/v)_Acts_Rules_-_West_Bengal_Clinical_Establishment_(Registration,_Regulation_and_Transparency)_Rules,_2017.pdf',
      'West Bengal Clinical Establishment Rules, 2017 fire-safety provisions, subject to current amendments and premises-specific requirements.',
      array[
        'Fire Services authorisation/licence/NOC, if obtained or required for the premises',
        'Alternatively, the prescribed Form III fire-safety affidavit/self-declaration where the current rules permit it',
        'Premises/site plans and other documents requested for any separate Fire Services application'
      ]::text[],
      'https://wbfes.gov.in/Grant_of_Fire_License?language=en'
    ),
    (
      'IN_AERB_DIAGNOSTIC_LAB_XRAY',
      'AERB eLORA licence for diagnostic X-ray equipment (conditional draft)',
      'Only consider this item if the laboratory provides medical diagnostic X-ray imaging or uses X-ray equipment (for example, radiography, CT, or mammography). It does not apply merely because the facility is a diagnostic laboratory.',
      'India',
      array['Diagnostic laboratory']::text[],
      'AERB',
      'https://aerb.gov.in/english/regulatory-facilities/radiation-facilities/application-in-medicine/diagnostic-radiology',
      'Atomic Energy Act, 1962 and Atomic Energy (Radiation Protection) Rules, 2004; modality-specific applicability and current eLORA steps require reviewer confirmation.',
      array[
        'eLORA institution/facility registration and the applicable AERB licence/registration for each X-ray modality',
        'Equipment particulars and current equipment licence/registration records',
        'X-ray-room layout and shielding drawings/details required for the modality',
        'Radiological Safety Officer designation/approval where required for the equipment category'
      ]::text[],
      'https://aerb.gov.in/english/elora'
    )
)
insert into public.regulatory_requirements (
  requirement_id,
  title,
  description,
  jurisdiction,
  applicable_facility_types,
  issuing_authority_id,
  regulatory_basis,
  source_id,
  required_supporting_documents,
  official_application_url,
  verification_url,
  source_status,
  human_review_status
)
select
  candidate.requirement_id,
  candidate.title,
  candidate.description,
  candidate.jurisdiction,
  candidate.applicable_facility_types,
  authority.id,
  candidate.regulatory_basis,
  source.id,
  candidate.required_supporting_documents,
  candidate.official_application_url,
  candidate.source_url,
  'unknown',
  'needs_research'
from checklist_candidates candidate
join public.regulatory_authorities authority on authority.code = candidate.authority_code
join public.regulatory_sources source on source.official_source_url = candidate.source_url
where not exists (
  select 1
  from public.regulatory_requirements existing
  where existing.requirement_id = candidate.requirement_id
);

commit;
