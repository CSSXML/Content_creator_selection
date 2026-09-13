begin;
create table if not exists public.site_translations (
 id integer primary key check(id=1),revision integer not null default 0,
 catalog jsonb not null default '{"version":1,"locales":{"zh-TW":{},"en":{}}}',
 updated_at timestamptz not null default now(),updated_by uuid references public.profiles(id) on delete set null,updated_by_environment text
);
insert into public.site_translations(id) values(1) on conflict do nothing;
alter table public.site_translations enable row level security;
revoke all on public.site_translations from public,anon,authenticated;
grant all on public.site_translations to service_role;
create or replace function public.save_site_translations(p_revision integer,p_catalog jsonb,p_actor uuid,p_environment text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare saved jsonb;
begin
 if p_actor is not null and not exists(select 1 from public.profiles where id=p_actor and role='admin' and is_active) then raise insufficient_privilege;end if;
 if p_actor is null and nullif(trim(p_environment),'') is null then raise insufficient_privilege;end if;
 update public.site_translations set catalog=p_catalog,revision=revision+1,updated_at=now(),updated_by=p_actor,updated_by_environment=p_environment where id=1 and revision=p_revision
 returning jsonb_build_object('revision',revision,'catalog',catalog) into saved;
 return saved;
end $$;
revoke all on function public.save_site_translations(integer,jsonb,uuid,text) from public,anon,authenticated;
grant execute on function public.save_site_translations(integer,jsonb,uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
