// Isolated local fixture only. No .env; all migration and fixture writes roll back.
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const migration=n=>readFileSync(`migrations/${n}.sql`,'utf8').replace(/^begin;\s*/,'').replace(/commit;\s*$/,'')
const upgrade=migration('011_event_participation')+'\n'+migration('012_deal_community_context')
const input=`begin;
${['007_creator_forum','008_creator_roles','009_event_collaboration','010_community_structure'].map(migration).join('\n')}
create temp table participation_fixture(a uuid,b uuid,event uuid);
do $$ declare a uuid;b uuid;e uuid=gen_random_uuid();begin
 a=public.create_local_member(gen_random_uuid(),'participation_a','participation_a@example.test','Alpha','member','Fixture-password-123!',null,'fixture');
 b=public.create_local_member(gen_random_uuid(),'participation_b','participation_b@example.test','Beta','member','Fixture-password-123!',null,'fixture');
 insert into participation_fixture values(a,b,e);
 perform public.creator_forum(a,'create',jsonb_build_object('id',e,'category','event','title','Launch event','content','Real fixture','event_name','Pop-Up','event_date','2026-10-01','location','Austin','event_mode','offline'));
 perform public.creator_forum(b,'interest',jsonb_build_object('post_id',e,'interested',true));
end $$;
${upgrade}
${upgrade}
do $$ declare f record;r jsonb;p uuid=gen_random_uuid();x uuid=gen_random_uuid();begin
 select * into f from participation_fixture;
 r=public.creator_forum(f.a,'attendees',jsonb_build_object('post_id',f.event,'status','interested'));
 if (r->>'interested_count')::int<>1 or jsonb_array_length(r->'members')<>0 then raise exception 'Legacy intent lost or identity disclosed without consent';end if;
 perform public.creator_forum(f.a,'attendance',jsonb_build_object('post_id',f.event,'status','interested','creator_roles',jsonb_build_array('UGC','KOC')));
 r=public.creator_forum(f.a,'attendees',jsonb_build_object('post_id',f.event,'status','interested'));
 if r->>'my_status'<>'interested' or (r->>'interested_count')::int<>2 or jsonb_array_length(r->'members')<>1 then raise exception 'Interested not persisted';end if;
 if (r->'members'->0)-'id'-'nickname'-'creator_roles'<>'{}'::jsonb then raise exception 'Private member fields exposed';end if;
 perform public.creator_forum(f.a,'attendance',jsonb_build_object('post_id',f.event,'status','going','creator_roles',jsonb_build_array('UGC')));
 perform public.creator_forum(f.a,'attendance',jsonb_build_object('post_id',f.event,'status','going','creator_roles',jsonb_build_array('UGC')));
 r=public.creator_forum(f.a,'attendees',jsonb_build_object('post_id',f.event,'status','going'));
 if r->>'my_status'<>'going' or (r->>'going_count')::int<>1 or (r->>'interested_count')::int<>1 or jsonb_array_length(r->'members')<>1 then raise exception 'Status change or duplicate counting failed';end if;
 perform public.creator_forum(f.a,'attendance',jsonb_build_object('post_id',f.event,'status',null));
 r=public.creator_forum(f.a,'attendees',jsonb_build_object('post_id',f.event,'status','going'));
 if r->>'my_status' is not null or (r->>'going_count')::int<>0 or jsonb_array_length(r->'members')<>0 then raise exception 'Removal failed';end if;
 perform public.creator_forum(f.b,'attendance',jsonb_build_object('post_id',f.event,'status','going'));
 update public.profiles set is_active=false where id=f.b;
 r=public.creator_forum(f.a,'attendees',jsonb_build_object('post_id',f.event,'status','going'));
 if (r->>'going_count')::int<>0 or jsonb_array_length(r->'members')<>0 then raise exception 'Inactive member disclosed';end if;
 begin perform public.creator_forum(f.b,'attendance',jsonb_build_object('post_id',f.event,'status','interested'));raise exception 'Inactive actor accepted';exception when insufficient_privilege then null;end;
 update public.profiles set is_active=true where id=f.b;
 perform public.creator_forum(f.a,'create',jsonb_build_object('id',gen_random_uuid(),'category','event','title','Title-only event','content','No separate event name'));
 if jsonb_array_length(public.creator_forum(f.a,'list','{"category":"event","event_name":"Title-only"}'))<>1 then raise exception 'Title-only event cannot be discovered';end if;
 perform public.creator_forum(f.a,'create',jsonb_build_object('id',p,'category','create_together','event_post_id',f.event,'title','Shoot together','content','Saturday afternoon','availability','Saturday 2pm','content_type','Short-form video','creator_roles',jsonb_build_array('UGC')));
 r=public.creator_forum(f.b,'list',jsonb_build_object('category','create_together','event_post_id',f.event));
 if jsonb_array_length(r)<>1 or r->0->>'event_post_id'<>f.event::text or r->0->>'availability'<>'Saturday 2pm' then raise exception 'Event association not persisted';end if;
 perform public.creator_forum(f.b,'comment',jsonb_build_object('id',gen_random_uuid(),'post_id',p,'content','I can help shoot','creator_roles',jsonb_build_array('KOC')));
 r=public.creator_forum(f.a,'comments',jsonb_build_object('post_id',p));
 if r->0->>'author_id'<>f.b::text then raise exception 'Other member comment missing';end if;
 perform public.creator_forum(f.b,'create',jsonb_build_object('id',x,'category','experience','event_post_id',f.event,'title','My experience','content','Useful experience'));
 r=public.creator_forum(f.a,'list',jsonb_build_object('category','experience','event_post_id',f.event));
 if jsonb_array_length(r)<>1 or r->0->>'id'<>x::text then raise exception 'Experience reference missing';end if;
 begin perform public.creator_forum(f.a,'attendance',jsonb_build_object('post_id',p,'status','going'));raise exception 'Attendance allowed on non-event';exception when invalid_parameter_value then null;end;
 begin perform public.creator_forum(f.a,'attendance',jsonb_build_object('post_id',f.event,'status','going','creator_roles',jsonb_build_array('UGC','UGC')));raise exception 'Duplicate roles accepted';exception when invalid_parameter_value then null;end;
 begin perform public.creator_forum(f.a,'create',jsonb_build_object('id',gen_random_uuid(),'category','experience','event_post_id',p,'title','Bad link','content','Bad'));raise exception 'Non-event link accepted';exception when check_violation then null;end;
 update public.creator_posts set hidden=true where id=f.event;
 begin perform public.creator_forum(f.a,'attendees',jsonb_build_object('post_id',f.event,'status','going'));raise exception 'Hidden event participants exposed';exception when insufficient_privilege then null;end;
 begin perform public.creator_forum(f.a,'create',jsonb_build_object('id',gen_random_uuid(),'category','experience','event_post_id',f.event,'title','Bad link','content','Bad'));raise exception 'Hidden event link accepted';exception when check_violation then null;end;
 update public.creator_posts set hidden=false where id=f.event;
 if has_function_privilege('authenticated','public.creator_forum(uuid,text,jsonb,boolean)','execute') or has_table_privilege('anon','public.creator_interests','select') then raise exception 'Direct access exposed';end if;
end $$;
${upgrade}
do $$ declare f record;r jsonb;begin
 select * into f from participation_fixture;
 r=public.creator_forum(f.b,'attendees',jsonb_build_object('post_id',f.event,'status','going'));
 if r->>'my_status'<>'going' then raise exception 'Migration rerun lost status';end if;
 if jsonb_array_length(public.creator_forum(f.a,'list',jsonb_build_object('event_post_id',f.event)))<>2 then raise exception 'Migration rerun lost linked posts';end if;
end $$;
rollback;`
const result=spawnSync('C:/Program Files/PostgreSQL/16/bin/psql.exe',['-h','127.0.0.1','-p','55441','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-q'],{input,encoding:'utf8'})
if(result.status!==0)throw Error(result.stderr)
console.log('PASS: persisted intent/change/removal, real counts, legacy consent, privacy, active-member isolation, linked collaborations/experiences, second-member comments, invalid links, rerun; rolled back.')
