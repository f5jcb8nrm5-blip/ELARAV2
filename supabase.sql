-- ELARA V2 - multi-user scheduling schema
-- Run this entire file in Supabase SQL Editor.
-- It replaces the original prototype scheduling tables.

create extension if not exists pgcrypto;

-- Remove original prototype objects so the V2 schema can be installed cleanly.
drop table if exists public.schedule_weeks cascade;
drop table if exists public.availability cascade;
drop table if exists public.company_members cascade;
drop table if exists public.shifts cascade;
drop table if exists public.employees cascade;
drop table if exists public.companies cascade;
drop table if exists public.businesses cascade;

drop function if exists public.create_company(text,text,text) cascade;
drop function if exists public.join_company_by_code(text,text,text) cascade;
drop function if exists public.is_company_member(uuid) cascade;
drop function if exists public.is_company_owner(uuid) cascade;
drop function if exists public.employee_business(uuid) cascade;
drop function if exists public.is_business_owner(uuid) cascade;

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  join_code text not null unique,
  timezone text not null default 'America/New_York',
  created_at timestamptz not null default now()
);

create table public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','employee')),
  display_name text not null,
  job_title text not null default 'Employee',
  created_at timestamptz not null default now(),
  unique(company_id,user_id)
);

create table public.availability (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  member_id uuid not null references public.company_members(id) on delete cascade,
  day_of_week smallint not null check(day_of_week between 1 and 7),
  is_available boolean not null default true,
  start_time time,
  end_time time,
  updated_at timestamptz not null default now(),
  unique(member_id,day_of_week),
  constraint availability_time_order check (
    (is_available=false and start_time is null and end_time is null)
    or
    (is_available=true and start_time is not null and end_time is not null and end_time > start_time)
  )
);

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  member_id uuid not null references public.company_members(id) on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  role text not null default 'Employee',
  location text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shift_time_order check (end_time > start_time)
);

create table public.schedule_weeks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  week_start date not null,
  published boolean not null default false,
  published_at timestamptz,
  unique(company_id,week_start)
);

create index company_members_user_idx on public.company_members(user_id);
create index company_members_company_idx on public.company_members(company_id);
create index availability_company_idx on public.availability(company_id);
create index shifts_company_date_idx on public.shifts(company_id,date);

alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.availability enable row level security;
alter table public.shifts enable row level security;
alter table public.schedule_weeks enable row level security;

create or replace function public.is_company_member(cid uuid)
returns boolean
language sql stable security definer set search_path=public
as $$
  select exists(select 1 from public.company_members where company_id=cid and user_id=auth.uid());
$$;

create or replace function public.is_company_owner(cid uuid)
returns boolean
language sql stable security definer set search_path=public
as $$
  select exists(select 1 from public.company_members where company_id=cid and user_id=auth.uid() and role='owner');
$$;

-- Generate a short readable code. Collision protection is handled in create_company.
create or replace function public.random_join_code()
returns text
language plpgsql
volatile
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := '';
  i int;
begin
  for i in 1..6 loop
    result := result || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return result;
end;
$$;

create or replace function public.create_company(company_name text, member_name text, member_job_title text default 'Owner')
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  cid uuid;
  code text;
  tries int := 0;
begin
  if auth.uid() is null then raise exception 'You must be signed in.'; end if;
  if trim(company_name) = '' or trim(member_name) = '' then raise exception 'Company name and your name are required.'; end if;
  if exists(select 1 from public.company_members where user_id=auth.uid()) then raise exception 'This account already belongs to a company.'; end if;

  loop
    code := public.random_join_code();
    exit when not exists(select 1 from public.companies where join_code=code);
    tries := tries + 1;
    if tries > 20 then raise exception 'Could not generate a join code. Please try again.'; end if;
  end loop;

  insert into public.companies(owner_id,name,join_code)
  values(auth.uid(),trim(company_name),code)
  returning id into cid;

  insert into public.company_members(company_id,user_id,role,display_name,job_title)
  values(cid,auth.uid(),'owner',trim(member_name),coalesce(nullif(trim(member_job_title),''),'Owner'));

  return jsonb_build_object('company_id',cid,'company_name',trim(company_name),'join_code',code);
end;
$$;

create or replace function public.join_company_by_code(company_code text, member_name text, member_job_title text default 'Employee')
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  cid uuid;
  cname text;
begin
  if auth.uid() is null then raise exception 'You must be signed in.'; end if;
  if trim(member_name) = '' then raise exception 'Your name is required.'; end if;
  if exists(select 1 from public.company_members where user_id=auth.uid()) then raise exception 'This account already belongs to a company.'; end if;

  select id,name into cid,cname from public.companies where upper(join_code)=upper(trim(company_code));
  if cid is null then raise exception 'Company code not found.'; end if;

  insert into public.company_members(company_id,user_id,role,display_name,job_title)
  values(cid,auth.uid(),'employee',trim(member_name),coalesce(nullif(trim(member_job_title),''),'Employee'));

  return jsonb_build_object('company_id',cid,'company_name',cname);
end;
$$;

grant execute on function public.create_company(text,text,text) to authenticated;
grant execute on function public.join_company_by_code(text,text,text) to authenticated;

-- Companies: members can read their company; owners can update it.
create policy "members read company" on public.companies
for select to authenticated
using (public.is_company_member(id));
create policy "owners update company" on public.companies
for update to authenticated
using (public.is_company_owner(id))
with check (public.is_company_owner(id));

-- Memberships: owners can see the company roster; employees can read only their own membership row.
-- Membership creation only happens through secure functions.
create policy "owners read company roster and members read self" on public.company_members
for select to authenticated
using (public.is_company_owner(company_id) or user_id=auth.uid());

-- Availability: owners can read the whole team; employees can read and manage only their own rows.
create policy "owners read team availability and employees read own" on public.availability
for select to authenticated
using (
  public.is_company_owner(company_id)
  or exists(select 1 from public.company_members m where m.id=member_id and m.user_id=auth.uid() and m.company_id=company_id)
);
create policy "employees insert own availability" on public.availability
for insert to authenticated
with check (
  public.is_company_member(company_id)
  and exists(select 1 from public.company_members m where m.id=member_id and m.user_id=auth.uid() and m.company_id=company_id)
);
create policy "employees update own availability" on public.availability
for update to authenticated
using (
  public.is_company_owner(company_id)
  or exists(select 1 from public.company_members m where m.id=member_id and m.user_id=auth.uid() and m.company_id=company_id)
)
with check (
  public.is_company_owner(company_id)
  or exists(select 1 from public.company_members m where m.id=member_id and m.user_id=auth.uid() and m.company_id=company_id)
);

-- Shifts: owners can create/edit/delete. Employees can read only their own shifts after that week is published.
create policy "owners read all shifts employees read published own shifts" on public.shifts
for select to authenticated
using (
  public.is_company_owner(company_id)
  or (
    exists(select 1 from public.company_members m where m.id=member_id and m.user_id=auth.uid() and m.company_id=company_id)
    and exists(
      select 1 from public.schedule_weeks sw
      where sw.company_id=shifts.company_id
        and sw.week_start=date_trunc('week',shifts.date::timestamp)::date
        and sw.published=true
    )
  )
);
create policy "owners insert shifts" on public.shifts
for insert to authenticated
with check (public.is_company_owner(company_id));
create policy "owners update shifts" on public.shifts
for update to authenticated
using (public.is_company_owner(company_id))
with check (public.is_company_owner(company_id));
create policy "owners delete shifts" on public.shifts
for delete to authenticated
using (public.is_company_owner(company_id));

-- Publishing state.
create policy "members read schedule status" on public.schedule_weeks
for select to authenticated
using (public.is_company_member(company_id));
create policy "owners insert schedule status" on public.schedule_weeks
for insert to authenticated
with check (public.is_company_owner(company_id));
create policy "owners update schedule status" on public.schedule_weeks
for update to authenticated
using (public.is_company_owner(company_id))
with check (public.is_company_owner(company_id));
