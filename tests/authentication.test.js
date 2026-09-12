import {beforeAll,afterAll,it,expect,vi} from 'vitest'
import {SignJWT} from 'jose'
import worker from '../server/index.js'
const env={SUPABASE_URL:'https://auth-fixture.example.test',SUPABASE_PUBLISHABLE_KEY:'fixture-public',SUPABASE_SECRET_KEY:'fixture-secret',SUPABASE_JWT_SECRET:'fixture-jwt-signing-key-at-least-32-characters'}
const id='00000000-0000-4000-8000-000000000001',session='00000000-0000-4000-8000-000000000002',key=new TextEncoder().encode(env.SUPABASE_JWT_SECRET)
let active=true,revoked=false,requested=[]
beforeAll(()=>vi.stubGlobal('fetch',async(input)=>{
 const url=String(input);requested.push(url)
 if(url.startsWith(env.SUPABASE_URL+'/rest/v1/member_sessions'))return new Response(JSON.stringify(revoked?null:{id:session}),{headers:{'content-type':'application/json'}})
 if(url.startsWith(env.SUPABASE_URL+'/rest/v1/profiles'))return new Response(JSON.stringify({id,nickname:'fixture',role:'member',is_active:active}),{headers:{'content-type':'application/json'}})
 throw new Error('Unexpected fixture request: '+url)
}))
afterAll(()=>vi.unstubAllGlobals())
const token=(claims={},expiry='5m',audience='authenticated',issuer='counter-members')=>new SignJWT({role:'authenticated',session_id:session,...claims}).setProtectedHeader({alg:'HS256'}).setSubject(id).setIssuer(issuer).setAudience(audience).setExpirationTime(expiry).sign(key)
const request=(t,path='/me')=>worker.fetch(new Request('https://counter.test/api'+path,{headers:{cookie:'counter_access='+t}}),env,{waitUntil(){}})
it('accepts local signed sessions without contacting Supabase Auth',async()=>{const r=await request(await token());expect(r.status).toBe(200);expect((await r.json()).id).toBe(id);expect(requested.every(x=>x.includes('/rest/v1/'))).toBe(true)})
it('rejects tampered signatures',async()=>{const parts=(await token()).split('.');parts[1]=Buffer.from(JSON.stringify({sub:id,role:'admin'})).toString('base64url');expect((await request(parts.join('.'))).status).toBe(401)})
it('rejects expired tokens and wrong audiences',async()=>{expect((await request(await token({},1))).status).toBe(401);expect((await request(await token({},'5m','other'))).status).toBe(401)})
it('rejects old Auth sessions and database privilege escalation',async()=>{expect((await request(await token({},'5m','authenticated',env.SUPABASE_URL+'/auth/v1'))).status).toBe(401);expect((await request(await token({role:'service_role'}))).status).toBe(401)})
it('rejects revoked sessions',async()=>{revoked=true;expect((await request(await token())).status).toBe(401);revoked=false})
it('checks active membership',async()=>{active=false;expect((await request(await token())).status).toBe(403);active=true})
it('denies administration to a member',async()=>{expect((await request(await token(),'/admin/members')).status).toBe(403);expect((await request(await token(),'/admin/database/status')).status).toBe(403)})
