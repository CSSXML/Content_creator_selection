import { z } from 'zod'
import { adminOnly, body, HttpError, missingColumn } from './core.js'
import migration from './runtime-migration.generated.js'

const requiredTables = {
  site_translations:'id,revision,catalog',
  profiles:'id,role,is_active,nickname,follower_count,current_avatar_id,login_count',
  creator_posts:'id,author_id,category,title,content,event_date,hidden,creator_roles,brand_name,event_name,event_mode',creator_comments:'id,post_id,author_id,content,creator_roles,kind,needs,can_offer,availability,work_url',creator_interests:'post_id,member_id',creator_reports:'post_id,reporter_id,reason,resolved',
  member_friendships:'id,requester_id,recipient_id,status',member_messages:'id,friendship_id,sender_id,content,client_id',
  sponsors:'id,owner_id,name,tags', deals:'id,owner_id,sponsor_id,risk_flags,stage_value_score,expected_benefit,condition_checks,risk_checks,event_post_id,participation_goals,creative_plan,planned_hours',
  base_price_rules:'id,owner_id,target_price,score_bands', creator_context:'owner_id,account_stage,current_audience,target_audience,fan_demographics,production_cost',
  creator_preferences:'owner_id,preferred_category_tags,blacklist_category_tags,risk_check_items',
  note_categories:'id,owner_id',sponsor_notes:'id,owner_id,category_id',
  offer_versions:'id,owner_id,version_number',deal_decisions:'id,owner_id,offer_version_id,context_snapshot,rules_snapshot',deal_outcomes:'id,owner_id,benefit_status,reflection,next_adjustment,review_completed,performance_metrics,creative_review',
  decision_references:'decision_id,reference_deal_id,owner_id,reason',
  deal_status_history:'id,owner_id',member_avatars:'id,owner_id,status',deal_photos:'id,owner_id,slot,status',
  personal_score_weights:'owner_id,value_weight',system_score_weights:'id,value_weight',system_score_rules:'id,value_bands,risk_check_items',
  login_accounts:'owner_id,username',login_challenges:'id,code_hash,binding_hash,consumed',
  api_rate_limits:'key,window_start,hits',email_jobs:'id,status',member_requests:'id,member_id,password_hash,password_changed_at',member_sessions:'id,member_id,refresh_hash,access_hash,access_expires_at,expires_at',member_password_tokens:'token_hash,member_id,expires_at'
}
const functions = ['validate_case_event','creator_forum','member_activity','count_member_login','save_site_translations','enforce_note_category_limit','member_community','take_rate_limit','consume_challenge','reserve_photo','verify_member_password','set_member_password','create_local_member','consume_member_password_token','member_session_valid','save_member_review_decision','delete_empty_case','save_review_decision']
const environmentKeys = ['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY','SUPABASE_JWKS_URL','SUPABASE_MANAGEMENT_ACCESS_TOKEN','brevo_API_Key','brevo_Sender']
const literal = value => "'"+String(value).replaceAll("'","''")+"'"

export function projectRef(env) {
  let hostname
  try { hostname=new URL(env.SUPABASE_URL).hostname } catch { throw new HttpError(503,'SUPABASE_URL 格式不正確。') }
  const inferred=hostname.match(/^([a-z0-9]{20})\.supabase\.co$/)?.[1]
  const explicit=env.SUPABASE_PROJECT_REF?.trim()
  if(explicit && !/^[a-z0-9]{20}$/.test(explicit)) throw new HttpError(503,'SUPABASE_PROJECT_REF 格式不正確。')
  if(inferred && explicit && inferred!==explicit) throw new HttpError(503,'SUPABASE_PROJECT_REF 與 SUPABASE_URL 不一致，已停止資料庫操作。')
  if(!inferred && !explicit) throw new HttpError(503,'自訂 Supabase 網址需另外設定 SUPABASE_PROJECT_REF。')
  return inferred || explicit
}

function failure(error) {
  const code=/^[A-Z0-9_]{2,20}$/.test(error?.code || '')?error.code:'UNAVAILABLE'
  const text= ['42P01','PGRST205'].includes(code)?'缺少資料表，請檢查基礎建置與增補。':
    ['42703','PGRST204'].includes(code)?'缺少欄位，需套用增補。':
    ['42883','PGRST202'].includes(code)?'缺少函式，需套用增補。':
    code==='42501'?'資料表權限不足，請確認 Secret Key 與增補權限設定。':
    '服務無法讀取；請檢查專案是否暫停、金鑰與網路。'
  const column=missingColumn(error)
  return {status:'error',code,message:column?`${text} 欄位：${column}`:text}
}

export async function managementQuery(env, query, readOnly=true) {
  if(!env.SUPABASE_MANAGEMENT_ACCESS_TOKEN) throw new HttpError(503,'請先在 Worker Secrets 設定 SUPABASE_MANAGEMENT_ACCESS_TOKEN；一般 Supabase Secret Key 不能代替。')
  let response
  try {
    response=await fetch(`https://api.supabase.com/v1/projects/${projectRef(env)}/database/query`,{
      method:'POST',headers:{Authorization:`Bearer ${env.SUPABASE_MANAGEMENT_ACCESS_TOKEN}`,'Content-Type':'application/json'},
      body:JSON.stringify({query,read_only:readOnly}),signal:AbortSignal.timeout(60000),redirect:'error'
    })
  } catch(e) {
    if(e instanceof HttpError) throw e
    throw new HttpError(504,readOnly?'管理 API 連線逾時，請稍後重新檢查。':'執行結果尚未確認，請先按「重新檢查」確認版本紀錄，不要連續重送。')
  }
  let data;try {data=await response.json()} catch {throw new HttpError(502,'管理 API 回應格式不正確，請重新檢查執行狀態。')}
  if(!response.ok) {
    if(response.status===401 || response.status===403) throw new HttpError(503,'管理 Token 無效或缺少此專案的 Database 權限。')
    if(response.status===429) throw new HttpError(429,'Supabase 管理 API 限流，請稍後再試。')
    const message=JSON.stringify(data)
    if(message.includes('lock timeout')) throw new HttpError(409,'另一個管理者正在執行增補，請稍後重新檢查。')
    if(message.includes('checksum mismatch')) throw new HttpError(409,'已套用版本與目前 SQL 不同，請使用新的 migration 版本，不可覆蓋舊紀錄。')
    if(message.includes('pic/photo must be private')) throw new HttpError(409,'pic／photo 中有公開 bucket，請先在 Supabase 確認並改為私有，再重試。')
    if(message.includes('relation') && message.includes('does not exist')) throw new HttpError(409,'缺少基礎資料表；此按鈕只套用增補，不會重跑 all.sql。')
    throw new HttpError(503,`資料庫操作未確認成功（管理 API HTTP ${response.status}）；請重新檢查版本與缺少項目。`)
  }
  return data
}

const catalogueQuery = `select
  (select json_agg(proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname in (${functions.map(literal).join(',')})) as functions,
  to_regclass('counter_maintenance.applied_migrations') is not null as has_history;`

export async function diagnostics(env,db) {
  const started=Date.now(), checks=[]
  const environment=environmentKeys.map(name=>({name,configured:Boolean(env[name])}))
  let target=null,configurationError=null
  try {target=projectRef(env)} catch(e) {configurationError=e.message}
  // GET with limit zero returns structured PostgREST errors but no business rows.
  // HEAD omits the error body, hiding missing-column codes behind UNAVAILABLE.
  for(let i=0, entries=Object.entries(requiredTables);i<entries.length;i+=4) {
    await Promise.all(entries.slice(i,i+4).map(async([table,columns])=>{
      try {const r=await db.admin.from(table).select(columns).limit(0);checks.push({name:table,group:'資料表／欄位',...(r.error?failure(r.error):{status:'ok',message:'API 結構可讀'})})}
      catch {checks.push({name:table,group:'資料表／欄位',...failure()})}
    }))
  }
  for(const bucket of ['pic','photo']) {
    try {
      const r=await db.admin.storage.getBucket(bucket)
      checks.push({name:bucket,group:'Storage',...(r.error?{status:'error',message:'Bucket 不存在或無權讀取，請檢查 Storage 設定。'}:r.data.public?{status:'error',message:'目前為公開 bucket，請先手動確認改為私有。'}:{status:'ok',message:'私有 bucket 存在；此檢查沒有上傳或刪除照片。'})})
    } catch {checks.push({name:bucket,group:'Storage',...failure()})}
  }
  checks.unshift({name:'目前管理者',group:'登入',status:'ok',message:'JWT 簽章與啟用中的 admin 身分已驗證。'})
  let applied=null,management={status:'not_configured',message:'連線診斷可使用；執行增補另需設定管理 Token。'}
  if(env.SUPABASE_MANAGEMENT_ACCESS_TOKEN && target) {
    try {
      const rows=await managementQuery(env,catalogueQuery), info=rows?.[0]
      if(!info) throw new HttpError(502,'無法解析資料庫結構回應。')
      for(const name of functions) checks.push({name,group:'後端函式',status:info.functions?.includes(name)?'ok':'error',message:info.functions?.includes(name)?'函式存在':'函式缺少，需套用增補。'})
      if(info.has_history) {
        const history=await managementQuery(env,`select id,checksum,applied_at from counter_maintenance.applied_migrations where id=${literal(migration.id)};`)
        applied=history?.[0] || null
      }
      management={status:'ok',message:'管理 API 可讀取資料庫結構；寫入權限將於執行時驗證。'}
    } catch(e) {management={status:'error',message:e instanceof HttpError?e.message:'管理 API 無法連線。'}}
  }
  const failures=checks.filter(c=>c.status==='error').length
  return {checked_at:new Date().toISOString(),elapsed_ms:Date.now()-started,project_ref:target,configuration_error:configurationError,environment,checks,
    overall:failures?'attention':'ok',management,
    migration:{id:migration.id,checksum:migration.checksum,applied,can_apply:management.status==='ok' && !applied,checksum_matches:applied?applied.checksum===migration.checksum:null,
      summary:['補齊執行環境欄位、規則表與受限函式','收緊會員與圖片資料的存取權限','不存在時建立 pic／photo 私有 bucket','保留既有廠商、案件、會員、照片與自訂評分參數']}}
}

export function migrationQuery(profileId) {
  z.uuid().parse(profileId)
  const start=migration.sql.indexOf('\nbegin;'),end=migration.sql.lastIndexOf('\ncommit;')
  if(start<0 || end<=start || migration.sql.slice(end).trim()!=='commit;') throw new Error('Invalid reviewed migration envelope')
  const inner=migration.sql.slice(start+'\nbegin;'.length,end)
  return `begin;
set local lock_timeout='5s';
set local statement_timeout='45s';
select pg_advisory_xact_lock(hashtext('counter-maintenance-migrations'));
create schema if not exists counter_maintenance;
revoke all on schema counter_maintenance from public,anon,authenticated;
create table if not exists counter_maintenance.applied_migrations(id text primary key,checksum text not null,applied_by uuid not null,applied_at timestamptz not null default now());
revoke all on counter_maintenance.applied_migrations from public,anon,authenticated;
do $counter_apply$
begin
 if exists(select 1 from counter_maintenance.applied_migrations where id=${literal(migration.id)} and checksum<>${literal(migration.checksum)}) then
  raise exception 'checksum mismatch';
 end if;
 if not exists(select 1 from counter_maintenance.applied_migrations where id=${literal(migration.id)}) then
  execute ${literal(inner)};
  insert into counter_maintenance.applied_migrations(id,checksum,applied_by) values(${literal(migration.id)},${literal(migration.checksum)},${literal(profileId)});
 end if;
end $counter_apply$;
notify pgrst, 'reload schema';
commit;
select id,checksum,applied_at from counter_maintenance.applied_migrations where id=${literal(migration.id)};`
}

export async function maintenanceRoute(req,env,db,profile,path) {
  adminOnly(profile)
  if(req.method==='GET' && path==='/admin/database/status') return diagnostics(env,db)
  if(req.method==='GET' && path==='/admin/database/migration') return {id:migration.id,checksum:migration.checksum,sql:migration.sql}
  if(req.method==='POST' && path==='/admin/database/apply') {
    const input=z.object({id:z.literal(migration.id),checksum:z.literal(migration.checksum),confirmed:z.literal(true)}).strict().parse(await body(req))
    const result=await managementQuery(env,migrationQuery(profile.id),false)
    // Only expose known ledger columns. Never relay SQL result/error bodies to the browser.
    const row=Array.isArray(result)?result.find(r=>r.id===input.id):null
    return {ok:true,id:input.id,checksum:input.checksum,applied_at:row?.applied_at || null,message:'增補請求已完成；請重新檢查。資料 API 的 schema cache 可能需要數秒更新。'}
  }
  throw new HttpError(404,'找不到此維護操作。')
}
