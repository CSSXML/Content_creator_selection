begin;
-- Environment administrators have no auth.users/profile row. Preserve their audit identity.
alter table public.member_requests alter column created_by drop not null;
alter table public.member_requests add column if not exists created_by_environment text;
commit;
