import {it,expect,vi,afterEach} from 'vitest'
import {diagnostics,managementQuery,maintenanceRoute,migrationQuery,projectRef} from '../server/maintenance.js'
import {rate,hmac} from '../server/core.js'
import {authRoute} from '../server/auth.js'
import migration from '../server/runtime-migration.generated.js'
const ref='abcdefghijklmnopqrst'
const env={SUPABASE_URL:`https://${ref}.supabase.co`,SUPABASE_SECRET_KEY:'fixture-secret',SUPABASE_PUBLISHABLE_KEY:'fixture-public',SUPABASE_JWKS_URL:`https://${ref}.supabase.co/auth/v1/.well-known/jwks.json`,SUPABASE_MANAGEMENT_ACCESS_TOKEN:'fixture-management'}
const profile={id:'00000000-0000-4000-8000-000000000001',role:'admin',is_active:true}
const request=(data,path='/admin/database/apply')=>new Request('https://counter.test/api'+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://counter.test'},body:JSON.stringify(data)})
afterEach(()=>vi.unstubAllGlobals())
it('targets only the configured project and rejects conflicting refs',()=>{
 expect(projectRef(env)).toBe(ref)
 expect(()=>projectRef({...env,SUPABASE_PROJECT_REF:'bbbbbbbbbbbbbbbbbbbb'})).toThrow('不一致')
})
it('requires a management token, without network calls when absent',async()=>{
 const fetch=vi.fn();vi.stubGlobal('fetch',fetch)
 await expect(managementQuery({...env,SUPABASE_MANAGEMENT_ACCESS_TOKEN:''},'select 1')).rejects.toThrow('SUPABASE_MANAGEMENT_ACCESS_TOKEN')
 expect(fetch).not.toHaveBeenCalled()
})
it('does not allow non-admin maintenance operations',async()=>{
 await expect(maintenanceRoute(request({}),env,{}, {...profile,role:'member'},'/admin/database/apply')).rejects.toThrow('管理員')
})
it('rejects arbitrary SQL or a stale checksum before making a request',async()=>{
 const fetch=vi.fn();vi.stubGlobal('fetch',fetch)
 await expect(maintenanceRoute(request({id:migration.id,checksum:migration.checksum,confirmed:true,query:'drop table profiles'}),env,{},profile,'/admin/database/apply')).rejects.toThrow()
 await expect(maintenanceRoute(request({id:migration.id,checksum:'stale',confirmed:true}),env,{},profile,'/admin/database/apply')).rejects.toThrow()
 expect(fetch).not.toHaveBeenCalled()
})
it('executes only the packaged migration, with transaction lock and a private version ledger',async()=>{
 const fetch=vi.fn(async()=>new Response(JSON.stringify([{id:migration.id,checksum:migration.checksum,applied_at:'2026-09-06T00:00:00Z'}]),{status:201}));vi.stubGlobal('fetch',fetch)
 const r=await maintenanceRoute(request({id:migration.id,checksum:migration.checksum,confirmed:true}),env,{},profile,'/admin/database/apply')
 expect(r.ok).toBe(true)
 const [url,options]=fetch.mock.calls[0],b=JSON.parse(options.body)
 expect(url).toBe(`https://api.supabase.com/v1/projects/${ref}/database/query`)
 expect(b.read_only).toBe(false);expect(b.query).toContain('pg_advisory_xact_lock');expect(b.query).toContain('if not exists(select 1 from counter_maintenance.applied_migrations')
 expect(b.query).not.toMatch(/truncate|drop\s+table|insert into auth\.users/i)
 expect(JSON.stringify(r)).not.toContain(env.SUPABASE_MANAGEMENT_ACCESS_TOKEN)
})
it('does not leak provider error payloads or retry an uncertain write',async()=>{
 const fetch=vi.fn(async()=>{throw new Error(env.SUPABASE_MANAGEMENT_ACCESS_TOKEN)});vi.stubGlobal('fetch',fetch)
 await expect(managementQuery(env,migrationQuery(profile.id),false)).rejects.toThrow('結果尚未確認')
 expect(fetch).toHaveBeenCalledTimes(1)
})
it('reports missing columns, missing configuration and bucket state without reading business rows',async()=>{
 let calls=0
 const db={admin:{from(table){return {select(columns,options){expect(options?.head).not.toBe(true);return {limit:async limit=>{expect(limit).toBe(0);calls++;return table==='deals'?{error:{code:'42703',message:'private raw failure'}}:{data:null}}}}}},storage:{getBucket:async name=>({data:{public:name==='photo'}})}}}
 const report=await diagnostics({...env,SUPABASE_MANAGEMENT_ACCESS_TOKEN:''},db)
 expect(calls).toBeGreaterThan(15);expect(report.overall).toBe('attention');expect(report.migration.can_apply).toBe(false)
 expect(report.checks.find(c=>c.name==='deals').code).toBe('42703');expect(report.checks.find(c=>c.name==='photo').status).toBe('error')
 expect(JSON.stringify(report)).not.toContain('fixture-secret');expect(JSON.stringify(report)).not.toContain('private raw failure')
})
it('bootstrap rate limiting fails closed and only falls back for a missing function',async()=>{
 const db={rpc:async()=>({error:{code:'PGRST202'}})}
 await expect(rate(new Request('https://counter.test'),env,db,'login')).rejects.toThrow('AUTH_BOOTSTRAP_LIMITER')
 const limit=vi.fn(async()=>({success:false}))
 await expect(rate(new Request('https://counter.test'),{...env,AUTH_BOOTSTRAP_LIMITER:{limit}},db,'login')).rejects.toThrow('頻繁')
 await expect(rate(new Request('https://counter.test'),{...env,AUTH_BOOTSTRAP_LIMITER:{limit}},{rpc:async()=>({error:{code:'42501'}})},'login')).rejects.toThrow('權限')
 expect(limit).toHaveBeenCalledTimes(1)
})
it('fails closed when local credential migration is missing, consuming CAPTCHA once',async()=>{
 const id='30000000-0000-4000-8000-000000000001',binding='fixture-binding',code='001234'
 const row={code_hash:await hmac(env,`${id}:${code}`),expires_at:new Date(Date.now()+300000).toISOString()};let used=false
 const db={admin:{rpc:async()=>({error:{code:'PGRST202'}}),from(table){
  const q={update(){return q},eq(){return q},select(){return q},maybeSingle:async()=>{if(used)return {data:null};used=true;return {data:row}},single:async()=>({data:{is_active:true}})};return q
 }},user:{auth:{signInWithPassword:vi.fn(async()=>({data:{session:{access_token:'test',refresh_token:'test-refresh',expires_in:3600},user:profile}}))}}}
 const e={...env,SUPABASE_JWT_SECRET:'fixture-signing-secret-at-least-32-characters',AUTH_BOOTSTRAP_LIMITER:{limit:async()=>({success:true})}}
 const req=()=>new Request('https://counter.test/api/auth/login',{method:'POST',headers:{'content-type':'application/json',cookie:`counter_challenge=${binding}`},body:JSON.stringify({identifier:'admin@example.test',password:'fixture-password',challenge_id:id,code})})
 await expect(authRoute(req(),e,db,'/auth/login',new Headers())).rejects.toThrow('資料庫缺少')
 await expect(authRoute(req(),e,db,'/auth/login',new Headers())).rejects.toThrow('驗證數字')
 expect(db.user.auth.signInWithPassword).not.toHaveBeenCalled()
})
