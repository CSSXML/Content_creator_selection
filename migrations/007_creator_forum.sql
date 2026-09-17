begin;
create table if not exists public.creator_posts (
 id uuid primary key, author_id uuid not null references public.profiles(id),
 category text not null check(category in ('pricing','event','experience')),
 title text not null check(length(trim(title)) between 1 and 160),
 content text not null check(length(trim(content)) between 1 and 6000),
 event_date date,location text not null default '' check(length(location)<=200),organizer text not null default '' check(length(organizer)<=200),
 event_url text not null default '' check(length(event_url)<=1000 and (event_url='' or event_url ~ '^https?://')),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),deleted boolean not null default false,hidden boolean not null default false
);
create index if not exists creator_posts_feed on public.creator_posts(created_at desc,id) where not deleted and not hidden;
create table if not exists public.creator_comments (
 id uuid primary key,post_id uuid not null references public.creator_posts(id),author_id uuid not null references public.profiles(id),
 content text not null check(length(trim(content)) between 1 and 2000),created_at timestamptz not null default now(),deleted boolean not null default false
);
create index if not exists creator_comments_post on public.creator_comments(post_id,created_at,id);
create table if not exists public.creator_interests(post_id uuid not null references public.creator_posts(id),member_id uuid not null references public.profiles(id),primary key(post_id,member_id));
create table if not exists public.creator_reports(post_id uuid not null references public.creator_posts(id),reporter_id uuid not null references public.profiles(id),reason text not null check(length(trim(reason)) between 1 and 1000),created_at timestamptz not null default now(),resolved boolean not null default false,primary key(post_id,reporter_id));
alter table public.creator_posts enable row level security;
alter table public.creator_comments enable row level security;
alter table public.creator_interests enable row level security;
alter table public.creator_reports enable row level security;
revoke all on public.creator_posts,public.creator_comments,public.creator_interests,public.creator_reports from public,anon,authenticated;
grant all on public.creator_posts,public.creator_comments,public.creator_interests,public.creator_reports to service_role;
create or replace function public.creator_forum(p_owner uuid,p_action text,p_input jsonb default '{}',p_environment boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; target public.creator_posts; item_id uuid; offset_value integer; is_admin boolean;
begin
 if p_environment then
  if p_action not in ('reports','moderate') then raise insufficient_privilege;end if;
  is_admin=true;
 else
  select role='admin' into is_admin from public.profiles where id=p_owner and is_active;
  if not found then raise insufficient_privilege;end if;
 end if;
 offset_value=coalesce((p_input->>'offset')::integer,0);
 if offset_value<0 or offset_value>10000 then raise invalid_parameter_value;end if;
 if p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select p.*,a.nickname,
    (select count(*) from public.creator_interests i join public.profiles m on m.id=i.member_id and m.is_active where i.post_id=p.id) as interest_count,
    exists(select 1 from public.creator_interests i where i.post_id=p.id and i.member_id=p_owner) as interested
   from public.creator_posts p join public.profiles a on a.id=p.author_id and a.is_active
   where not p.deleted and not p.hidden and (p_input->>'category' is null or p.category=p_input->>'category')
   order by p.created_at desc,p.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='reports' then
  if not is_admin then raise insufficient_privilege;end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select x.*,p.title,p.content,p.deleted,p.hidden from public.creator_reports x join public.creator_posts p on p.id=x.post_id
   where not x.resolved order by x.created_at,x.post_id,x.reporter_id limit 21 offset offset_value
  )r;return result;
 elsif p_action='create' then
  insert into public.creator_posts(id,author_id,category,title,content,event_date,location,organizer,event_url)
   values((p_input->>'id')::uuid,p_owner,p_input->>'category',trim(p_input->>'title'),trim(p_input->>'content'),nullif(p_input->>'event_date','')::date,coalesce(p_input->>'location',''),coalesce(p_input->>'organizer',''),coalesce(p_input->>'event_url','')) on conflict(id) do nothing;
  if not exists(select 1 from public.creator_posts where id=(p_input->>'id')::uuid and author_id=p_owner) then raise insufficient_privilege;end if;
  return jsonb_build_object('ok',true);
 elsif p_action='remove-comment' then
  update public.creator_comments set deleted=true where id=(p_input->>'id')::uuid and author_id=p_owner;
  if not found then raise insufficient_privilege;end if;
  return jsonb_build_object('ok',true);
 end if;
 item_id=coalesce(p_input->>'post_id',p_input->>'id')::uuid;
 select * into target from public.creator_posts where id=item_id for update;
 if target.id is null then raise insufficient_privilege;end if;
 if p_action='moderate' then
  if not is_admin then raise insufficient_privilege;end if;
  if p_input->>'hide' is null then raise invalid_parameter_value;end if;
  update public.creator_posts set hidden=(p_input->>'hide')::boolean where id=item_id;
  update public.creator_reports set resolved=true where post_id=item_id;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='remove' then
  if target.author_id<>p_owner then raise insufficient_privilege;end if;
  update public.creator_posts set deleted=true where id=item_id;return jsonb_build_object('ok',true);
 end if;
 if target.deleted or target.hidden or not exists(select 1 from public.profiles where id=target.author_id and is_active) then raise insufficient_privilege;end if;
 if p_action='edit' then
  if target.author_id<>p_owner then raise insufficient_privilege;end if;
  update public.creator_posts set category=p_input->>'category',title=trim(p_input->>'title'),content=trim(p_input->>'content'),event_date=nullif(p_input->>'event_date','')::date,location=coalesce(p_input->>'location',''),organizer=coalesce(p_input->>'organizer',''),event_url=coalesce(p_input->>'event_url',''),updated_at=now() where id=item_id;
 elsif p_action='comments' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select c.id,c.author_id,c.content,c.created_at,a.nickname from public.creator_comments c join public.profiles a on a.id=c.author_id and a.is_active where c.post_id=item_id and not c.deleted order by c.created_at,c.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='comment' then
  insert into public.creator_comments(id,post_id,author_id,content) values((p_input->>'id')::uuid,item_id,p_owner,trim(p_input->>'content')) on conflict(id) do nothing;
  if not exists(select 1 from public.creator_comments where id=(p_input->>'id')::uuid and author_id=p_owner and post_id=item_id) then raise insufficient_privilege;end if;
 elsif p_action='interest' then
  if target.category<>'event' or p_input->>'interested' is null then raise invalid_parameter_value;end if;
  if (p_input->>'interested')::boolean then insert into public.creator_interests values(item_id,p_owner) on conflict do nothing;
  else delete from public.creator_interests where post_id=item_id and member_id=p_owner;end if;
 elsif p_action='report' then
  insert into public.creator_reports(post_id,reporter_id,reason) values(item_id,p_owner,trim(p_input->>'reason')) on conflict(post_id,reporter_id) do update set reason=excluded.reason,resolved=false,created_at=now();
 else raise invalid_parameter_value;
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.creator_forum(uuid,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.creator_forum(uuid,text,jsonb,boolean) to service_role;
notify pgrst,'reload schema';
commit;
