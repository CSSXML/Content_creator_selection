// Isolated localhost test only; no .env and no production database connections.
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
const migration=name=>readFileSync(`migrations/${name}.sql`,'utf8').replace(/^begin;\s*/,'').replace(/commit;\s*$/,'')
const base=migration('007_creator_forum'),upgrade=migration('008_creator_roles')
const sql=`begin;${base}
create temp table role_fixture(a uuid,b uuid,p uuid,c uuid);
do $$ declare a uuid;b uuid;p uuid=gen_random_uuid();c uuid=gen_random_uuid();begin
 a=public.create_local_member(gen_random_uuid(),'roles_a','roles_a@example.test','Alpha','member','Fixture-password-123!',null,'fixture');
 b=public.create_local_member(gen_random_uuid(),'roles_b','roles_b@example.test','Beta','member','Fixture-password-123!',null,'fixture');
 update public.profiles set follower_count=1000000 where id=a;
 perform public.creator_forum(a,'create',jsonb_build_object('id',p,'category','experience','title','Legacy review','content','Preserve me'));
 perform public.creator_forum(b,'comment',jsonb_build_object('id',c,'post_id',p,'content','Legacy comment'));
 insert into role_fixture values(a,b,p,c);
end $$;
${upgrade}
do $$ declare f record;item jsonb;pid uuid;cid uuid;payload jsonb;begin
 select * into f from role_fixture;
 if (select creator_roles from public.creator_posts where id=f.p)<>array[]::text[] then raise exception 'Roles inferred from followers';end if;
 if (select content from public.creator_posts where id=f.p)<>'Preserve me' then raise exception 'Legacy post overwritten';end if;
 if (select creator_roles from public.creator_comments where id=f.c)<>array[]::text[] then raise exception 'Legacy comment roles';end if;
 for i in 1..25 loop
  pid=gen_random_uuid();
  payload=jsonb_build_object('id',pid,'category','event','title','Brand activity','content','Details','creator_roles',jsonb_build_array('UGC','KOC'),'brand_name','Brand A','event_name','Autumn meetup','event_mode','offline');
  perform public.creator_forum(f.a,'create',payload);
  if i=1 then
   begin perform public.creator_forum(f.b,'edit',payload||jsonb_build_object('creator_roles',jsonb_build_array('KOL')));raise exception 'Peer retagged';exception when insufficient_privilege then null;end;
   begin perform public.creator_forum(f.a,'edit',payload||jsonb_build_object('creator_roles',jsonb_build_array('KOC','KOC')));raise exception 'Duplicate roles accepted';exception when invalid_parameter_value then null;end;
   begin perform public.creator_forum(f.a,'edit',payload||jsonb_build_object('creator_roles',jsonb_build_array('VIP')));raise exception 'Invalid roles accepted';exception when invalid_parameter_value then null;end;
   perform public.creator_forum(f.a,'edit',payload||jsonb_build_object('content','Updated review'));
   cid=gen_random_uuid();
   perform public.creator_forum(f.b,'comment',jsonb_build_object('id',cid,'post_id',pid,'content','My perspective','creator_roles',jsonb_build_array('KOL')));
   perform public.creator_forum(f.a,'comment',jsonb_build_object('id',gen_random_uuid(),'post_id',pid,'content','My production perspective','creator_roles',jsonb_build_array('UGC')));
   item=public.creator_forum(f.a,'comments',jsonb_build_object('post_id',pid,'creator_role','KOL'));
   if jsonb_array_length(item)<>1 or item->0->'creator_roles'<>'["KOL"]'::jsonb then raise exception 'Comment role filtering';end if;
   if jsonb_array_length(public.creator_forum(f.a,'comments',jsonb_build_object('post_id',pid,'creator_role','KOC')))<>0 then raise exception 'Role filter mixed parent and reply';end if;
  end if;
 end loop;
 item=public.creator_forum(f.b,'list','{"creator_role":"UGC","brand":"brand a","event_name":"autumn","event_mode":"offline","offset":0}');
 if jsonb_array_length(item)<>21 then raise exception 'Filtered pagination first page';end if;
 if item->0->>'event_name'<>'Autumn meetup' or item->0->'creator_roles'<>'["UGC","KOC"]'::jsonb then raise exception 'Metadata not persisted';end if;
 if jsonb_array_length(public.creator_forum(f.b,'list','{"creator_role":"UGC","brand":"Brand A","event_mode":"offline","offset":20}'))<>5 then raise exception 'Filtering not before pagination';end if;
 if jsonb_array_length(public.creator_forum(f.b,'list','{"creator_role":"KOL","brand":"Brand A"}'))<>0 then raise exception 'Post filter inherited comment roles';end if;
 if jsonb_array_length(public.creator_forum(f.b,'list','{"brand":"Brand B"}'))<>0 then raise exception 'Brand filter failed';end if;
 if jsonb_array_length(public.creator_forum(f.b,'list','{"brand":"Brand A","event_mode":"online"}'))<>0 then raise exception 'Mode filter failed';end if;
 update public.profiles set is_active=false where id=f.b;
 begin perform public.creator_forum(f.b,'list','{}');raise exception 'Disabled access';exception when insufficient_privilege then null;end;
end $$;
${upgrade}
do $$ begin
 if (select count(*) from public.creator_posts where brand_name='Brand A' and creator_roles=array['UGC','KOC'])<>25 then raise exception 'Rerun changed roles';end if;
 if has_function_privilege('authenticated','public.creator_forum(uuid,text,jsonb,boolean)','execute') then raise exception 'RPC exposed';end if;
end $$;rollback;`
const r=spawnSync('C:/Program Files/PostgreSQL/16/bin/psql.exe',['-h','127.0.0.1','-p','55441','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-q'],{input:sql,encoding:'utf8'})
if(r.status!==0)throw Error(r.stderr)
console.log('PASS: legacy upgrade/rerun preservation, post/comment role snapshots, owner isolation, role validation, brand/event/mode filters before pagination and disabled members. Rolled back.')
