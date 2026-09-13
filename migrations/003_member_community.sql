begin;
alter table public.profiles add column if not exists follower_count bigint check(follower_count between 0 and 1000000000000);
alter table public.creator_context add column if not exists fan_demographics jsonb;
alter table public.creator_context alter column production_cost type text using production_cost::text;
comment on column public.creator_context.production_cost is '投入成本：會員自由輸入文字，不能直接當作數字報價比較';
-- Keep legacy professional_tags/account_handle/current_audience for historical compatibility.
create table if not exists public.member_friendships (
 id uuid primary key default gen_random_uuid(),
 requester_id uuid not null references public.profiles(id) on delete cascade,
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted','declined')),
 created_at timestamptz not null default now(),responded_at timestamptz,
 check(requester_id<>recipient_id)
);
create unique index if not exists member_friendships_pair on public.member_friendships(least(requester_id,recipient_id),greatest(requester_id,recipient_id));
create index if not exists member_friendships_recipient on public.member_friendships(recipient_id,created_at desc);
create index if not exists member_friendships_requester on public.member_friendships(requester_id,created_at desc);
create table if not exists public.member_messages (
 id bigint generated always as identity primary key,
 friendship_id uuid not null references public.member_friendships(id) on delete cascade,
 sender_id uuid not null references public.profiles(id) on delete cascade,
 content text not null check(length(trim(content)) between 1 and 2000),
 client_id uuid not null,
 created_at timestamptz not null default now(),
 unique(sender_id,client_id)
);
create index if not exists member_messages_thread on public.member_messages(friendship_id,id desc);
alter table public.member_friendships enable row level security;
alter table public.member_messages enable row level security;
revoke all on public.member_friendships,public.member_messages from public,anon,authenticated;
revoke all on sequence public.member_messages_id_seq from public,anon,authenticated;
grant all on public.member_friendships,public.member_messages to service_role;
grant usage,select on sequence public.member_messages_id_seq to service_role;

-- Only the authenticated Worker can supply p_owner. Never expose this RPC to member JWTs.
create or replace function public.member_community(p_owner uuid,p_action text,p_input jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; relation public.member_friendships; target uuid; offset_value integer; query_text text;
begin
 if not exists(select 1 from public.profiles where id=p_owner and is_active) then raise insufficient_privilege; end if;
 offset_value=coalesce((p_input->>'offset')::integer,0);
 if offset_value<0 or offset_value>10000 then raise invalid_parameter_value; end if;
 if p_action='search' then
  query_text=trim(coalesce(p_input->>'query',''));
  if query_text is null or length(query_text)>100 then raise invalid_parameter_value; end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select p.id,p.nickname,a.username,p.follower_count,c.platform,f.id as friendship_id,f.status,f.requester_id
   from public.profiles p join public.login_accounts a on a.owner_id=p.id
   left join public.creator_context c on c.owner_id=p.id
   left join public.member_friendships f on least(f.requester_id,f.recipient_id)=least(p_owner,p.id) and greatest(f.requester_id,f.recipient_id)=greatest(p_owner,p.id)
   where p.is_active and p.role='member' and p.id<>p_owner and (strpos(lower(a.username),lower(query_text))>0 or strpos(lower(coalesce(p.nickname,'')),lower(query_text))>0)
   order by a.username,p.id limit 100 offset offset_value
  ) r; return result;
 elsif p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select f.id as friendship_id,f.status,f.requester_id,f.created_at,p.id,p.nickname,a.username,p.follower_count,c.platform
   from public.member_friendships f
   join public.profiles p on p.id=case when f.requester_id=p_owner then f.recipient_id else f.requester_id end
   join public.login_accounts a on a.owner_id=p.id
   left join public.creator_context c on c.owner_id=p.id
   where p_owner in(f.requester_id,f.recipient_id) and p.is_active and f.status<>'declined'
   order by f.created_at desc,f.id limit 21 offset offset_value
  ) r;return result;
 elsif p_action='request' then
  target=(p_input->>'member_id')::uuid;
  if target=p_owner or not exists(select 1 from public.profiles where id=target and is_active) then raise insufficient_privilege;end if;
  insert into public.member_friendships(requester_id,recipient_id) values(p_owner,target) on conflict do nothing;
  select * into relation from public.member_friendships where least(requester_id,recipient_id)=least(p_owner,target) and greatest(requester_id,recipient_id)=greatest(p_owner,target);
  return jsonb_build_object('friendship_id',relation.id,'status',relation.status);
 elsif p_action in ('respond','messages','send') then
  select * into relation from public.member_friendships where id=(p_input->>'friendship_id')::uuid and p_owner in(requester_id,recipient_id) for update;
  if relation.id is null or not exists(select 1 from public.profiles where id=case when relation.requester_id=p_owner then relation.recipient_id else relation.requester_id end and is_active) then raise insufficient_privilege; end if;
  if p_action='respond' then
   if relation.recipient_id<>p_owner or relation.status<>'pending' then raise insufficient_privilege;end if;
   if p_input->>'accept' is null then raise invalid_parameter_value;end if;
   update public.member_friendships set status=case when (p_input->>'accept')::boolean then 'accepted' else 'declined' end,responded_at=now() where id=relation.id;
   return jsonb_build_object('ok',true);
  end if;
  if relation.status<>'accepted' then raise insufficient_privilege;end if;
  if p_action='send' then
   if length(trim(coalesce(p_input->>'content',''))) not between 1 and 2000 then raise invalid_parameter_value;end if;
   insert into public.member_messages(friendship_id,sender_id,content,client_id) values(relation.id,p_owner,trim(p_input->>'content'),(p_input->>'client_id')::uuid) on conflict(sender_id,client_id) do nothing;
   select to_jsonb(m) into result from public.member_messages m where sender_id=p_owner and client_id=(p_input->>'client_id')::uuid and friendship_id=relation.id;
   if result is null then raise insufficient_privilege;end if;
   return result;
  end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select id::text as id,sender_id,content,created_at from public.member_messages
   where friendship_id=relation.id and (p_input->>'before' is null or id<(p_input->>'before')::bigint)
   order by id desc limit 21
  ) r;return result;
 end if;
 raise invalid_parameter_value;
end $$;
revoke all on function public.member_community(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.member_community(uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
