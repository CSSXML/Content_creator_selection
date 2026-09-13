begin;
alter table public.profiles add column if not exists login_count bigint not null default 0 check(login_count>=0);
create or replace function public.count_member_login() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.profiles set login_count=login_count+1 where id=new.member_id;
 return new;
end $$;
revoke all on function public.count_member_login() from public,anon,authenticated;
drop trigger if exists count_member_login on public.member_sessions;
create trigger count_member_login after insert on public.member_sessions for each row execute function public.count_member_login();
create or replace function public.member_activity(p_owner uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare logins bigint;friends bigint;messages bigint;sponsors bigint;username text;
begin
 select p.login_count,a.username into logins,username from public.profiles p left join public.login_accounts a on a.owner_id=p.id where p.id=p_owner and p.is_active;
 if not found then raise insufficient_privilege;end if;
 select count(*) into friends from public.member_friendships where status='accepted' and (requester_id=p_owner or recipient_id=p_owner);
 select count(*) into messages from public.member_messages where sender_id=p_owner;
 select count(*) into sponsors from public.sponsors where owner_id=p_owner;
 return jsonb_build_object('username',username,'login_count',logins,'friend_count',friends,'message_count',messages,'sponsor_count',sponsors,'score',logins+friends*5+messages*2+sponsors*3);
end $$;
revoke all on function public.member_activity(uuid) from public,anon,authenticated;
grant execute on function public.member_activity(uuid) to service_role;
notify pgrst,'reload schema';
commit;
