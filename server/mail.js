import { tokenHash } from './member-auth.js'
import { check, HttpError } from './core.js'
const escape = s => s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export function mailConfigured(env) {
  if(!env.brevo_API_Key || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.brevo_Sender || '')) throw new HttpError(503,'郵件尚未設定，請確認 Brevo API key 與寄件 Email。')
}
export async function sendJob(db,env,req,job) {
  mailConfigured(env)
  if(job.status === 'sending') throw new HttpError(409,'此信件的供應商結果待確認，請先至 Brevo 對帳。')
  if(job.attempts >= 5) throw new HttpError(409,'已達重試上限，請確認郵件設定。')
  const claimed=check(await db.from('email_jobs').update({status:'sending',attempts:job.attempts+1,error_message:null}).eq('id',job.id).eq('status',job.status).eq('attempts',job.attempts).select().maybeSingle())
  if(!claimed) throw new HttpError(409,'信件已由其他請求處理。')
  let link, username
  try {
    // Regenerate a fresh link on each explicit retry. Tokens are never stored in the job row.
    const member=check(await db.from('profiles').select('is_active').eq('id',job.related_member_id).single())
    if(!member.is_active)throw Error('inactive')
    const token=crypto.randomUUID()+crypto.randomUUID()
    check(await db.from('member_password_tokens').upsert({member_id:job.related_member_id,token_hash:await tokenHash(token),expires_at:new Date(Date.now()+900000).toISOString()},{onConflict:'member_id'}))
    username=check(await db.from('login_accounts').select('username').eq('owner_id',job.related_member_id).maybeSingle())?.username;
    const origin=env.APP_ORIGIN || new URL(req.url).origin
    link=`${origin}/auth/callback#token_hash=${encodeURIComponent(token)}&type=${job.job_type==='welcome'?'invite':'recovery'}`
  } catch {
    check(await db.from('email_jobs').update({status:'failed',error_message:'無法產生新連結',next_retry_at:new Date(Date.now()+60000).toISOString()}).eq('id',job.id))
    return {status:'failed'}
  }
  let response
  try {
    response=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',signal:AbortSignal.timeout(15000),headers:{'api-key':env.brevo_API_Key,'content-type':'application/json'},body:JSON.stringify({sender:{name:'Counter',email:env.brevo_Sender},to:[{email:job.recipient_email}],subject:job.job_type==='welcome'?'歡迎使用 Counter｜設定密碼':'Counter｜重設密碼',htmlContent:`<p>${job.job_type==='welcome'?'您的 Counter 帳號已建立。':'您申請了密碼重設。'}</p><p>登入帳號：${escape(username || job.recipient_email)}</p><p>登入 Email：${escape(job.recipient_email)}</p><p><a href="${escape(link)}">設定您的密碼</a></p><p>連結有效期依帳戶設定，僅可使用一次；過期請申請重寄。若非本人申請，請忽略本信。需要協助可回覆寄件信箱。</p>`})})
  } catch {
    check(await db.from('email_jobs').update({error_message:'供應商回應不明；請至 Brevo 對帳後再處理'}).eq('id',job.id))
    return {status:'sending'}
  }
  if(!response.ok) {
    // A 5xx may occur after acceptance: leave sending to avoid duplicate delivery.
    const status=response.status>=500?'sending':'failed'
    check(await db.from('email_jobs').update({status,error_message:`Brevo HTTP ${response.status}`,next_retry_at:new Date(Date.now()+60000).toISOString()}).eq('id',job.id))
    return {status}
  }
  let result; try { result=await response.json() } catch { return {status:'sending'} }
  check(await db.from('email_jobs').update({status:'sent',brevo_message_id:result.messageId || null,next_retry_at:null}).eq('id',job.id))
  return {status:'sent'}
}
