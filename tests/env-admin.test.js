import {it,expect,vi} from 'vitest'
import worker from '../server/index.js'
const env={admin:'fixture-admin',admin_pass:'fixture-password',AUTH_BOOTSTRAP_LIMITER:{limit:async()=>({success:true})}}
const login=(password='fixture-password',config=env)=>worker.fetch(new Request('https://counter.test/api/auth/admin-login',{method:'POST',headers:{Origin:'https://counter.test','Content-Type':'application/json'},body:JSON.stringify({identifier:'fixture-admin',password})}),config,{})
const me=(cookie,config=env,path='/me')=>worker.fetch(new Request('https://counter.test/api'+path,{headers:{cookie}}),config,{})
it('logs in without Supabase and issues a restricted HttpOnly session',async()=>{
 const r=await login();expect(r.status).toBe(200)
 const c=r.headers.getSetCookie().find(x=>x.startsWith('counter_admin='));expect(c).toContain('HttpOnly');expect(c).toContain('Secure');expect(c).toContain('SameSite=Strict')
 const cookie=c.split(';')[0];expect((await (await me(cookie)).json()).env_admin).toBe(true)
 expect((await me(cookie,env,'/data/sponsors')).status).toBe(403)
 expect((await me(cookie,{...env,admin_pass:'rotated'})).status).toBe(401)
 expect((await me(cookie+'tampered')).status).toBe(401)
})
it('rejects wrong passwords, missing configuration, cross-origin requests and throttled attempts',async()=>{
 expect((await login('wrong')).status).toBe(401)
 expect((await login('fixture-password',{})).status).toBe(503)
 expect((await login('fixture-password',{...env,AUTH_BOOTSTRAP_LIMITER:{limit:async()=>({success:false})}})).status).toBe(429)
 const r=await worker.fetch(new Request('https://counter.test/api/auth/admin-login',{method:'POST',headers:{Origin:'https://evil.test'}}),env,{})
 expect(r.status).toBe(403)
})
it('clears the administrator cookie on logout without Supabase',async()=>{
 const r=await worker.fetch(new Request('https://counter.test/api/auth/logout',{method:'POST',headers:{Origin:'https://counter.test',cookie:'counter_admin=test'}}),env,{})
 expect(r.status).toBe(200);expect(r.headers.getSetCookie().find(c=>c.startsWith('counter_admin='))).toContain('Max-Age=0')
})
