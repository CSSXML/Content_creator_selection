import { SignJWT, jwtVerify } from 'jose'
import { check, cookie, setCookie, sessionCookies, HttpError } from './core.js'
import { z } from 'zod'
export const passwordSchema=z.string().min(12,'密碼至少需要 12 個字元').max(72,'密碼最多 72 個字元').refine(s=>new TextEncoder().encode(s).length<=72,'密碼最多 72 bytes（中文字佔多個 bytes）')
function key(env){if(!env.SUPABASE_JWT_SECRET || env.SUPABASE_JWT_SECRET.length<32)throw new HttpError(503,'會員登入尚未設定，請設定與資料庫 JWT 驗證相符的 SUPABASE_JWT_SECRET。');return new TextEncoder().encode(env.SUPABASE_JWT_SECRET)}
export function memberAuthConfigured(env){key(env)}
export async function tokenHash(value){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('')}
const randomToken=()=>crypto.randomUUID()+crypto.randomUUID()
async function issue(req,env,headers,row,refresh){
 const token=await new SignJWT({role:'authenticated',session_id:row.id}).setProtectedHeader({alg:'HS256'}).setSubject(row.member_id).setIssuer('counter-members').setAudience('authenticated').setIssuedAt().setExpirationTime('15m').sign(key(env))
 setCookie(headers,req,'counter_admin','',0)
 sessionCookies(headers,req,{access_token:token,refresh_token:refresh,expires_in:900})
}
export async function startMemberSession(req,env,db,headers,member){
 key(env)
 const refresh=randomToken(),row={id:crypto.randomUUID(),member_id:member,refresh_hash:await tokenHash(refresh),expires_at:new Date(Date.now()+30*86400000).toISOString()}
 check(await db.admin.from('member_sessions').insert(row));await issue(req,env,headers,row,refresh)
}
export async function refreshMemberSession(req,env,db,headers){
 key(env)
 const next=randomToken(),old=cookie(req,'counter_refresh');if(!old)throw new HttpError(401,'請重新登入。')
 const row=check(await db.admin.from('member_sessions').update({refresh_hash:await tokenHash(next)}).eq('refresh_hash',await tokenHash(old)).gt('expires_at',new Date().toISOString()).select('id,member_id').maybeSingle())
 if(!row)throw new HttpError(401,'請重新登入。')
 const profile=check(await db.admin.from('profiles').select('is_active').eq('id',row.member_id).single());if(!profile.is_active)throw new HttpError(403,'帳號已停用。')
 await issue(req,env,headers,row,next)
}
export async function authenticateMember(req,env,db){
 const token=cookie(req,'counter_access');if(!token)throw new HttpError(401,'請先登入。')
 try{
  const {payload}=await jwtVerify(token,key(env),{algorithms:['HS256'],issuer:'counter-members',audience:'authenticated'})
  if(payload.role!=='authenticated'||!z.uuid().safeParse(payload.sub).success||!z.uuid().safeParse(payload.session_id).success)throw Error('Invalid session')
  const session=check(await db.admin.from('member_sessions').select('id').eq('id',payload.session_id).eq('member_id',payload.sub).gt('expires_at',new Date().toISOString()).maybeSingle());if(!session)throw Error('Expired session')
  const profile=check(await db.admin.from('profiles').select('*').eq('id',payload.sub).single());if(!profile.is_active)throw new HttpError(403,'帳號已停用。');return profile
 }catch(e){if(e instanceof HttpError)throw e;throw new HttpError(401,'登入已過期，請重新登入。')}
}
export async function endMemberSession(req,db){const refresh=cookie(req,'counter_refresh');if(refresh)check(await db.admin.from('member_sessions').delete().eq('refresh_hash',await tokenHash(refresh)))}
