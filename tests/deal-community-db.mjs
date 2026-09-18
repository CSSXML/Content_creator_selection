// Isolated localhost PostgreSQL only; all fixtures and migrations roll back.
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const migration=n=>readFileSync(`migrations/${n}.sql`,'utf8').replace(/^begin;\s*/,'').replace(/commit;\s*$/,'')
const upgrade=migration('012_deal_community_context')
const input=`begin;
${['007_creator_forum','008_creator_roles','009_event_collaboration','010_community_structure','011_event_participation'].map(migration).join('\n')}
${upgrade}
${upgrade}
do $$ declare a uuid;b uuid;c uuid;brand uuid=gen_random_uuid();offer uuid=gen_random_uuid();p uuid;response jsonb;feed jsonb;begin
 a=public.create_local_member(gen_random_uuid(),'deal_context_a','deal_context_a@example.test','Alpha','member','Fixture-password-123!',null,'fixture');
 b=public.create_local_member(gen_random_uuid(),'deal_context_b','deal_context_b@example.test','Beta','member','Fixture-password-123!',null,'fixture');
 c=public.create_local_member(gen_random_uuid(),'deal_context_c','deal_context_c@example.test','Inactive','member','Fixture-password-123!',null,'fixture');
 insert into public.sponsors(id,owner_id,name,email,phone) values(brand,a,'Luma Hydration','private@example.test','5551234567');
 insert into public.deals(id,owner_id,sponsor_id,status,offer_raw_text,notes) values(offer,a,brand,'negotiating','SECRET SOURCE EMAIL','SECRET NOTES');
 for i in 1..25 loop
  p=gen_random_uuid();perform public.creator_forum(a,'create',jsonb_build_object('id',p,'category','pricing','brand_name',case when i%2=0 then ' luma   HYDRATION ' else 'Luma Hydration' end,'title','Public discussion','content','Creator-selected copy'));
 end loop;
 -- Similar names, wrong category, hidden, deleted and inactive authors do not count.
 perform public.creator_forum(a,'create',jsonb_build_object('id',gen_random_uuid(),'category','pricing','brand_name','Luma Hydration Labs','title','Different brand','content','Different'));
 perform public.creator_forum(a,'create',jsonb_build_object('id',gen_random_uuid(),'category','event','brand_name','Luma Hydration','title','Event','content','Different category'));
 p=gen_random_uuid();perform public.creator_forum(a,'create',jsonb_build_object('id',p,'category','pricing','brand_name','Luma Hydration','title','Hidden','content','Hidden'));update public.creator_posts set hidden=true where id=p;
 p=gen_random_uuid();perform public.creator_forum(a,'create',jsonb_build_object('id',p,'category','pricing','brand_name','Luma Hydration','title','Deleted','content','Deleted'));perform public.creator_forum(a,'remove',jsonb_build_object('id',p));
 perform public.creator_forum(c,'create',jsonb_build_object('id',gen_random_uuid(),'category','pricing','brand_name','Luma Hydration','title','Inactive','content','Inactive'));update public.profiles set is_active=false where id=c;
 response=public.creator_forum(b,'brand-context','{"brand":"Luma Hydration"}');
 if response<>'{"count":25}'::jsonb then raise exception 'Incorrect real count: %',response;end if;
 if public.creator_forum(b,'brand-context','{"brand":"Brand B"}')<>'{"count":0}'::jsonb then raise exception 'False activity';end if;
 feed=public.creator_forum(b,'list','{"category":"pricing","brand":"Luma Hydration","brand_exact":true}');
 if jsonb_array_length(feed)<>21 or jsonb_array_length(public.creator_forum(b,'list','{"category":"pricing","brand":"Luma Hydration","brand_exact":true,"offset":20}'))<>5 then raise exception 'Exact feed/count/pagination disagree';end if;
 if feed::text like '%SECRET%' or feed::text like '%private@example%' or feed::text like '%'||offer::text||'%' or feed::text like '%'||brand::text||'%' or feed::text like '%source_offer_id%' then raise exception 'Private data leaked into Community';end if;
 if not exists(select 1 from public.deals where id=offer and offer_raw_text='SECRET SOURCE EMAIL' and notes='SECRET NOTES') then raise exception 'Private offer changed';end if;
 begin perform public.creator_forum(c,'brand-context','{"brand":"Luma Hydration"}');raise exception 'Inactive actor accepted';exception when insufficient_privilege then null;end;
 begin perform public.creator_forum(b,'brand-context','{"brand":"Luma Hydration"}',true);raise exception 'Environment admin read accepted';exception when insufficient_privilege then null;end;
 if has_function_privilege('authenticated','public.creator_forum(uuid,text,jsonb,boolean)','execute') or has_table_privilege('anon','public.creator_posts','select') then raise exception 'Direct access exposed';end if;
end $$;
rollback;`
const result=spawnSync('C:/Program Files/PostgreSQL/16/bin/psql.exe',['-h','127.0.0.1','-p','55441','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-q'],{input,encoding:'utf8'})
if(result.status!==0)throw Error(result.stderr)
console.log('PASS: exact normalized real counts beyond one page, zero state, visibility/active membership, consistent feed, rerun, and no private contact/offer data in another member’s Community response; rolled back.')
