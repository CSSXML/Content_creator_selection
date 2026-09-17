// Only isolated localhost PostgreSQL. No .env or production access. All writes roll back.
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const migration=n=>readFileSync(`migrations/${n}.sql`,'utf8').replace(/^begin;\s*/,'').replace(/commit;\s*$/,'')
const upgrade=migration('010_community_structure')
const input=`begin;${migration('007_creator_forum')}\n${migration('008_creator_roles')}\n${migration('009_event_collaboration')}
create temp table structure_fixture(a uuid,b uuid);
do $$ declare a uuid;b uuid;p uuid;c uuid;category text;begin
 a=public.create_local_member(gen_random_uuid(),'structure_a','structure_a@example.test','Alpha','member','Fixture-password-123!',null,'fixture');
 b=public.create_local_member(gen_random_uuid(),'structure_b','structure_b@example.test','Beta','member','Fixture-password-123!',null,'fixture');
 insert into structure_fixture values(a,b);
 foreach category in array array['pricing','event','experience'] loop
  p=gen_random_uuid();c=gen_random_uuid();
  perform public.creator_forum(a,'create',jsonb_build_object('id',p,'category',category,'title','Existing '||category,'content','Preserve content','creator_roles',jsonb_build_array('UGC','KOC'),'event_name','Brand day','event_mode','offline','event_date','2026-10-01','location','Taipei','organizer','Brand','event_url','https://example.test/event'));
  perform public.creator_forum(b,'comment',jsonb_build_object('id',c,'post_id',p,'content','Existing reply','creator_roles',jsonb_build_array('KOL')));
  if category='event' then perform public.creator_forum(b,'interest',jsonb_build_object('post_id',p,'interested',true));end if;
 end loop;
end $$;
create temp table preserved_posts as select id,to_jsonb(p) as snapshot from public.creator_posts p;
create temp table preserved_comments as select id,to_jsonb(c) as snapshot from public.creator_comments c;
create temp table preserved_interests as select * from public.creator_interests;
${upgrade}\n${upgrade}
do $$ declare f record;p uuid=gen_random_uuid();r jsonb;begin
 select * into f from structure_fixture;
 if (select count(*) from preserved_posts)<>(select count(*) from public.creator_posts) or exists(select 1 from preserved_posts x left join public.creator_posts stored_post on stored_post.id=x.id where to_jsonb(stored_post) is distinct from x.snapshot) then raise exception 'Existing posts changed';end if;
 if (select count(*) from preserved_comments)<>(select count(*) from public.creator_comments) or exists(select 1 from preserved_comments x left join public.creator_comments c on c.id=x.id where to_jsonb(c) is distinct from x.snapshot) then raise exception 'Existing comments changed';end if;
 if exists((select * from preserved_interests) except (select * from public.creator_interests)) then raise exception 'Legacy interests removed';end if;
 perform public.creator_forum(f.a,'create',jsonb_build_object('id',p,'category','create_together','title','Shoot together','content','Looking for a creator','creator_roles',jsonb_build_array('UGC','KOC'),'event_name','Brand day','event_mode','offline','brand_name','Brand'));
 r=public.creator_forum(f.b,'list','{"category":"create_together","creator_role":"KOC","event_name":"Brand day","event_mode":"offline","brand":"Brand"}');
 if jsonb_array_length(r)<>1 or r->0->>'id'<>p::text then raise exception 'Fourth category or filters failed';end if;
 perform public.creator_forum(f.b,'comment',jsonb_build_object('id',gen_random_uuid(),'post_id',p,'content','I can help'));
 if jsonb_array_length(public.creator_forum(f.a,'comments',jsonb_build_object('post_id',p)))<>1 then raise exception 'New category comments failed';end if;
 begin perform public.creator_forum(f.b,'edit',jsonb_build_object('id',p,'category','pricing','title','Hijack','content','Bad'));raise exception 'Owner isolation failed';exception when insufficient_privilege then null;end;
 if has_function_privilege('authenticated','public.creator_forum(uuid,text,jsonb,boolean)','execute') or has_table_privilege('anon','public.creator_posts','select') then raise exception 'Authentication boundary changed';end if;
end $$;
${upgrade}
do $$ begin if not exists(select 1 from public.creator_posts where category='create_together' and title='Shoot together') then raise exception 'Rerun lost new data';end if;end $$;
rollback;`
const r=spawnSync('C:/Program Files/PostgreSQL/16/bin/psql.exe',['-h','127.0.0.1','-p','55441','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-q'],{input,encoding:'utf8'})
if(r.status!==0)throw Error(r.stderr)
console.log('PASS: exact preservation of existing posts/comments/metadata/legacy interests, four categories, filters, comments, ownership and permissions; upgrade rerun; rolled back.')
