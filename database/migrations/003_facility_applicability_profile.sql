begin;

alter table public.facilities
  add column district text,
  add column ownership_type text
    check (ownership_type in ('government', 'private', 'trust_or_charitable', 'cooperative', 'other')),
  add column bed_capacity integer
    check (bed_capacity is null or bed_capacity >= 0),
  add column services jsonb not null default '{}'::jsonb
    check (jsonb_typeof(services) = 'object'),
  add column equipment jsonb not null default '{}'::jsonb
    check (jsonb_typeof(equipment) = 'object'),
  add column staffing jsonb not null default '{}'::jsonb
    check (jsonb_typeof(staffing) = 'object');

commit;
