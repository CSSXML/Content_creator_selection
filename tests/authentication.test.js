import {beforeAll,afterAll,it,expect,vi} from 'vitest'
import {generateKeyPair,exportJWK,SignJWT} from 'jose'
import worker from '../server/index.js'
const env={SUPABASE_URL:'https://auth-fixture.example.test',SUPABASE_PUBLISHABLE_KEY:'fixture-public',SUPABASE_SECRET_KEY:'fixture-secret',SUPABASE_JWKS_URL:'https://auth-fixture.example.test/auth/v1/.well-known/jwks.json'}
const id='00000000-0000-4000-8000-000000000001'
let privateKey,publicJWK,active=true,requested=[]
beforeAll(async()=>{
 const keys=await generateKeyPair('ES256');privateKey=keys.privateKey;publicJWK={...await exportJWK(keys.publicKey),kid:'fixture',alg:'ES256'}
 vi.stubGlobal('fetch',async(input,options)=>{
  const url=String(input);requested.push(url)
  if(url===env.SUPABASE_JWKS_URL)return new Response(JSON.stringify({keys:[publicJWK]}),{headers:{'content-type':'application/json'}})
  if(url.startsWith(env.SUPABASE_URL+'/rest/v1/profiles'))return new Response(JSON.stringify({id,nickname:'fixture',role:'member',is_active:active}),{headers:{'content-type':'application/json'}})
  throw new Error('Unexpected fixture request: '+url)
 })
})
afterAll(()=>vi.unstubAllGlobals())
async function token(overrides={}){return new SignJWT({role:'authenticated',...overrides}).setProtectedHeader({alg:'ES256',kid:'fixture'}).setSubject(id).setIssuer(env.SUPABASE_URL+'/auth/v1').setAudience('authenticated').setExpirationTime('5m').sign(privateKey)}
const request=(t,path='/me')=>worker.fetch(new Request('https://counter.test/api'+path,{headers:{cookie:'counter_access='+t}}),env,{waitUntil(){}})
it('accepts a cryptographically verified token and looks up only its profile',async()=>{active=true;const r=await request(await token());expect(r.status).toBe(200);expect((await r.json()).id).toBe(id);expect(requested.some(x=>x.includes('id=eq.'+id))).toBe(true)})
it('rejects tampered signatures',async()=>{const t=await token(),parts=t.split('.');parts[1]=Buffer.from(JSON.stringify({sub:id,role:'admin'})).toString('base64url');expect((await request(parts.join('.'))).status).toBe(401)})
it('rejects expired tokens',async()=>{const t=await new SignJWT({role:'authenticated'}).setProtectedHeader({alg:'ES256',kid:'fixture'}).setSubject(id).setIssuer(env.SUPABASE_URL+'/auth/v1').setAudience('authenticated').setExpirationTime(1).sign(privateKey);expect((await request(t)).status).toBe(401)})
it('rejects the wrong audience',async()=>{const t=await new SignJWT({role:'authenticated'}).setProtectedHeader({alg:'ES256',kid:'fixture'}).setSubject(id).setIssuer(env.SUPABASE_URL+'/auth/v1').setAudience('other').setExpirationTime('5m').sign(privateKey);expect((await request(t)).status).toBe(401)})
it('checks active membership after verifying JWT',async()=>{active=false;expect((await request(await token())).status).toBe(403);active=true})
it('denies administration endpoints to a member',async()=>expect((await request(await token(),'/admin/members')).status).toBe(403))

it('denies database maintenance endpoints to a member',async()=>expect((await request(await token(),'/admin/database/status')).status).toBe(403))
