// Only an isolated local fixture. Never reads .env or accesses hosted databases.
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
function sql(input){const r=spawnSync('C:/Program Files/PostgreSQL/16/bin/psql.exe',['-h','127.0.0.1','-p','55441','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-q'],{input,encoding:'utf8'});if(r.status!==0)throw Error(r.stderr)}
const migration=readFileSync('migrations/007_creator_forum.sql','utf8').replace(/^begin;\s*/,'').replace(/commit;\s*$/,'')
sql(`begin;${migration}\n${migration}
do $$ declare a uuid;b uuid;p uuid=gen_random_uuid();c uuid=gen_random_uuid();payload jsonb;r jsonb;begin
 a=public.create_local_member(gen_random_uuid(),'forum_a','forum_a@example.test','Alpha','member','Fixture-password-123!',null,'fixture');
 b=public.create_local_member(gen_random_uuid(),'forum_b','forum_b@example.test','Beta','member','Fixture-password-123!',null,'fixture');
 payload=jsonb_build_object('id',p,'category','event','title','台北活動','content','有人一起去嗎？','event_date','2026-10-01');
 perform public.creator_forum(a,'create',payload);perform public.creator_forum(a,'create',payload);
 if (select count(*) from public.creator_posts where id=p)<>1 then raise exception 'Duplicate post';end if;
 begin perform public.creator_forum(b,'edit',payload);raise exception 'Peer edit';exception when insufficient_privilege then null;end;
 begin perform public.creator_forum(b,'remove',jsonb_build_object('id',p));raise exception 'Peer delete';exception when insufficient_privilege then null;end;
 perform public.creator_forum(b,'interest',jsonb_build_object('post_id',p,'interested',true));perform public.creator_forum(b,'interest',jsonb_build_object('post_id',p,'interested',true));
 if (select count(*) from public.creator_interests where post_id=p)<>1 then raise exception 'Duplicate interest';end if;
 payload=jsonb_build_object('id',c,'post_id',p,'content','我也有興趣');
 perform public.creator_forum(b,'comment',payload);perform public.creator_forum(b,'comment',payload);
 if jsonb_array_length(public.creator_forum(a,'comments',jsonb_build_object('post_id',p)))<>1 then raise exception 'Comment replay';end if;
 begin perform public.creator_forum(a,'remove-comment',jsonb_build_object('id',c));raise exception 'Peer comment delete';exception when insufficient_privilege then null;end;
 perform public.creator_forum(b,'report',jsonb_build_object('post_id',p,'reason','請查核'));
 begin perform public.creator_forum(b,'reports','{}');raise exception 'Reports leaked';exception when insufficient_privilege then null;end;
 perform public.creator_forum(null,'moderate',jsonb_build_object('post_id',p,'hide',true),true);
 if exists(select 1 from jsonb_array_elements(public.creator_forum(a,'list','{}')) x where x->>'id'=p::text) then raise exception 'Hidden post leaked';end if;
 begin perform public.creator_forum(b,'comment',jsonb_build_object('id',gen_random_uuid(),'post_id',p,'content','hidden'));raise exception 'Hidden comment';exception when insufficient_privilege then null;end;
 perform public.creator_forum(null,'moderate',jsonb_build_object('post_id',p,'hide',false),true);
 perform public.creator_forum(b,'remove-comment',jsonb_build_object('id',c));
 if jsonb_array_length(public.creator_forum(a,'comments',jsonb_build_object('post_id',p)))<>0 then raise exception 'Deleted comment';end if;
 update public.profiles set is_active=false where id=b;
 begin perform public.creator_forum(b,'list','{}');raise exception 'Inactive read';exception when insufficient_privilege then null;end;
 perform public.creator_forum(a,'remove',jsonb_build_object('id',p));
 if exists(select 1 from jsonb_array_elements(public.creator_forum(a,'list','{}')) x where x->>'id'=p::text) then raise exception 'Deleted post';end if;
 if has_function_privilege('authenticated','public.creator_forum(uuid,text,jsonb,boolean)','execute') or has_table_privilege('anon','public.creator_posts','select') then raise exception 'Direct access exposed';end if;
end $$;rollback;`)
console.log('PASS: local PostgreSQL migration rerun, owner isolation, idempotency, comments, interest, moderation, disabled accounts and direct API permissions; rolled back.')
