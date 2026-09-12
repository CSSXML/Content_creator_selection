// Run only against the isolated local PostgreSQL fixture on port 55441. Never reads .env.
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
const psql='C:/Program Files/PostgreSQL/16/bin/psql.exe'
const args=['-h','127.0.0.1','-p','55441','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-q']
function sql(input){const r=spawnSync(psql,args,{input,encoding:'utf8'});if(r.status!==0)throw Error(r.stderr);return r.stdout}
sql(readFileSync('all2.sql','utf8'))
sql(`insert into auth.users(id,email,encrypted_password) values('90000000-0000-4000-8000-000000000001','legacy@example.test',public.counter_hash_password('Legacy-password-123!')) on conflict do nothing;
insert into public.profiles(id,nickname) values('90000000-0000-4000-8000-000000000001','Legacy') on conflict do nothing;`)
sql(readFileSync('all2.sql','utf8'))
sql(`do $$ begin if public.verify_member_password('legacy@example.test','Legacy-password-123!') is distinct from '90000000-0000-4000-8000-000000000001'::uuid then raise exception 'Legacy import failed';end if;end $$;`)

sql(`begin;
do $$ declare uid uuid; uid2 uuid; original text; blocked boolean; begin
 uid=public.create_local_member('30000000-0000-4000-8000-000000000001','local_member','local@example.test','Local','member','Fixture-password-123!',null,'operator');
 if exists(select 1 from auth.users where id=uid) then raise exception 'Auth account created';end if;
 select password_hash into original from public.member_requests where member_id=uid;
 if original='Fixture-password-123!' or original not like '$2%' then raise exception 'Password not hashed';end if;
 if public.verify_member_password('LOCAL_MEMBER','Fixture-password-123!') is distinct from uid then raise exception 'Username login failed';end if;
 if public.verify_member_password('LOCAL@EXAMPLE.TEST','Fixture-password-123!') is distinct from uid then raise exception 'Email login failed';end if;
 if public.verify_member_password('local_member','Wrong-password-123!') is not null then raise exception 'Wrong password accepted';end if;
 if public.verify_member_password('missing','Wrong-password-123!') is not null then raise exception 'Unknown member accepted';end if;
 uid2=public.create_local_member('30000000-0000-4000-8000-000000000001','local_member','local@example.test','Local','member','Other-password-123!',null,'operator');
 if uid2<>uid or (select password_hash from public.member_requests where member_id=uid)<>original then raise exception 'Replay changed password';end if;
 insert into public.member_sessions(id,member_id,refresh_hash,expires_at) values('40000000-0000-4000-8000-000000000001',uid,'fixture-refresh',now()+interval '1 day');
 insert into public.member_password_tokens(token_hash,member_id,expires_at) values('fixture-reset',uid,now()+interval '1 hour');
 perform set_config('request.jwt.claims',json_build_object('sub',uid,'session_id','40000000-0000-4000-8000-000000000001')::text,true);
 if not public.member_session_valid() then raise exception 'Valid session rejected';end if;
 execute 'set local role authenticated';
 if (select count(*) from public.profiles)<>1 then raise exception 'RLS profile isolation failed';end if;
 begin perform 1 from public.member_requests;raise exception 'Credential table exposed';exception when insufficient_privilege then null;end;
 execute 'reset role';
 perform public.set_member_password(uid,'Changed-password-123!');
 if public.member_session_valid() then raise exception 'Revoked session accepted';end if;
 if exists(select 1 from public.member_sessions where member_id=uid) or exists(select 1 from public.member_password_tokens where member_id=uid) then raise exception 'Sessions/tokens not revoked';end if;
 if public.verify_member_password('local_member','Fixture-password-123!') is not null then raise exception 'Old password accepted';end if;
 if public.verify_member_password('local_member','Changed-password-123!') is distinct from uid then raise exception 'New password rejected';end if;
 update public.profiles set is_active=false where id=uid;
 if public.verify_member_password('local_member','Changed-password-123!') is not null then raise exception 'Inactive member accepted';end if;
 update public.profiles set is_active=true where id=uid;
 insert into public.member_password_tokens(token_hash,member_id,expires_at) values('reset-once',uid,now()+interval '1 hour');
 if public.consume_member_password_token('reset-once','Reset-password-123!') is distinct from uid then raise exception 'Reset failed';end if;
 if public.consume_member_password_token('reset-once','Replay-password-123!') is not null then raise exception 'Reset replay accepted';end if;
 insert into public.sponsors(id,owner_id,name) values('50000000-0000-4000-8000-000000000001',uid,'Local sponsor');
 insert into public.deals(id,owner_id,sponsor_id) values('60000000-0000-4000-8000-000000000001',uid,'50000000-0000-4000-8000-000000000001');
 perform public.save_member_review_decision(uid,'{"id":"70000000-0000-4000-8000-000000000001","deal_id":"60000000-0000-4000-8000-000000000001","direction":"accept","references":[]}');
 if not exists(select 1 from public.deal_decisions where id='70000000-0000-4000-8000-000000000001' and owner_id=uid) then raise exception 'Scoped decision save failed';end if;
 blocked=false;
 begin perform public.save_member_review_decision('90000000-0000-4000-8000-000000000001','{"id":"70000000-0000-4000-8000-000000000002","deal_id":"60000000-0000-4000-8000-000000000001","direction":"accept","references":[]}');exception when others then blocked=true;end;
 if not blocked then raise exception 'Cross-member decision accepted';end if;
 if has_function_privilege('authenticated','public.save_member_review_decision(uuid,jsonb)','EXECUTE') then raise exception 'Scoped service RPC exposed';end if;
 if has_table_privilege('authenticated','public.member_requests','SELECT') or has_function_privilege('authenticated','public.set_member_password(uuid,text)','EXECUTE') then raise exception 'Credentials exposed';end if;
end $$;
rollback;`)
console.log('Local PostgreSQL: all2 rerun, hashed credentials, no Auth account, login, reset replay, session revocation and permissions passed.')
