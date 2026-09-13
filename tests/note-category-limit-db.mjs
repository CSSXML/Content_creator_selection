// Local fixture database only; never reads credentials or contacts Supabase.
import {spawn,spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const psql='C:/Program Files/PostgreSQL/16/bin/psql.exe',args=['-h','127.0.0.1','-p','55441','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-q','-t','-A']
function sql(input){const r=spawnSync(psql,args,{input,encoding:'utf8'});if(r.status!==0)throw Error(r.stderr);return r.stdout.trim()}
function concurrent(input){return new Promise(resolve=>{const p=spawn(psql,args);let stderr='';p.stderr.on('data',v=>stderr+=v);p.on('close',code=>resolve({code,stderr}));p.stdin.end(input)})}
sql(readFileSync('all2.sql','utf8'));sql(readFileSync('all2.sql','utf8'))
const owner=randomUUID(),other=randomUUID()
try{
 sql(`insert into public.profiles(id,nickname) values('${owner}','Category fixture'),('${other}','Other fixture');insert into public.note_categories(owner_id,name) values('${owner}','First');`)
 const results=await Promise.all(['Second','Third'].map(name=>concurrent(`begin;insert into public.note_categories(owner_id,name) values('${owner}','${name}');select pg_sleep(0.3);commit;`)))
 assert.equal(results.filter(r=>r.code===0).length,1,'Exactly one concurrent insert may succeed')
 assert.match(results.find(r=>r.code!==0).stderr,/NOTE_CATEGORY_LIMIT/)
 assert.equal(sql(`select count(*) from public.note_categories where owner_id='${owner}'`),'2')
 sql(`update public.note_categories set name='Edited at limit' where owner_id='${owner}' and name='First';insert into public.note_categories(owner_id,name) values('${other}','Other one'),('${other}','Other two');`)
 sql(`delete from public.note_categories where owner_id='${owner}' and name='Edited at limit';insert into public.note_categories(owner_id,name) values('${owner}','Replacement');`)
 assert.equal(sql(`select count(*) from public.note_categories where owner_id='${owner}'`),'2')
 console.log('PASS: all2 rerun; persisted names; concurrent insert cap; independent member quotas; edit at limit; delete and replace.')
}finally{sql(`delete from public.profiles where id in ('${owner}','${other}');`)}
