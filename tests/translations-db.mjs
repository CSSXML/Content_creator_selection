// Local PostgreSQL fixture only. No production connection or credential loading.
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
function sql(input){const r=spawnSync('C:/Program Files/PostgreSQL/16/bin/psql.exe',['-h','127.0.0.1','-p','55441','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-q'],{input,encoding:'utf8'});if(r.status!==0)throw Error(r.stderr)}
sql(readFileSync('all2.sql','utf8'));sql(readFileSync('all2.sql','utf8'))
sql(`begin;
do $$ declare admin_id uuid=gen_random_uuid();member_id uuid=gen_random_uuid();current_version integer;result jsonb;begin
 insert into public.profiles(id,nickname,role) values(admin_id,'Language admin','admin'),(member_id,'Language member','member');
 select revision into current_version from public.site_translations where id=1;
 begin perform public.save_site_translations(current_version,'{}',member_id);raise exception 'Member write allowed';exception when insufficient_privilege then null;end;
 begin perform public.save_site_translations(current_version,'{}',null,null);raise exception 'Missing identity allowed';exception when insufficient_privilege then null;end;
 result=public.save_site_translations(current_version,'{"version":1,"locales":{"zh-TW":{"總覽":"我的總覽"},"en":{"總覽":"My overview"}}}',admin_id);
 if (result->>'revision')::int<>current_version+1 then raise exception 'Revision not incremented';end if;
 if (select catalog->'locales'->'en'->>'總覽' from public.site_translations where id=1)<>'My overview' then raise exception 'Not persisted';end if;
 if public.save_site_translations(current_version,'{}',admin_id) is not null then raise exception 'Stale overwrite allowed';end if;
 result=public.save_site_translations(current_version+1,'{"version":1,"locales":{"zh-TW":{},"en":{}}}',null,'Environment operator');
 if result is null then raise exception 'Environment admin denied';end if;
 if has_function_privilege('authenticated','public.save_site_translations(integer,jsonb,uuid,text)','execute') or has_table_privilege('authenticated','public.site_translations','update') or has_table_privilege('anon','public.site_translations','select') then raise exception 'Direct database permissions leaked';end if;
end $$;rollback;`)
console.log('PASS: all2 rerun, persistent language overrides, member denial, admin/environment-admin saves, stale revision rejection and database permissions.')
