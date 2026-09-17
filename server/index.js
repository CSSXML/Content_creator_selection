import { memberDataClient } from './member-data.js'
import {readTranslations,adminTranslations} from './translations.js'
import {forumRoute} from './forum.js'
import { communityRoute } from './community.js'
import {audienceText} from '../shared/audience.js'
import { passwordSchema,tokenHash,startMemberSession,memberAuthConfigured } from './member-auth.js'
import { maintenanceRoute } from './maintenance.js'
import { envAdminLogin, envAdminProfile, clearEnvAdmin } from './env-admin.js'
import { z, ZodError } from 'zod'
import { clients,cookie,authenticate,body,check,HttpError,rate,allRows,adminOnly,sessionCookies,setCookie } from './core.js'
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
  if(path==='/health' && method==='GET') return {ok:true,configured:['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY'].every(k=>!!env[k])}
  if(path==='/translations'&&method==='GET')return readTranslations(clients(env))
  if(path==='/auth/admin-login' && method==='POST')return envAdminLogin(req,env,headers)
  if(path==='/auth/logout' && method==='POST' && cookie(req,'counter_admin')) {clearEnvAdmin(req,headers);sessionCookies(headers,req,null);return {ok:true}}
  const environmentAdmin=path.startsWith('/auth/')?null:await envAdminProfile(req,env)
  if(environmentAdmin && path==='/me' && method==='GET')return environmentAdmin
  if(environmentAdmin && !path.startsWith('/admin/') && path!=='/state')throw new HttpError(403,'此登入方式僅供管理功能使用，個人工作空間請使用會員登入。')
  const db=clients(env)
  const auth=await authRoute(req,env,db,path,headers); if(auth!==undefined) return auth
  if(path==='/auth/password-reset' && method==='POST') {
    await rate(req,env,db.admin,'reset',5)
    mailConfigured(env)
    const {email}=z.object({email:z.email().toLowerCase()}).parse(await body(req))
    // Identical response; actual lookup and delivery run outside request timing.
    ctx.waitUntil((async()=>{
      const record=check(await db.admin.from('member_requests').select('member_id').eq('email',email).maybeSingle())
      const member=record?.member_id;if(!member)return
      const job=check(await db.admin.from('email_jobs').insert({recipient_email:email,job_type:'password_reset',related_member_id:member}).select().single())
      await sendJob(db.admin,env,req,job)
    })().catch(()=>{}))
    return {ok:true,message:'若此 Email 有有效帳號，將收到密碼重設信。'}
  }
  if(path==='/auth/password' && method==='POST') {
    memberAuthConfigured(env)
    await rate(req,env,db.admin,'password',15)
    const {password}=z.object({password:passwordSchema}).strict().parse(await body(req))
    const reset=cookie(req,'counter_reset')
    let member
    if(reset){member=check(await db.admin.rpc('consume_member_password_token',{p_hash:await tokenHash(reset),p_password:password}));if(!member)throw new HttpError(400,'連結已過期或已使用，請重新申請。')}
    else{const owner=await authenticate(req,env,db);member=owner.id;check(await db.admin.rpc('set_member_password',{p_member:member,p_password:password}))}
    setCookie(headers,req,'counter_reset','',0);await startMemberSession(req,env,db,headers,member);return {ok:true}
  }
  let profile=environmentAdmin || await authenticate(req,env,db)
  if(!environmentAdmin)db.user=memberDataClient(db.admin,profile.id)
  if(path==='/me' && method==='GET') return profile
  if(path==='/me/activity' && method==='GET')return check(await db.admin.rpc('member_activity',{p_owner:profile.id}))
  if(path==='/admin/translations')return adminTranslations(req,db,profile)
  if(path.startsWith('/forum/')||path.startsWith('/admin/forum/'))return forumRoute(req,env,db,profile,path)
  if(path.startsWith('/community/'))return communityRoute(req,env,db,profile,path)
  if(path.startsWith('/admin/database/')) return maintenanceRoute(req,env,db,profile,path)
  if(environmentAdmin && path==='/state' && method==='GET')return {profile,system_weights:check(await db.admin.from('system_score_weights').select('*').eq('id',1).single()),system_rules:check(await db.admin.from('system_score_rules').select('*').eq('id',1).single())}
  if(path==='/state' && method==='GET') return state(db,profile)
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
      if(table==='note_categories'&&method==='POST'){
        const existing=check(await db.user.from(table).select('id').eq('owner_id',profile.id).limit(2))
        if(existing.length>=2)throw new HttpError(409,'每位會員最多只能新增兩項備註分類。請編輯或刪除現有分類。')
      }
      if(table==='deals') {
        const sponsor=check(await db.user.from('sponsors').select('id').eq('id',parsed.sponsor_id).maybeSingle())
        if(!sponsor)throw new HttpError(403,'請先建立或選擇自己的合作廠商。')
      }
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
      if(key==='context'&&parsed.fan_demographics)parsed.current_audience=audienceText(parsed.fan_demographics)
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
        return allRows(db.admin,t,undefined,t==='member_requests'?'id,email,username,nickname,desired_role,member_id,created_at':'*')
      }))
      return {members:profiles.map(p=>({...p,username:accounts.find(a=>a.owner_id===p.id)?.username})),jobs,requests:requests.filter(r=>!r.member_id)}
    }
    if(path==='/admin/members' && method==='POST') {
      const b=memberSchema.extend({password:passwordSchema}).parse(await body(req))
      check(await db.admin.rpc('create_local_member',{p_request:b.request_id,p_username:b.username,p_email:b.email,p_nickname:b.nickname,p_role:b.role,p_password:b.password,p_actor:environmentAdmin?null:profile.id,p_environment:environmentAdmin?profile.nickname:null}))
      return {ok:true}
    }
    const memberPassword=path.match(/^\/admin\/members\/([\da-f-]+)\/password$/i)
    if(memberPassword && method==='PUT') {
      const id=z.uuid().parse(memberPassword[1])
      const {password}=z.object({password:passwordSchema}).strict().parse(await body(req))
      check(await db.admin.from('profiles').select('id').eq('id',id).single())
      check(await db.admin.rpc('set_member_password',{p_member:id,p_password:password}))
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
