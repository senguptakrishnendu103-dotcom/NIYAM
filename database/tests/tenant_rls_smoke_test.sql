-- Replace each quoted placeholder with fixture IDs/paths from two test accounts.
-- Create one facility and upload one PDF for each account before running.
begin;
set local role authenticated;

select set_config('request.jwt.claim.sub', 'USER_A_UUID', true);
do $$
declare
  affected integer;
begin
  if not exists (select 1 from public.facilities where id = 'FACILITY_A_UUID'::uuid) then
    raise exception 'User A cannot read their own facility';
  end if;
  if not exists (select 1 from public.facility_members where facility_id = 'FACILITY_A_UUID'::uuid and user_id = 'USER_A_UUID'::uuid and role = 'owner') then
    raise exception 'Facility creator was not assigned owner role';
  end if;
  if exists (select 1 from public.facilities where id = 'FACILITY_B_UUID'::uuid) then
    raise exception 'User A can read User B facility';
  end if;
  if not exists (select 1 from public.uploaded_documents where storage_path = 'DOCUMENT_A_PATH') then
    raise exception 'User A cannot read their own document metadata';
  end if;
  if exists (select 1 from public.uploaded_documents where storage_path = 'DOCUMENT_B_PATH') then
    raise exception 'User A can read User B document metadata';
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'niyam-documents' and name = 'DOCUMENT_B_PATH') then
    raise exception 'User A can read User B private storage object';
  end if;

  update public.facilities set name = 'Unauthorised change' where id = 'FACILITY_B_UUID'::uuid;
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'User A modified User B facility';
  end if;
end
$$;

select set_config('request.jwt.claim.sub', 'USER_B_UUID', true);
do $$
begin
  if not exists (select 1 from public.facilities where id = 'FACILITY_B_UUID'::uuid) then
    raise exception 'User B cannot read their own facility';
  end if;
  if not exists (select 1 from public.facility_members where facility_id = 'FACILITY_B_UUID'::uuid and user_id = 'USER_B_UUID'::uuid and role = 'owner') then
    raise exception 'Facility creator was not assigned owner role for User B';
  end if;
  if exists (select 1 from public.facilities where id = 'FACILITY_A_UUID'::uuid) then
    raise exception 'User B can read User A facility';
  end if;
  if not exists (select 1 from public.uploaded_documents where storage_path = 'DOCUMENT_B_PATH') then
    raise exception 'User B cannot read their own document metadata';
  end if;
  if exists (select 1 from public.uploaded_documents where storage_path = 'DOCUMENT_A_PATH') then
    raise exception 'User B can read User A document metadata';
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'niyam-documents' and name = 'DOCUMENT_A_PATH') then
    raise exception 'User B can read User A private storage object';
  end if;
end
$$;

rollback;
