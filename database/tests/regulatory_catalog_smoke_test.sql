-- Replace NON_REVIEWER_USER_UUID with an existing non-reviewer Supabase user ID.
-- Apply migrations 001 and 002 before running this script in the Supabase SQL Editor.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'NON_REVIEWER_USER_UUID', true);

do $$
begin
  if public.is_regulatory_reviewer() then
    raise exception 'A normal user was unexpectedly granted regulatory reviewer access';
  end if;

  if not exists (
    select 1
    from public.regulatory_sources
    where official_source_url = 'https://ce.wb.gov.in/viewYourLicense.jsp'
      and human_review_status = 'needs_research'
      and verification_status = 'unverified'
  ) then
    raise exception 'The Clinical Establishment lookup source is missing or incorrectly approved';
  end if;

  begin
    insert into public.regulatory_sources (
      title, official_source_url, jurisdiction, source_type
    ) values (
      'Unauthorized test source',
      'https://example.invalid/unauthorized',
      'West Bengal',
      'portal'
    );
    raise exception 'A non-reviewer unexpectedly inserted a regulatory source';
  exception
    when insufficient_privilege then null;
  end;
end
$$;

rollback;
