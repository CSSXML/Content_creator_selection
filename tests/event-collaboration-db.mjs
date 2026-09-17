// Isolated local PostgreSQL only. Transaction rolls back all schema and fixture changes.
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const migration=n=>readFileSync(`migrations/${n}.sql`,'utf8').replace(/^begin;\s*/,'').replace(/commit;\s*$/,'')
const upgrade=migration('009_event_collaboration')
const input=`begin;${migration('007_creator_forum')}\n${migration('008_creator_roles')}\n${upgrade}
do $$ declare a uuid;b uuid;p uuid=gen_random_uuid();s uuid=gen_random_uuid();d uuid=gen_random_uuid();c uuid=gen_random_uuid();r jsonb;begin
 a=public.create_local_member(gen_random_uuid(),'event_a','event_a@example.test','Alpha','member','Fixture-password-123!',null,'fixture');
 b=public.create_local_member(gen_random_uuid(),'event_b','event_b@example.test','Beta','member','Fixture-password-123!',null,'fixture');
 perform public.creator_forum(a,'create',jsonb_build_object('id',p,'category','event','title','Brand activity','content','Public invitation','event_name','Creative day'));
 insert into public.sponsors(id,owner_id,name) values(s,a,'Private brand');
 insert into public.deals(id,owner_id,sponsor_id,status,event_post_id,participation_goals,creative_plan,planned_hours,proposed_amount,proposed_currency) values(d,a,s,'negotiating',p,array['portfolio','co_create'],'SECRET creative plan',7,3000,'TWD');
 insert into public.deal_outcomes(owner_id,deal_id,final_conditions,creative_review) values(a,d,'{}','{"completed_work":"yes","found_partner":"yes","creative_space":"partial","would_return":"conditional","work_url":"https://example.test/private","lesson":"SECRET personal lesson"}');
 r=public.creator_forum(b,'get',jsonb_build_object('post_id',p));
 if r::text like '%SECRET%' or r ?| array['proposed_amount','deal_id','participation_goals','creative_review'] then raise exception 'Private case leaked in public event';end if;
 if not exists(select 1 from public.offer_versions where deal_id=d and confirmed_conditions->>'creative_plan'='SECRET creative plan') then raise exception 'Private goals missing from version snapshot';end if;
 perform public.creator_forum(b,'comment',jsonb_build_object('id',c,'post_id',p,'kind','partner','needs',jsonb_build_array('shoot','create'),'content','Let us film','can_offer','Camera','availability','Afternoon'));
 perform public.creator_forum(b,'comment',jsonb_build_object('id',c,'post_id',p,'kind','partner','needs',jsonb_build_array('shoot','create'),'content','Let us film','can_offer','Camera','availability','Afternoon'));
 r=public.creator_forum(a,'comments',jsonb_build_object('post_id',p,'kind','partner','need','shoot'));
 if jsonb_array_length(r)<>1 or r->0->>'can_offer'<>'Camera' then raise exception 'Partner filter or idempotency';end if;
 if jsonb_array_length(public.creator_forum(a,'comments',jsonb_build_object('post_id',p,'kind','result')))<>0 then raise exception 'Private outcome auto-published';end if;
 perform public.creator_forum(a,'comment',jsonb_build_object('id',gen_random_uuid(),'post_id',p,'kind','result','content','Public recap','work_url','https://example.test/shared'));
 r=public.creator_forum(b,'comments',jsonb_build_object('post_id',p,'kind','result'));
 if jsonb_array_length(r)<>1 or r::text like '%SECRET%' then raise exception 'Public/private boundary';end if;
 begin perform public.creator_forum(b,'edit',jsonb_build_object('id',p,'category','event','title','Stolen','content','Bad'));raise exception 'Peer edit';exception when insufficient_privilege then null;end;
 begin perform public.creator_forum(a,'edit',jsonb_build_object('id',p,'category','experience','title','Repurpose','content','Bad'));raise exception 'Event identity lost';exception when check_violation then null;end;
 perform public.creator_forum(null,'moderate',jsonb_build_object('post_id',p,'hide',true),true);
 begin perform public.creator_forum(b,'get',jsonb_build_object('post_id',p));raise exception 'Hidden event returned';exception when insufficient_privilege then null;end;
 begin insert into public.deals(owner_id,sponsor_id,status,event_post_id) values(a,s,'negotiating',p);raise exception 'New hidden event link';exception when check_violation then null;end;
 update public.deals set event_post_id=p,creative_plan='SECRET revised plan' where id=d;
 if (select creative_review->>'lesson' from public.deal_outcomes where deal_id=d)<>'SECRET personal lesson' then raise exception 'Hidden event erased private outcome';end if;
 update public.deals set event_post_id=null where id=d;
 if (select participation_goals from public.deals where id=d)<>array['portfolio','co_create'] then raise exception 'Unlink erased goals';end if;
end $$;
${upgrade}
do $$ begin
 if not exists(select 1 from public.deals where creative_plan='SECRET revised plan' and event_post_id is null) then raise exception 'Rerun erased private data';end if;
 if has_function_privilege('authenticated','public.creator_forum(uuid,text,jsonb,boolean)','execute') then raise exception 'RPC exposed';end if;
end $$;rollback;`
const r=spawnSync('C:/Program Files/PostgreSQL/16/bin/psql.exe',['-h','127.0.0.1','-p','55441','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-q'],{input,encoding:'utf8'})
if(r.status!==0)throw Error(r.stderr)
console.log('PASS: event hub, partner/result filters, idempotency, public/private isolation, goal snapshots, hidden event link validation, unlink preservation and migration rerun. Rolled back.')
