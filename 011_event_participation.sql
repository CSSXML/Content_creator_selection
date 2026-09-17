begin;
-- Extend real member intent. Historical interests stay private until reconfirmed.
alter table public.creator_interests add column if not exists status text not null default 'interested' check(status in ('interested','going'));
alter table public.creator_interests add column if not exists public_visible boolean not null default false;
alter table public.creator_interests add column if not exists creator_roles text[] not null default '{}' check(cardinality(creator_roles)<=3 and creator_roles <@ array['UGC','KOC','KOL']::text[] and array_position(creator_roles,null) is null);
alter table public.creator_posts add column if not exists event_post_id uuid references public.creator_posts(id) on delete set null;
alter table public.creator_posts add column if not exists availability text not null default '' check(length(availability)<=200);
alter table public.creator_posts add column if not exists content_type text not null default '' check(length(content_type)<=160);
create index if not exists creator_posts_event_reference on public.creator_posts(event_post_id,category,created_at desc,id) where not deleted and not hidden;
create or replace function public.validate_community_event() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.event_post_id is null then return new;end if;
 if new.category not in ('create_together','experience') or new.id=new.event_post_id then raise check_violation;end if;
 if tg_op='UPDATE' then
  if new.event_post_id is not distinct from old.event_post_id then return new;end if;
 end if;
 perform 1 from public.creator_posts p join public.profiles a on a.id=p.author_id and a.is_active where p.id=new.event_post_id and p.category='event' and not p.hidden and not p.deleted for share of p;
 if not found then raise exception using errcode='23514',message='EVENT_UNAVAILABLE';end if;
 return new;
end $$;
revoke all on function public.validate_community_event() from public,anon,authenticated;
drop trigger if exists validate_community_event on public.creator_posts;
create trigger validate_community_event before insert or update of event_post_id,category on public.creator_posts for each row execute function public.validate_community_event();
create or replace function public.creator_forum(p_owner uuid,p_action text,p_input jsonb default '{}',p_environment boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; target public.creator_posts; item_id uuid; offset_value integer; is_admin boolean; roles text[];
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
 if p_action in ('create','edit','comment','attendance') then
  select coalesce(array_agg(value),array[]::text[]) into roles from jsonb_array_elements_text(coalesce(p_input->'creator_roles','[]'::jsonb));
  if cardinality(roles)>3 or not roles <@ array['UGC','KOC','KOL']::text[] or exists(select 1 from unnest(roles) v where v is null) or cardinality(roles)<>(select count(distinct v) from unnest(roles) v) then raise invalid_parameter_value;end if;
 end if;
 if p_input ? 'creator_role' and p_input->>'creator_role' not in ('UGC','KOC','KOL') then raise invalid_parameter_value;end if;
 if p_input ? 'event_mode' and p_input->>'event_mode' not in ('unspecified','offline','online','hybrid') then raise invalid_parameter_value;end if;
 if p_action in ('create','edit') and p_input->>'event_post_id' is not null then
  if p_input->>'category' not in ('create_together','experience') then raise invalid_parameter_value;end if;
 end if;
 if p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select p.*,a.nickname,
    (select count(*) from public.creator_interests i join public.profiles m on m.id=i.member_id and m.is_active where i.post_id=p.id and i.status='interested') as interest_count,
    exists(select 1 from public.creator_interests i where i.post_id=p.id and i.member_id=p_owner and i.status='interested') as interested
   from public.creator_posts p join public.profiles a on a.id=p.author_id and a.is_active
   where not p.deleted and not p.hidden and (p_input->>'category' is null or p.category=p_input->>'category')
    and (p_input->>'event_post_id' is null or p.event_post_id=(p_input->>'event_post_id')::uuid)
    and (p_input->>'creator_role' is null or p_input->>'creator_role'=any(p.creator_roles))
    and (coalesce(p_input->>'brand','')='' or strpos(lower(p.brand_name),lower(trim(p_input->>'brand')))>0)
    and (coalesce(p_input->>'event_name','')='' or strpos(lower(coalesce(nullif(p.event_name,''),p.title)),lower(trim(p_input->>'event_name')))>0)
    and (p_input->>'event_mode' is null or p.event_mode=p_input->>'event_mode')
   order by p.created_at desc,p.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='reports' then
  if not is_admin then raise insufficient_privilege;end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select x.*,p.title,p.content,p.deleted,p.hidden from public.creator_reports x join public.creator_posts p on p.id=x.post_id
   where not x.resolved order by x.created_at,x.post_id,x.reporter_id limit 21 offset offset_value
  )r;return result;
 elsif p_action='create' then
  insert into public.creator_posts(id,author_id,category,title,content,event_date,location,organizer,event_url,creator_roles,brand_name,event_name,event_mode,event_post_id,availability,content_type)
   values((p_input->>'id')::uuid,p_owner,p_input->>'category',trim(p_input->>'title'),trim(p_input->>'content'),nullif(p_input->>'event_date','')::date,coalesce(p_input->>'location',''),coalesce(p_input->>'organizer',''),coalesce(p_input->>'event_url',''),roles,trim(coalesce(p_input->>'brand_name','')),trim(coalesce(p_input->>'event_name','')),coalesce(p_input->>'event_mode','unspecified'),(p_input->>'event_post_id')::uuid,coalesce(p_input->>'availability',''),coalesce(p_input->>'content_type','')) on conflict(id) do nothing;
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
 if p_action in ('attendance','attendees') then
  if target.category<>'event' then raise invalid_parameter_value;end if;
  if p_action='attendance' then
   if not (p_input ? 'status') or (p_input->>'status' is not null and p_input->>'status' not in ('interested','going')) then raise invalid_parameter_value;end if;
   if p_input->>'status' is null then
    delete from public.creator_interests where post_id=item_id and member_id=p_owner;
   else
    insert into public.creator_interests(post_id,member_id,status,creator_roles,public_visible)
    values(item_id,p_owner,p_input->>'status',array(select jsonb_array_elements_text(coalesce(p_input->'creator_roles','[]'::jsonb))),true)
    on conflict(post_id,member_id) do update set status=excluded.status,creator_roles=excluded.creator_roles,public_visible=true;
   end if;
   return jsonb_build_object('ok',true);
  end if;
  if p_input->>'status' is null or p_input->>'status' not in ('interested','going') then raise invalid_parameter_value;end if;
  select jsonb_build_object(
   'interested_count',count(*) filter(where i.status='interested'),
   'going_count',count(*) filter(where i.status='going')) into result
   from public.creator_interests i join public.profiles a on a.id=i.member_id and a.is_active where i.post_id=item_id;
  result=result||jsonb_build_object('my_status',(select status from public.creator_interests where post_id=item_id and member_id=p_owner),
   'my_roles',coalesce((select to_jsonb(creator_roles) from public.creator_interests where post_id=item_id and member_id=p_owner),'[]'::jsonb));
  return result||jsonb_build_object('members',coalesce((select jsonb_agg(to_jsonb(r)) from (
   select a.id,a.nickname,i.creator_roles from public.creator_interests i join public.profiles a on a.id=i.member_id and a.is_active
   where i.post_id=item_id and i.status=p_input->>'status' and i.public_visible
   order by a.nickname,a.id limit 21 offset offset_value
  ) r),'[]'::jsonb));
 end if;
 if p_action='get' then
  if target.category<>'event' then raise invalid_parameter_value;end if;
  select to_jsonb(p)||jsonb_build_object('nickname',a.nickname) into result from public.creator_posts p join public.profiles a on a.id=p.author_id where p.id=item_id;
  return result;
 end if;
 if p_action='edit' then
  if target.category='event' and p_input->>'category'<>'event' then raise exception using errcode='23514',message='EVENT_HUB_CATEGORY';end if;
  if target.author_id<>p_owner then raise insufficient_privilege;end if;
  update public.creator_posts set category=p_input->>'category',title=trim(p_input->>'title'),content=trim(p_input->>'content'),event_date=nullif(p_input->>'event_date','')::date,location=coalesce(p_input->>'location',''),organizer=coalesce(p_input->>'organizer',''),event_url=coalesce(p_input->>'event_url',''),creator_roles=roles,brand_name=trim(coalesce(p_input->>'brand_name','')),event_name=trim(coalesce(p_input->>'event_name','')),event_mode=coalesce(p_input->>'event_mode','unspecified'),event_post_id=(p_input->>'event_post_id')::uuid,availability=coalesce(p_input->>'availability',''),content_type=coalesce(p_input->>'content_type',''),updated_at=now() where id=item_id;
 elsif p_action='comments' then
  select coalesce(jsonb_agg(to_jsonb(r)),'[]') into result from (
   select c.id,c.author_id,c.content,c.creator_roles,c.kind,c.needs,c.can_offer,c.availability,c.work_url,c.created_at,a.nickname from public.creator_comments c join public.profiles a on a.id=c.author_id and a.is_active where c.post_id=item_id and not c.deleted and (p_input->>'kind' is null or c.kind=p_input->>'kind') and (p_input->>'need' is null or p_input->>'need'=any(c.needs)) and (p_input->>'creator_role' is null or p_input->>'creator_role'=any(c.creator_roles)) order by c.created_at,c.id limit 21 offset offset_value
  )r;return result;
 elsif p_action='comment' then
  if coalesce(p_input->>'kind','discussion')<>'discussion' and target.category<>'event' then raise invalid_parameter_value;end if;
  insert into public.creator_comments(id,post_id,author_id,content,creator_roles,kind,needs,can_offer,availability,work_url) values((p_input->>'id')::uuid,item_id,p_owner,trim(p_input->>'content'),roles,coalesce(p_input->>'kind','discussion'),array(select jsonb_array_elements_text(coalesce(p_input->'needs','[]'::jsonb))),coalesce(p_input->>'can_offer',''),coalesce(p_input->>'availability',''),coalesce(p_input->>'work_url','')) on conflict(id) do nothing;
  if not exists(select 1 from public.creator_comments where id=(p_input->>'id')::uuid and author_id=p_owner and post_id=item_id) then raise insufficient_privilege;end if;
 elsif p_action='interest' then
  if target.category<>'event' or p_input->>'interested' is null then raise invalid_parameter_value;end if;
  if (p_input->>'interested')::boolean then insert into public.creator_interests(post_id,member_id) values(item_id,p_owner) on conflict do nothing;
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
