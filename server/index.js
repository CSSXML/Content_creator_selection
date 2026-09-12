import { maintenanceRoute } from './maintenance.js'
import { envAdminLogin, envAdminProfile, clearEnvAdmin } from './env-admin.js'
import { z, ZodError } from 'zod'
import { clients,cookie,authenticate,body,check,HttpError,rate,allRows,adminOnly,sessionCookies } from './core.js'
import { authRoute } from './auth.js'
import { imagesRoute } from './images.js'
import { mailConfigured,sendJob } from './mail.js'
import { resources,settings,memberSchema,weightsSchema,decisionInput } from '../shared/validation.js'
import { scoreDeals } from '../shared/scoring.js'

async function state(db,profile) {
  const names=['sponsors','deals','note_categories','sponsor_notes','base_price_rules','deal_decisions','deal_outcomes','offer_versions','deal_status_history','decision_references']
  const rows=await Promise.all(names.map(t=>allRows(db.user,t,profile.id)))
  const data=Object.fromEntries(names.map((k,i)=>[k,rows[i]]))
  for(const [key,table] of Object.entries({context:'creator_context',preferences:'creator_preferences',personal_weights:'personal_score_weights'})) data[key]=check(await db.user.from(table).select('*').eq('owner_id',profile.id).maybeSingle())
  data.system_weights=check(await db.user.from('system_score_weights').select('*').eq('id',1).single())
  data.system_rules=check(await db.user.from('system_score_rules').select('*').eq('id',1).single())
  data.deals=scoreDeals(data.deals,{preferences:data.preferences || {},weights:data.personal_weights || data.system_weights,rules:data.base_price_rules,sponsors:data.sponsors,systemRules:data.system_rules})
  data.profile=profile
  return data
}

async function api(req,env,headers,ctx) {
  const path=new URL(req.url).pathname.slice(4), method=req.method
  // Same-origin cookies: never allow cross-origin state-changing requests.
  if(method!=='GET' && method!=='HEAD') {
    const origin=req.headers.get('Origin'), expected=env.APP_ORIGIN || new URL(req.url).origin
    if(origin!==expected) throw new HttpError(403,'請從本站操作。')
  }
  if(path==='/health' && method==='GET') return {ok:true,configured:['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY','SUPABASE_JWKS_URL'].every(k=>!!env[k])}
  if(path==='/auth/admin-login' && method==='POST')return envAdminLogin(req,env,headers)
  if(path==='/auth/logout' && method==='POST' && cookie(req,'counter_admin')) {clearEnvAdmin(req,headers);sessionCookies(headers,req,null);return {ok:true}}
  const environmentAdmin=path.startsWith('/auth/')?null:await envAdminProfile(req,env)
  if(environmentAdmin && path==='/me' && method==='GET')return environmentAdmin
  if(environmentAdmin && !path.startsWith('/admin/') && path!=='/state')throw new HttpError(403,'此登入方式僅供管理功能使用，個人工作空間請使用會員登入。')
  const db=clients(env,cookie(req,'counter_access'))
  const auth=await authRoute(req,env,db,path,headers); if(auth!==undefined) return auth
  if(path==='/auth/password-reset' && method==='POST') {
    await rate(req,env,db.admin,'reset',5)
    mailConfigured(env)
    const {email}=z.object({email:z.email().toLowerCase()}).parse(await body(req))
    // Identical response; actual lookup and delivery run outside request timing.
    ctx.waitUntil((async()=>{
      const resolved=check(await db.admin.rpc('resolve_login_email',{p_identifier:email}))
      if(!resolved) return
      const member=check(await db.admin.rpc('find_auth_user',{p_email:resolved}))
      const job=check(await db.admin.from('email_jobs').insert({recipient_email:resolved,job_type:'password_reset',related_member_id:member}).select().single())
      await sendJob(db.admin,env,req,job)
    })().catch(()=>{}))
    return {ok:true,message:'若此 Email 有有效帳號，將收到密碼重設信。'}
  }
  let profile=environmentAdmin || await authenticate(req,env,db)
  if(path==='/me' && method==='GET') return profile
  if(path.startsWith('/admin/database/')) return maintenanceRoute(req,env,db,profile,path)
  if(environmentAdmin && path==='/state' && method==='GET')return {profile,system_weights:check(await db.admin.from('system_score_weights').select('*').eq('id',1).single()),system_rules:check(await db.admin.from('system_score_rules').select('*').eq('id',1).single())}
  if(path==='/state' && method==='GET') return state(db,profile)
  if(path==='/auth/password' && method==='POST') {
    const {password}=z.object({password:z.string().min(12).max(128)}).parse(await body(req))
    const session=check(await db.user.auth.setSession({access_token:cookie(req,'counter_access'),refresh_token:cookie(req,'counter_refresh')}));
    const result=await db.user.auth.updateUser({password});
    if(result.error) throw new HttpError(400,'無法更新密碼，請確認密碼規則或重新取得重設連結。');
    sessionCookies(headers,req,session.session); return {ok:true}
  }
  if(path==='/me/avatar') return imagesRoute(req,db,profile,null,null)
  const imageMatch=path.match(/^\/deals\/([\da-f-]+)\/photos(?:\/([\da-f-]+))?$/i)
  if(imageMatch) return imagesRoute(req,db,profile,z.uuid().parse(imageMatch[1]),imageMatch[2]?z.uuid().parse(imageMatch[2]):null)
  const resourceMatch=path.match(/^\/data\/([a-z_]+)(?:\/([\da-f-]+))?$/i)
  if(resourceMatch) {
    const [,table,id]=resourceMatch
    if(table==='deal_decisions' && method==='POST') {
      const input=decisionInput.parse(await body(req));
      return check(await db.user.rpc('save_review_decision',{p_input:input}));
    }
    if(table==='deal_decisions' && method==='PUT')throw new HttpError(405,'決策採新增版本保存，不可覆寫舊版。');
    if(!resources[table]) throw new HttpError(404,'找不到此功能。')
    if(id) z.uuid().parse(id)
    if(method==='POST' || method==='PUT') {
      const raw=await body(req), parsed=resources[table].parse(raw)
      if(method==='PUT' && !id) throw new HttpError(400,'缺少資料 ID。')
      const result=method==='PUT'?db.user.from(table).update(parsed).eq('id',id).eq('owner_id',profile.id):db.user.from(table).insert({...parsed,owner_id:profile.id})
      return check(await result.select().single())
    }
    if(method==='DELETE' && id) {
      if(table==='deals') check(await db.admin.rpc('delete_empty_case',{p_owner:profile.id,p_deal:id}))
      else check(await db.user.from(table).delete().eq('id',id).eq('owner_id',profile.id))
      return {ok:true}
    }
  }
  const settingMatch=path.match(/^\/settings\/(profile|context|preferences|weights)$/)
  if(settingMatch) {
    const key=settingMatch[1],table={profile:'profiles',context:'creator_context',preferences:'creator_preferences',weights:'personal_score_weights'}[key]
    if(method==='DELETE' && key==='weights') { check(await db.user.from(table).delete().eq('owner_id',profile.id));return {ok:true} }
    if(method==='PUT') {
      const parsed=settings[key].parse(await body(req))
      check(await (key==='profile'?db.user.from(table).update(parsed).eq('id',profile.id):db.user.from(table).upsert({...parsed,owner_id:profile.id},{onConflict:'owner_id'})))
      return {ok:true}
    }
  }
  if(path.startsWith('/admin/')) {
    adminOnly(profile)
    if(path==='/admin/score-weights' && method==='GET') return {system_weights:check(await db.admin.from('system_score_weights').select('*').eq('id',1).single()),system_rules:check(await db.admin.from('system_score_rules').select('*').eq('id',1).single())}
    if(path==='/admin/members' && method==='GET') {
      const [profiles,accounts,jobs,requests]=await Promise.all(['profiles','login_accounts','email_jobs','member_requests'].map(async t=>{
        if(t==='login_accounts') return check(await db.admin.from(t).select('owner_id,username'))
        return allRows(db.admin,t)
      }))
      return {members:profiles.map(p=>({...p,username:accounts.find(a=>a.owner_id===p.id)?.username})),jobs,requests:requests.filter(r=>!r.member_id)}
    }
    if(path==='/admin/members' && method==='POST') {
      mailConfigured(env)
      const b=memberSchema.parse(await body(req))
      let r=check(await db.admin.from('member_requests').select('*').eq('id',b.request_id).maybeSingle())
      if(!r) {
        if(check(await db.admin.rpc('find_auth_user',{p_email:b.email}))) throw new HttpError(409,'此 Email 已建立，請至會員列表管理。')
        r=check(await db.admin.from('member_requests').insert({id:b.request_id,email:b.email,username:b.username,nickname:b.nickname,desired_role:b.role,created_by:environmentAdmin?null:profile.id,...(environmentAdmin?{created_by_environment:profile.nickname}:{})}).select().single())
      }
      if(r.email!==b.email || r.username!==b.username || r.desired_role!==b.role || r.nickname!==b.nickname) throw new HttpError(409,'請求已綁定其他會員資料，請重新開啟新增表單。')
      let uid=r.member_id || check(await db.admin.rpc('find_auth_user',{p_email:b.email}))
      if(!uid) {
        const result=await db.admin.auth.admin.generateLink({type:'invite',email:b.email})
        if(result.error) throw new HttpError(503,'建立帳號失敗，可使用同一表單重試。')
        uid=result.data.user.id
      }
      check(await db.admin.rpc('finish_member',{p_request:r.id,p_user:uid}))
      let job=check(await db.admin.from('email_jobs').select('*').eq('id',r.id).maybeSingle())
      if(!job) job=check(await db.admin.from('email_jobs').insert({id:r.id,recipient_email:r.email,related_member_id:uid,job_type:'welcome'}).select().single())
      return {ok:true,mail:job.status==='pending'?await sendJob(db.admin,env,req,job):{status:job.status}}
    }
    const memberPassword=path.match(/^\/admin\/members\/([\da-f-]+)\/password$/i)
    if(memberPassword && method==='PUT') {
      const id=z.uuid().parse(memberPassword[1])
      const {password}=z.object({password:z.string().min(12,'密碼至少需要 12 個字元').max(128,'密碼最多 128 個字元')}).strict().parse(await body(req))
      check(await db.admin.from('profiles').select('id').eq('id',id).single())
      const {error}=await db.admin.auth.admin.updateUserById(id,{password})
      if(error) throw new HttpError(error.status===422?400:503,'無法修改密碼，請確認密碼符合帳戶安全規則後再試。')
      return {ok:true}
    }
    const member=path.match(/^\/admin\/members\/([\da-f-]+)$/i)
    if(member && method==='PATCH') {
      const id=z.uuid().parse(member[1]), b=z.object({is_active:z.boolean()}).parse(await body(req))
      if(id===profile.id) throw new HttpError(400,'不可停用自己的管理帳號。')
      check(await db.admin.from('profiles').update(b).eq('id',id).select('id').single()); return {ok:true}
    }
    const mail=path.match(/^\/admin\/mail\/([\da-f-]+)\/retry$/i)
    if(mail && method==='POST') {
      const job=check(await db.admin.from('email_jobs').select('*').eq('id',z.uuid().parse(mail[1])).single())
      if(job.next_retry_at && new Date(job.next_retry_at)>new Date()) throw new HttpError(429,'請稍後再重寄。')
      const active=check(await db.admin.from('profiles').select('is_active').eq('id',job.related_member_id).single())
      if(!active.is_active) throw new HttpError(409,'帳號已停用。')
      return sendJob(db.admin,env,req,job)
    }
    if(path==='/admin/score-weights' && method==='PUT') { const b=weightsSchema.parse(await body(req));check(await db.admin.from('system_score_weights').update({...b,updated_by:environmentAdmin?null:profile.id}).eq('id',1).select().single());return {ok:true} }
    if(path==='/admin/score-rules' && method==='PUT') { const b=settings.rules.parse(await body(req));check(await db.admin.from('system_score_rules').update(b).eq('id',1));return {ok:true} }
  }
  throw new HttpError(404,'找不到此功能。')
}
export default {
  async fetch(req,env,ctx) {
    if(!new URL(req.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(req)
    const headers=new Headers({'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'})
    try { return new Response(JSON.stringify(await api(req,env,headers,ctx)),{headers}) }
    catch(e) {
      const status=e instanceof ZodError?400:e instanceof HttpError?e.status:500
      const message=e instanceof ZodError?e.issues.map(i=>i.message).slice(0,3).join('；'):e instanceof HttpError?e.message:'操作失敗，請稍後再試。'
      return new Response(JSON.stringify({error:message}),{status,headers})
    }
  }
}
