import { z } from 'zod'
import { body, check, cookie, setCookie, sessionCookies, hmac, rate, HttpError, missingFunction } from './core.js'
export async function authRoute(req, env, db, path, headers) {
  if (path === '/auth/challenge' && req.method === 'GET') {
    await rate(req,env,db.admin,'challenge',30)
    const previous = cookie(req,'counter_challenge')
    if (previous) check(await db.admin.from('login_challenges').update({ consumed:true,consumed_at:new Date().toISOString() }).eq('binding_hash',await hmac(env,'binding:'+previous)).eq('consumed',false))
    const binding = crypto.randomUUID(), id = crypto.randomUUID()
    // Rejection sampling avoids modulo bias and preserves leading zeroes.
    let n; do { n=crypto.getRandomValues(new Uint32Array(1))[0] } while(n>=4294000000)
    const code=String(n%1000000).padStart(6,'0')
    check(await db.admin.from('login_challenges').insert({id,code_hash:await hmac(env,`${id}:${code}`),binding_hash:await hmac(env,'binding:'+binding),expires_at:new Date(Date.now()+300000).toISOString()}))
    setCookie(headers,req,'counter_challenge',binding,300)
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="70" viewBox="0 0 240 70"><rect width="240" height="70" rx="10" fill="#edf0e7"/><path d="M0 20L240 54M0 60L240 12" stroke="#becabc"/>${[...code].map((c,i)=>`<text x="${20+i*36}" y="46" font-size="32" font-family="monospace" fill="#163e35" transform="rotate(${i%2?5:-5} ${20+i*36} 46)">${c}</text>`).join('')}</svg>`
    return {id,image:'data:image/svg+xml;base64,'+btoa(svg)}
  }
  if (path === '/auth/login' && req.method === 'POST') {
    await rate(req,env,db.admin,'login',15)
    const b=z.object({identifier:z.string().trim().min(1).max(254),password:z.string().min(1).max(256),challenge_id:z.uuid(),code:z.string().regex(/^\d{6}$/)}).parse(await body(req))
    const binding=cookie(req,'counter_challenge')
    const bindingHash=await hmac(env,'binding:'+binding), codeHash=await hmac(env,`${b.challenge_id}:${b.code}`)
    const consumed=await db.admin.rpc('consume_challenge',{p_id:b.challenge_id,p_binding:bindingHash,p_hash:codeHash})
    let ok
    if(missingFunction(consumed.error)) {
      // Atomic compare-and-set against the baseline table, including wrong attempts.
      const row=check(await db.admin.from('login_challenges').update({consumed:true,consumed_at:new Date().toISOString()}).eq('id',b.challenge_id).eq('binding_hash',bindingHash).eq('consumed',false).select('code_hash,expires_at').maybeSingle())
      ok=!!row && row.code_hash===codeHash && new Date(row.expires_at).getTime()>Date.now()
    } else ok=check(consumed)
    if(!ok) throw new HttpError(400,'驗證數字錯誤或已過期，請重新取得。')
    const started=Date.now()
    const resolved=await db.admin.rpc('resolve_login_email',{p_identifier:b.identifier})
    // Before the alias RPC exists, Email login still uses Supabase password verification.
    const email=missingFunction(resolved.error)?(z.email().safeParse(b.identifier).success?b.identifier.toLowerCase():null):check(resolved)
    const {data,error}=email ? await db.user.auth.signInWithPassword({email,password:b.password}) : {data:null,error:true}
    if(error || !data?.session) { await new Promise(r=>setTimeout(r,Math.max(0,700-Date.now()))); throw new HttpError(401,'帳號、Email 或密碼不正確。') }
    const profile=check(await db.admin.from('profiles').select('is_active').eq('id',data.user.id).single())
    if(!profile.is_active) throw new HttpError(401,'帳號、Email 或密碼不正確。')
    setCookie(headers,req,'counter_admin','',0)
    sessionCookies(headers,req,data.session); return {ok:true}
  }
  if (path === '/auth/refresh' && req.method === 'POST') {
    await rate(req,env,db.admin,'refresh',60)
    const {data,error}=await db.user.auth.refreshSession({refresh_token:cookie(req,'counter_refresh')})
    if(error || !data.session) { sessionCookies(headers,req,null); throw new HttpError(401,'請重新登入。') }
    const p=check(await db.admin.from('profiles').select('is_active').eq('id',data.user.id).single())
    if(!p.is_active) { sessionCookies(headers,req,null); throw new HttpError(401,'請重新登入。') }
    sessionCookies(headers,req,data.session); return {ok:true}
  }
  if (path === '/auth/logout' && req.method === 'POST') {
    const token=cookie(req,'counter_access')
    if(token) await db.admin.auth.admin.signOut(token,'local')
    sessionCookies(headers,req,null); return {ok:true}
  }
  if (path === '/auth/verify' && req.method === 'POST') {
    await rate(req,env,db.admin,'verify',15)
    const b=z.object({token_hash:z.string().min(20).max(200),type:z.enum(['invite','recovery'])}).parse(await body(req))
    const {data,error}=await db.user.auth.verifyOtp(b)
    if(error || !data.session) throw new HttpError(400,'連結已過期或已使用，請重新申請。')
    const p=check(await db.admin.from('profiles').select('is_active').eq('id',data.user.id).single())
    if(!p.is_active) throw new HttpError(403,'帳號無法使用。')
    sessionCookies(headers,req,data.session); return {ok:true}
  }
  return undefined
}
