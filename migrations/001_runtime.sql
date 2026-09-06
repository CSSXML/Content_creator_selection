-- Apply manually AFTER the existing all.sql. Transactional and repeatable.
-- Preserves business rows. Never run from npm build, Pages or GitHub automation.
begin;
alter table public.deals add column if not exists risk_flags text[] not null default '{}';
alter table public.base_price_rules add column if not exists score_bands jsonb;
create table if not exists public.system_score_rules (
  id integer primary key check (id = 1),
  value_bands jsonb not null,
  risk_check_items jsonb not null default '[]'
);
insert into public.system_score_rules values (1,
 '[{"ratio":0,"score":0},{"ratio":0.5,"score":30},{"ratio":0.8,"score":60},{"ratio":1,"score":80},{"ratio":1.2,"score":100}]',
 '[{"key":"unlimited_revision","label":"修改次數無上限","enabled":true,"deduction":20},{"key":"perpetual_license","label":"永久授權","enabled":true,"deduction":25},{"key":"late_payment","label":"付款條件不明","enabled":true,"deduction":15}]') on conflict do nothing;
alter table public.system_score_rules enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='system_score_rules' and policyname='rules_read') then
    create policy rules_read on public.system_score_rules for select to authenticated using (public.is_active_self(auth.uid()));
  end if;
end $$;
grant select on public.system_score_rules to authenticated;
grant all on public.system_score_rules to service_role;

create table if not exists public.login_accounts (
 owner_id uuid primary key references public.profiles(id) on delete cascade,
 username text not null unique check (username ~ '^[a-z0-9_]{3,32}$')
);
alter table public.login_accounts enable row level security;
revoke all on public.login_accounts from public, anon, authenticated;
grant all on public.login_accounts to service_role;
create or replace function public.resolve_login_email(p_identifier text) returns text
language sql stable security definer set search_path='' as $$
 select u.email::text from auth.users u join public.profiles p on p.id=u.id
 left join public.login_accounts a on a.owner_id=u.id
 where p.is_active and (lower(u.email)=lower(btrim(p_identifier)) or a.username=lower(btrim(p_identifier))) limit 1;
$$;
revoke all on function public.resolve_login_email(text) from public, anon, authenticated;
grant execute on function public.resolve_login_email(text) to service_role;

-- Restrictive policies add active-owner checks to the existing permissive policies.
do $$ declare t text; begin
 foreach t in array array['member_avatars','creator_context','creator_preferences','base_price_rules','sponsors','note_categories','sponsor_notes','deals','deal_status_history','offer_versions','deal_decisions','deal_outcomes','deal_photos','personal_score_weights','deal_scores','sponsor_scores'] loop
   execute format('revoke all on public.%I from anon',t);
   execute format('grant select, insert, update, delete on public.%I to authenticated, service_role',t);
   if not exists (select 1 from pg_policies where schemaname='public' and tablename=t and policyname='active_owner_guard') then
     execute format('create policy active_owner_guard on public.%I as restrictive for all to authenticated using (public.is_active_self(owner_id)) with check (public.is_active_self(owner_id))', t);
   end if;
 end loop;
end $$;
revoke insert,update,delete on public.member_avatars,public.deal_photos,public.deal_status_history,public.offer_versions,public.deal_scores,public.sponsor_scores from authenticated;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update(nickname,professional_tags) on public.profiles to authenticated;
grant all on public.profiles,public.system_score_weights,public.email_jobs,public.login_challenges to service_role;
grant select on public.system_score_weights to authenticated;
revoke all on public.email_jobs, public.login_challenges from anon, authenticated;
create or replace function public.enforce_profile_role_immutable() returns trigger language plpgsql as $$
begin
 if (new.role is distinct from old.role or new.is_active is distinct from old.is_active)
    and current_user not in ('postgres','service_role') then
   raise exception 'Role changes require the trusted administration endpoint';
 end if;
 return new;
end $$;
-- This existing helper must obey RLS, even when called directly by a member.
alter function public.get_effective_score_weights(uuid) security invoker;

create table if not exists public.api_rate_limits (
 key text primary key, window_start timestamptz not null, hits integer not null
);
alter table public.api_rate_limits enable row level security;
revoke all on public.api_rate_limits from public, anon, authenticated;
grant all on public.api_rate_limits to service_role;
create or replace function public.take_rate_limit(p_key text,p_limit integer,p_seconds integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare n integer; begin
 insert into public.api_rate_limits(key,window_start,hits) values(p_key,now(),1)
 on conflict(key) do update set
 hits=case when public.api_rate_limits.window_start < now()-make_interval(secs=>p_seconds) then 1 else public.api_rate_limits.hits+1 end,
 window_start=case when public.api_rate_limits.window_start < now()-make_interval(secs=>p_seconds) then now() else public.api_rate_limits.window_start end
 returning hits into n;
 return n <= p_limit;
end $$;
create or replace function public.consume_challenge(p_id uuid,p_binding text,p_hash text) returns boolean
language plpgsql security definer set search_path='' as $$
declare saved text; deadline timestamptz; begin
 update public.login_challenges set consumed=true,consumed_at=now()
 where id=p_id and binding_hash=p_binding and not consumed
 returning code_hash,expires_at into saved,deadline;
 return coalesce(saved=p_hash and deadline>now(),false);
end $$;

-- Atomic reservation: every upload locks its own case before allocating one of four slots.
create or replace function public.reserve_photo(p_owner uuid,p_deal uuid,p_id uuid,p_size integer,p_mime text)
returns public.deal_photos language plpgsql security definer set search_path='' as $$
declare s integer; result public.deal_photos; begin
 perform 1 from public.deals where id=p_deal and owner_id=p_owner for update;
 if not found then raise exception 'Case not found'; end if;
 select v into s from generate_series(1,4) v where not exists(select 1 from public.deal_photos where deal_id=p_deal and slot=v) order by v limit 1;
 if s is null then raise exception 'PHOTO_LIMIT'; end if;
 insert into public.deal_photos(id,deal_id,owner_id,storage_path,byte_size,mime_type,slot)
 values(p_id,p_deal,p_owner,p_owner||'/'||p_deal||'/'||p_id,p_size,p_mime,s) returning * into result;
 return result;
end $$;

create table if not exists public.member_requests (
 id uuid primary key, email text not null unique, username text not null unique,
 nickname text not null, desired_role text not null check(desired_role in ('member','admin')),
 member_id uuid references auth.users(id), created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now()
);
alter table public.member_requests enable row level security;
revoke all on public.member_requests from public,anon,authenticated;
grant all on public.member_requests to service_role;
create or replace function public.find_auth_user(p_email text) returns uuid
language sql stable security definer set search_path='' as $$ select id from auth.users where lower(email)=lower(p_email) limit 1 $$;
create or replace function public.finish_member(p_request uuid,p_user uuid) returns void
language plpgsql security definer set search_path='' as $$
declare r public.member_requests; begin
 select * into strict r from public.member_requests where id=p_request for update;
 if r.member_id is not null and r.member_id<>p_user then raise exception 'Request mismatch'; end if;
 if not exists(select 1 from auth.users where id=p_user and lower(email)=r.email) then raise exception 'Email mismatch'; end if;
 insert into public.profiles(id,nickname,role) values(p_user,r.nickname,r.desired_role) on conflict(id) do nothing;
 insert into public.login_accounts(owner_id,username) values(p_user,r.username) on conflict(owner_id) do nothing;
 if not exists(select 1 from public.login_accounts where owner_id=p_user and username=r.username) then raise exception 'Username mismatch'; end if;
 update public.member_requests set member_id=p_user where id=p_request;
end $$;

-- Preserve an immutable input version whenever the case input changes.
create or replace function public.capture_offer_version() returns trigger
language plpgsql security definer set search_path='' as $$
declare v integer; begin
 if tg_op='INSERT' or (to_jsonb(new)-'updated_at') is distinct from (to_jsonb(old)-'updated_at') then
  select coalesce(max(version_number),0)+1 into v from public.offer_versions where deal_id=new.id;
  insert into public.offer_versions(deal_id,owner_id,version_number,raw_input,confirmed_conditions)
  values(new.id,new.owner_id,v,new.offer_raw_text,to_jsonb(new)-'offer_raw_text');
 end if;
 return new;
end $$;
do $$ begin
 if not exists(select 1 from pg_trigger where tgname='trg_capture_offer_version' and tgrelid='public.deals'::regclass) then
 create trigger trg_capture_offer_version after insert or update on public.deals for each row execute function public.capture_offer_version();
 end if;
end $$;

-- Keep all privileged RPCs server-only (Postgres functions otherwise default to PUBLIC execute).
revoke all on function public.take_rate_limit(text,integer,integer),public.consume_challenge(uuid,text,text),public.reserve_photo(uuid,uuid,uuid,integer,text),public.find_auth_user(text),public.finish_member(uuid,uuid) from public,anon,authenticated;
grant execute on function public.take_rate_limit(text,integer,integer),public.consume_challenge(uuid,text,text),public.reserve_photo(uuid,uuid,uuid,integer,text),public.find_auth_user(text),public.finish_member(uuid,uuid) to service_role;

-- Add buckets if missing; do not change or delete any existing bucket/object.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('pic','pic',false,2000000,array['image/jpeg','image/png','image/webp']),
       ('photo','photo',false,2000000,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
do $$ begin
 if exists(select 1 from storage.buckets where id in ('pic','photo') and public) then
  raise exception 'pic/photo must be private. Review existing bucket settings before applying migration.';
 end if;
end $$;
-- Case deletion is explicit and scoped. Photos must be removed first, under the same case lock used by uploads.
create or replace function public.delete_empty_case(p_owner uuid,p_deal uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.deals where id=p_deal and owner_id=p_owner for update;
 if not found then raise exception 'Case not found'; end if;
 if exists(select 1 from public.deal_photos where deal_id=p_deal) then raise exception 'Remove photos first'; end if;
 delete from public.deals where id=p_deal and owner_id=p_owner;
end $$;
revoke delete on public.deals from authenticated;
revoke all on function public.delete_empty_case(uuid,uuid) from public,anon,authenticated;
grant execute on function public.delete_empty_case(uuid,uuid) to service_role;
-- Image content is available only through the authenticated Workers path and signed URLs.
-- Restrictive policy also protects against old permissive Storage policies.
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='counter_server_managed_media') then
  create policy counter_server_managed_media on storage.objects as restrictive for all to anon,authenticated
  using (bucket_id not in ('pic','photo')) with check (bucket_id not in ('pic','photo'));
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='profiles' and policyname='profile_self_update_guard') then
  create policy profile_self_update_guard on public.profiles as restrictive for update to authenticated
  using (public.is_active_self(id)) with check (public.is_active_self(id));
 end if;
end $$;
commit;
