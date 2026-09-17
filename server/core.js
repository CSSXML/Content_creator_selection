import { createClient } from '@supabase/supabase-js'
import { authenticateMember } from './member-auth.js'
export class HttpError extends Error { constructor(status, message) { super(message); this.status = status } }
export const missingFunction = error => ['PGRST202','42883'].includes(error?.code)
export function missingColumn(error) {
  if(!['42703','PGRST204'].includes(error?.code))return null
  // Expose only a SQL identifier, never the provider's full payload or query values.
  const message=error.message || ''
  return message.match(/^column ([a-z_][a-z0-9_]*(?:\.[a-z_][a-z0-9_]*){0,2}) does not exist\b/i)?.[1]
    || message.match(/^column "([a-z_][a-z0-9_]*)"(?: of relation "[a-z_][a-z0-9_]*")? does not exist\b/i)?.[1]
    || message.match(/^Could not find the '([a-z_][a-z0-9_]*)' column of '[a-z_][a-z0-9_]*' in the schema cache\b/i)?.[1]
    || null
}
export function check(result) {
  if (result.error) {
      const code = result.error.code
    if(code==='23514'&&result.error.message?.includes('EVENT_UNAVAILABLE'))throw new HttpError(409,'活動已無法使用，請重新選擇或解除連結。')
    if(code==='23514'&&result.error.message?.includes('EVENT_HUB_CATEGORY'))throw new HttpError(409,'活動保留為共創入口，請在活動內分享作品與心得。')
      if(code==='23514'&&result.error.message?.includes('NOTE_CATEGORY_LIMIT'))throw new HttpError(409,'每位會員最多只能新增兩項備註分類。請編輯或刪除現有分類。')
    if (['42P01','42703','PGRST204','PGRST205','PGRST202','42883'].includes(code)) {
      const column=missingColumn(result.error)
      throw new HttpError(503, `資料庫結構與查詢不相符（${code}）${column?`：欄位 ${column} 不存在` : ''}。請在「Supabase 狀態」檢查缺少項目；若結構正常，需修正程式查詢。`)
    }
    if (code === '23505') throw new HttpError(409, '資料已存在，請確認是否重複。')
    if (code === '23503') throw new HttpError(409, '資料仍有關聯，請先處理相關案件、圖片或備註。')
    if (code === '42501') throw new HttpError(403, '沒有操作權限。')
    if (code === 'PGRST116') throw new HttpError(404, '找不到資料。')
    if (result.error.message?.includes('PHOTO_LIMIT')) throw new HttpError(409, '每筆案件最多 4 張照片（含上傳中的照片）。')
    throw new HttpError(503, '資料服務尚未就緒或操作失敗，請確認環境設定與手動 migration。')
  }
  return result.data
}
export function clients(env) {
  for (const k of ['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY']) if (!env[k]) throw new HttpError(503, '服務尚未設定完成。')
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
  return {
    admin: createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, options),
    user: null // Bound to a server-side member scope only after authentication.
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
export const authenticate=authenticateMember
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
export async function allRows(db, table, owner, columns = '*') {
  const out = []
  for (let from = 0; from < 50000; from += 500) {
    const order = table === 'decision_references' ? ['decision_id','reference_deal_id'] : [table === 'personal_score_weights' ? 'owner_id' : 'id']
    let q = db.from(table).select(columns)
    for(const column of order)q=q.order(column)
    q=q.range(from,from+499)
    if (owner) q=q.eq('owner_id',owner)
    const rows = check(await q); out.push(...rows); if (rows.length < 500) return out
  }
  throw new HttpError(413,'資料量超出本版即時計算上限，請聯絡管理員。')
}
export function adminOnly(profile) { if (profile.role !== 'admin') throw new HttpError(403,'僅管理員可使用此功能。') }
