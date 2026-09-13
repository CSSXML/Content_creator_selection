import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
function sql(input){const r=spawnSync('C:/Program Files/PostgreSQL/16/bin/psql.exe',['-h','127.0.0.1','-p','55441','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-q'],{input,encoding:'utf8'});if(r.status!==0)throw Error(r.stderr)}
sql(readFileSync('all2.sql','utf8'));sql(readFileSync('all2.sql','utf8'))
sql(`begin;
do $$ declare a uuid;b uuid;f uuid;s uuid=gen_random_uuid();r jsonb;begin
 a=public.create_local_member(gen_random_uuid(),'activity_a','activity_a@example.test','Alpha','member','Fixture-password-123!',null,'fixture');
 b=public.create_local_member(gen_random_uuid(),'activity_b','activity_b@example.test','Beta','member','Fixture-password-123!',null,'fixture');
 if (public.member_activity(a)->>'score')::bigint<>0 then raise exception 'Nonzero initial activity';end if;
 insert into public.member_sessions(id,member_id,refresh_hash,expires_at) values(s,a,gen_random_uuid()::text,now()+interval '1 day');
 update public.member_sessions set refresh_hash=gen_random_uuid()::text where id=s;
 if (public.member_activity(a)->>'login_count')::bigint<>1 then raise exception 'Refresh counted as login';end if;
 delete from public.member_sessions where id=s;
 if (public.member_activity(a)->>'login_count')::bigint<>1 then raise exception 'Logout erased count';end if;
 f=(public.member_community(a,'request',jsonb_build_object('member_id',b))->>'friendship_id')::uuid;
 if (public.member_activity(a)->>'friend_count')::bigint<>0 then raise exception 'Pending friend counted';end if;
 perform public.member_community(b,'respond',jsonb_build_object('friendship_id',f,'accept',true));
 perform public.member_community(a,'send',jsonb_build_object('friendship_id',f,'content','Hello','client_id',gen_random_uuid()));
 perform public.member_community(b,'send',jsonb_build_object('friendship_id',f,'content','Reply','client_id',gen_random_uuid()));
 insert into public.sponsors(owner_id,name) values(a,'Activity sponsor');
 r=public.member_activity(a);
 if (r->>'score')::bigint<>11 or (r->>'message_count')::bigint<>1 or r->>'username'<>'activity_a' then raise exception 'Incorrect score or ownership: %',r;end if;
 if (public.member_activity(b)->>'score')::bigint<>7 then raise exception 'Peer ownership incorrect';end if;
 if has_function_privilege('authenticated','public.member_activity(uuid)','execute') or has_function_privilege('anon','public.member_activity(uuid)','execute') then raise exception 'Private activity RPC exposed';end if;
end $$;rollback;`)
console.log('PASS: migration rerun, login insert/refresh/logout, accepted friends, sent-only messages, sponsor ownership, score and RPC permissions.')
