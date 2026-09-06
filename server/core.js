import { createClient } from '@supabase/supabase-js'
import { createRemoteJWKSet, jwtVerify } from 'jose'
export class HttpError extends Error { constructor(status, message) { super(message); this.status = status } }
export const missingFunction = error => ['PGRST202','42883'].includes(error?.code)
export function check(result) {
  if (result.error) {
    const code = result.error.code
    if (['42P01','42703','PGRST204','PGRST205','PGRST202','42883'].includes(code)) throw new HttpError(503, `資料庫缺少資料表、欄位或函式（${code}），請管理者開啟「Supabase 狀態」執行增補。`)
    if (code === '23505') throw new HttpError(409, '資料已存在，請確認是否重複。')
    if (code === '23503') throw new HttpError(409, '資料仍有關聯，請先處理相關案件、圖片或備註。')
    if (code === '42501') throw new HttpError(403, '沒有操作權限。')
    if (code === 'PGRST116') throw new HttpError(404, '找不到資料。')
    if (result.error.message?.includes('PHOTO_LIMIT')) throw new HttpError(409, '每筆案件最多 4 張照片（含上傳中的照片）。')
    throw new HttpError(503, '資料服務尚未就緒或操作失敗，請確認環境設定與手動 migration。')
  }
  return result.data
}
export function clients(env, token) {
  for (const k of ['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY','SUPABASE_JWKS_URL']) if (!env[k]) throw new HttpError(503, '服務尚未設定完成。')
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
  return {
    admin: createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, options),
    user: createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { ...options, global: token ? { headers: { Authorization: `Bearer ${token}` } } : {} })
  }
}
export function cookie(req, name) { return req.headers.get('cookie')?.split(';').map(x => x.trim()).find(x => x.startsWith(name+'='))?.slice(name.length+1) || '' }
export function setCookie(headers, req, name, value, age) {
  headers.append('Set-Cookie', `${name}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`)
}
export function sessionCookies(headers, req, session) {
  setCookie(headers, req, 'counter_access', session?.access_token || '', session ? session.expires_in : 0)
  setCookie(headers, req, 'counter_refresh', session?.refresh_token || '', session ? 60*60*24*30 : 0)
}
const jwks = new Map()
export async function authenticate(req, env, db) {
  const token = cookie(req, 'counter_access')
  if (!token) throw new HttpError(401, '請先登入。')
  try {
    if (!jwks.has(env.SUPABASE_JWKS_URL)) jwks.set(env.SUPABASE_JWKS_URL, createRemoteJWKSet(new URL(env.SUPABASE_JWKS_URL)))
    const { payload } = await jwtVerify(token, jwks.get(env.SUPABASE_JWKS_URL), { issuer: env.SUPABASE_URL.replace(/\/$/,'')+'/auth/v1', audience: 'authenticated' })
    if (!payload.sub || payload.role !== 'authenticated') throw new Error('Invalid session')
    const profile = check(await db.user.from('profiles').select('*').eq('id',payload.sub).single())
    if (!profile?.is_active) throw new HttpError(403, '帳號已停用。')
    return profile
  } catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(401, '登入已過期，請重新登入。') }
}
export async function body(req, max = 100000) {
  if (!req.headers.get('content-type')?.includes('application/json')) throw new HttpError(415, '請使用 JSON 資料。')
  const reader = req.body?.getReader(); if (!reader) return {}
  let bytes = 0, chunks = []
  while (true) { const { done, value } = await reader.read(); if (done) break; bytes += value.byteLength; if (bytes > max) { await reader.cancel(); throw new HttpError(413, '資料過大。') } chunks.push(value) }
  const all = new Uint8Array(bytes); let pos=0; for (const c of chunks) { all.set(c,pos); pos+=c.length }
  try { return JSON.parse(new TextDecoder().decode(all)) } catch { throw new HttpError(400, '資料格式不正確。') }
}
export async function hmac(env, value) {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(env.SUPABASE_SECRET_KEY), { name:'HMAC',hash:'SHA-256' }, false, ['sign'])
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('counter-v1:'+value))), b => b.toString(16).padStart(2,'0')).join('')
}
export async function rate(req, env, admin, action, limit = 20) {
  const key = await hmac(env, `rate:${action}:${req.headers.get('CF-Connecting-IP') || 'local'}`)
  const result=await admin.rpc('take_rate_limit',{ p_key:key,p_limit:limit,p_seconds:600 })
  if(missingFunction(result.error)) {
    // Bootstrap uses Cloudflare's rate limiter; it never silently skips throttling.
    if(!env.AUTH_BOOTSTRAP_LIMITER) throw new HttpError(503,'尚未套用增補，且未配置 AUTH_BOOTSTRAP_LIMITER；請確認最新 Worker 設定。')
    if(!(await env.AUTH_BOOTSTRAP_LIMITER.limit({key})).success) throw new HttpError(429,'操作過於頻繁，請稍後再試。')
    return
  }
  if (!check(result)) throw new HttpError(429, '操作過於頻繁，請稍後再試。')
}
export async function allRows(db, table, owner) {
  const out = []
  for (let from = 0; from < 50000; from += 500) {
    let q = db.from(table).select('*').order(table === 'personal_score_weights' ? 'owner_id' : 'id').range(from,from+499)
    if (owner) q=q.eq('owner_id',owner)
    const rows = check(await q); out.push(...rows); if (rows.length < 500) return out
  }
  throw new HttpError(413,'資料量超出本版即時計算上限，請聯絡管理員。')
}
export function adminOnly(profile) { if (profile.role !== 'admin') throw new HttpError(403,'僅管理員可使用此功能。') }
