import { SignJWT, jwtVerify } from 'jose'
import { z } from 'zod'
import { body, cookie, setCookie, sessionCookies, HttpError } from './core.js'
const name='counter_admin', subject='00000000-0000-4000-8000-000000000000'
const configured=env=>typeof env.admin==='string' && !!env.admin && typeof env.admin_pass==='string' && !!env.admin_pass
const digest=value=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
const key=env=>digest(JSON.stringify(['counter-admin-session-v1',env.admin,env.admin_pass]))
async function equal(a,b){const x=new Uint8Array(await digest(a)),y=new Uint8Array(await digest(b));let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0}
export async function envAdminLogin(req,env,headers){
 if(!configured(env))throw new HttpError(503,'管理者登入尚未設定，請設定 Worker Secrets：admin、admin_pass。')
 if(!env.AUTH_BOOTSTRAP_LIMITER)throw new HttpError(503,'管理者登入限流尚未設定，請部署最新 wrangler.toml。')
 const ip=req.headers.get('CF-Connecting-IP') || 'local'
 if(!(await env.AUTH_BOOTSTRAP_LIMITER.limit({key:'env-admin:'+ip})).success)throw new HttpError(429,'操作過於頻繁，請稍後再試。')
 const b=z.object({identifier:z.string().min(1).max(254),password:z.string().min(1).max(256)}).strict().parse(await body(req))
 const validName=await equal(b.identifier,env.admin),validPassword=await equal(b.password,env.admin_pass)
 if(!validName || !validPassword)throw new HttpError(401,'管理者帳號或密碼不正確。')
 const token=await new SignJWT({}).setProtectedHeader({alg:'HS256'}).setIssuer('counter-env-admin').setAudience('counter-admin').setSubject(subject).setIssuedAt().setExpirationTime('1h').sign(new Uint8Array(await key(env)))
 sessionCookies(headers,req,null)
 setCookie(headers,req,'counter_reset','',0)
 setCookie(headers,req,name,token,3600)
 return {ok:true}
}
export async function envAdminProfile(req,env){
 const token=cookie(req,name);if(!token)return null
 try {
  if(!configured(env))throw new Error()
  const {payload}=await jwtVerify(token,new Uint8Array(await key(env)),{algorithms:['HS256'],issuer:'counter-env-admin',audience:'counter-admin'})
  if(payload.sub!==subject)throw new Error()
  return {id:subject,nickname:env.admin,role:'admin',is_active:true,env_admin:true}
 }catch{throw new HttpError(401,'管理者登入已過期，請重新登入。')}
}
export function clearEnvAdmin(req,headers){setCookie(headers,req,name,'',0)}
