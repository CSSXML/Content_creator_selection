import { check, cookie, setCookie, sessionCookies, HttpError } from './core.js'
import { z } from 'zod'
export const passwordSchema=z.string().min(12,'密碼至少需要 12 個字元').max(72,'密碼最多 72 個字元').refine(s=>new TextEncoder().encode(s).length<=72,'密碼最多 72 bytes（中文字佔多個 bytes）')
export function memberAuthConfigured(env){if(!env.SUPABASE_SECRET_KEY)throw new HttpError(503,'請設定 SUPABASE_SECRET_KEY。')}
export async function tokenHash(value){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('')}
const randomToken=()=>crypto.randomUUID()+crypto.randomUUID()
const validToken=value=>/^[a-f0-9-]{72}$/.test(value)
function issue(req,headers,access,refresh){
 setCookie(headers,req,'counter_admin','',0)
 sessionCookies(headers,req,{access_token:access,refresh_token:refresh,expires_in:900})
}
export async function startMemberSession(req,env,db,headers,member){
 memberAuthConfigured(env)
 const refresh=randomToken(),access=randomToken(),row={id:crypto.randomUUID(),member_id:member,refresh_hash:await tokenHash(refresh),access_hash:await tokenHash(access),access_expires_at:new Date(Date.now()+900000).toISOString(),expires_at:new Date(Date.now()+30*86400000).toISOString()}
 check(await db.admin.from('member_sessions').insert(row));issue(req,headers,access,refresh)
}
export async function refreshMemberSession(req,env,db,headers){
 memberAuthConfigured(env)
 const next=randomToken(),access=randomToken(),old=cookie(req,'counter_refresh');if(!validToken(old))throw new HttpError(401,'請重新登入。')
 const row=check(await db.admin.from('member_sessions').update({refresh_hash:await tokenHash(next),access_hash:await tokenHash(access),access_expires_at:new Date(Date.now()+900000).toISOString()}).eq('refresh_hash',await tokenHash(old)).gt('expires_at',new Date().toISOString()).select('id,member_id').maybeSingle())
 if(!row)throw new HttpError(401,'請重新登入。')
 const profile=check(await db.admin.from('profiles').select('is_active').eq('id',row.member_id).single());if(!profile.is_active)throw new HttpError(403,'帳號已停用。')
 issue(req,headers,access,next)
}
export async function authenticateMember(req,env,db){
 const token=cookie(req,'counter_access');if(!token)throw new HttpError(401,'請先登入。')
 if(!validToken(token))throw new HttpError(401,'登入已過期，請重新登入。')
 const session=check(await db.admin.from('member_sessions').select('id,member_id').eq('access_hash',await tokenHash(token)).gt('access_expires_at',new Date().toISOString()).gt('expires_at',new Date().toISOString()).maybeSingle())
 if(!session)throw new HttpError(401,'登入已過期，請重新登入。')
 const profile=check(await db.admin.from('profiles').select('*').eq('id',session.member_id).single());if(!profile.is_active)throw new HttpError(403,'帳號已停用。');return profile
}
export async function endMemberSession(req,db){const refresh=cookie(req,'counter_refresh');if(validToken(refresh))check(await db.admin.from('member_sessions').delete().eq('refresh_hash',await tokenHash(refresh)))}
