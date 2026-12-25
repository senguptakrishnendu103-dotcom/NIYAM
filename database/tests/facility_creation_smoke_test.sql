-- Replace TEST_USER_UUID with an existing Supabase auth.users ID.
-- Apply migrations 001 through 004 before running this script in the Supabase SQL Editor.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'TEST_USER_UUID', true);

do $$
declare
  created_owner_id uuid;
begin
  select owner_id
  into created_owner_id
  from public.create_facility_for_current_user(
    jsonb_build_object(
      'name', 'NIYAM facility creation smoke test',
      'facility_type', 'Clinic',
      'state', 'Test State',
      'city', 'Test City',
      'address', 'Test address',
      'organisation_size', 'Small',
      'relevant_compliance_areas', jsonb_build_array(),
      'contact_name', 'Test User',
      'contact_email', 'test@example.invalid',
      'services', '{}'::jsonb,
      'equipment', '{}'::jsonb,
      'staffing', '{}'::jsonb,
      'owner_id', '00000000-0000-0000-0000-000000000000'
    )
  );

  if created_owner_id is distinct from auth.uid() then
    raise exception 'The facility owner must always be the authenticated user';
  end if;
end
$$;

rollback;
