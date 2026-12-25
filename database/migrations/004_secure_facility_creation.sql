begin;

create or replace function public.create_facility_for_current_user(p_facility jsonb)
returns setof public.facilities
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception using
      errcode = '42501',
      message = 'An authenticated Supabase user is required to create a facility';
  end if;

  if p_facility is null or pg_catalog.jsonb_typeof(p_facility) is distinct from 'object' then
    raise exception using
      errcode = '22023',
      message = 'Facility data must be a JSON object';
  end if;

  return query
  insert into public.facilities (
    name,
    facility_type,
    state,
    city,
    district,
    address,
    registration_number,
    organisation_size,
    ownership_type,
    bed_capacity,
    services,
    equipment,
    staffing,
    relevant_compliance_areas,
    contact_name,
    contact_email,
    owner_id
  )
  select
    facility_data.name,
    facility_data.facility_type,
    facility_data.state,
    facility_data.city,
    facility_data.district,
    facility_data.address,
    facility_data.registration_number,
    facility_data.organisation_size,
    facility_data.ownership_type,
    facility_data.bed_capacity,
    facility_data.services,
    facility_data.equipment,
    facility_data.staffing,
    facility_data.relevant_compliance_areas,
    facility_data.contact_name,
    facility_data.contact_email,
    current_user_id
  from pg_catalog.jsonb_populate_record(
    null::public.facilities,
    p_facility - array['id', 'owner_id', 'created_at', 'updated_at']
  ) as facility_data
  on conflict (owner_id) do update set
    name = excluded.name,
    facility_type = excluded.facility_type,
    state = excluded.state,
    city = excluded.city,
    district = excluded.district,
    address = excluded.address,
    registration_number = excluded.registration_number,
    organisation_size = excluded.organisation_size,
    ownership_type = excluded.ownership_type,
    bed_capacity = excluded.bed_capacity,
    services = excluded.services,
    equipment = excluded.equipment,
    staffing = excluded.staffing,
    relevant_compliance_areas = excluded.relevant_compliance_areas,
    contact_name = excluded.contact_name,
    contact_email = excluded.contact_email
  returning *;
end;
$$;

revoke all on function public.create_facility_for_current_user(jsonb) from public, anon, authenticated;
grant execute on function public.create_facility_for_current_user(jsonb) to authenticated;

commit;
