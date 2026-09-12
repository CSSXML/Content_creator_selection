import {beforeAll,afterAll,it,expect,vi} from 'vitest'
import {tokenHash} from '../server/member-auth.js'
import worker from '../server/index.js'
const env={SUPABASE_URL:'https://auth-fixture.example.test',SUPABASE_PUBLISHABLE_KEY:'fixture-public',SUPABASE_SECRET_KEY:'fixture-secret',SUPABASE_JWKS_URL:'https://auth-fixture.example.test/auth/v1/.well-known/jwks.json'}
const id='00000000-0000-4000-8000-000000000001',session='00000000-0000-4000-8000-000000000002',token=crypto.randomUUID()+crypto.randomUUID(),hash=await tokenHash(token)
let active=true,revoked=false,expired=false,requested=[]
beforeAll(()=>vi.stubGlobal('fetch',async(input,options)=>{
 const url=String(input);requested.push(url)
 if(url.startsWith(env.SUPABASE_URL+'/rest/v1/member_sessions')){
  const params=new URL(url).searchParams
  expect(params.has('access_expires_at')).toBe(true);expect(params.has('expires_at')).toBe(true)
  return new Response(JSON.stringify(revoked||expired||params.get('access_hash')!=='eq.'+hash?null:{id:session,member_id:id}),{headers:{'content-type':'application/json'}})
 }
 if(url.startsWith(env.SUPABASE_URL+'/rest/v1/profiles'))return new Response(JSON.stringify({id,nickname:'fixture',role:'member',is_active:active}),{headers:{'content-type':'application/json'}})
 if(url.startsWith(env.SUPABASE_URL+'/rest/v1/sponsors')){
  const params=new URL(url).searchParams
  if(options?.method==='POST'){const record=JSON.parse(options.body);expect(record.owner_id).toBe(id);return new Response(JSON.stringify({...record,id:'30000000-0000-4000-8000-000000000001'}),{headers:{'content-type':'application/json'}})}
  expect(params.get('owner_id')).toBe('eq.'+id)
  if(!options?.method || options.method==='GET')return new Response(JSON.stringify(params.get('id')==='eq.30000000-0000-4000-8000-000000000001'?[{id:'30000000-0000-4000-8000-000000000001',owner_id:id}]:[]),{headers:{'content-type':'application/json'}})
  if(options?.method==='PATCH')return new Response(JSON.stringify({code:'PGRST116',message:'No owned row'}),{status:406,headers:{'content-type':'application/json'}})
 }
 if(url.startsWith(env.SUPABASE_URL+'/rest/v1/deals')&&options?.method==='POST'){
  const record=JSON.parse(options.body);expect(record.owner_id).toBe(id);return new Response(JSON.stringify({...record,id:'40000000-0000-4000-8000-000000000001'}),{headers:{'content-type':'application/json'}})
 }
 const table=new URL(url).pathname.split('/').at(-1)
 if(['system_score_weights','system_score_rules'].includes(table))return new Response('{}',{headers:{'content-type':'application/json'}})
 if(['creator_context','creator_preferences','personal_score_weights'].includes(table))return new Response('null',{headers:{'content-type':'application/json'}})
 if(['deals','note_categories','sponsor_notes','base_price_rules','deal_decisions','deal_outcomes','offer_versions','deal_status_history','decision_references'].includes(table)){
  const params=new URL(url).searchParams;expect(params.get('owner_id')).toBe('eq.'+id)
  if(table==='decision_references'&&params.get('order')?.split(',').some(c=>c.startsWith('id.')))return new Response(JSON.stringify({code:'42703',message:'column decision_references.id does not exist'}),{status:400,headers:{'content-type':'application/json'}})
  return new Response('[]',{headers:{'content-type':'application/json'}})
 }
 throw new Error('Unexpected fixture request: '+url)
}))
afterAll(()=>vi.unstubAllGlobals())
const request=(t,path='/me')=>worker.fetch(new Request('https://counter.test/api'+path,{headers:{cookie:'counter_access='+t}}),env,{waitUntil(){}})
it('accepts local sessions using existing variables without a JWT signing key or JWKS request',async()=>{const r=await request(token);expect(r.status).toBe(200);expect((await r.json()).id).toBe(id);expect(requested.every(x=>x.includes('/rest/v1/'))).toBe(true)})
it('rejects altered opaque tokens',async()=>expect((await request(crypto.randomUUID()+crypto.randomUUID())).status).toBe(401))
it('rejects expired access tokens',async()=>{expired=true;expect((await request(token)).status).toBe(401);expired=false})
it('rejects JWTs and fabricated identities',async()=>{expect((await request('eyJhbGciOiJIUzI1NiJ9.fake.signature')).status).toBe(401);expect((await request(id)).status).toBe(401)})
it('rejects revoked sessions',async()=>{revoked=true;expect((await request(token)).status).toBe(401);revoked=false})
it('checks active membership',async()=>{active=false;expect((await request(token)).status).toBe(403);active=true})
it('denies administration to a member',async()=>{expect((await request(token,'/admin/members')).status).toBe(403);expect((await request(token,'/admin/database/status')).status).toBe(403)})

it('binds member writes to the authenticated identity and rejects updates to unowned rows',async()=>{
 const r=await worker.fetch(new Request('https://counter.test/api/data/sponsors',{method:'POST',headers:{cookie:'counter_access='+token,Origin:'https://counter.test','Content-Type':'application/json'},body:JSON.stringify({name:'My sponsor',owner_id:'90000000-0000-4000-8000-000000000001'})}),env,{})
 expect(r.status).toBe(200);expect((await r.json()).owner_id).toBe(id)
 const denied=await worker.fetch(new Request('https://counter.test/api/data/sponsors/90000000-0000-4000-8000-000000000001',{method:'PUT',headers:{cookie:'counter_access='+token,Origin:'https://counter.test','Content-Type':'application/json'},body:JSON.stringify({name:'Forged update'})}),env,{})
 expect(denied.status).toBe(404)
})

it('loads workspace state when decision references use a composite primary key',async()=>{const r=await request(token,'/state');expect(r.status).toBe(200);expect((await r.json()).decision_references).toEqual([])})

it('creates an offer only for an owned sponsor and never accepts a forged owner',async()=>{
 const submit=sponsor_id=>worker.fetch(new Request('https://counter.test/api/data/deals',{method:'POST',headers:{cookie:'counter_access='+token,Origin:'https://counter.test','Content-Type':'application/json'},body:JSON.stringify({sponsor_id,status:'negotiating',product_name:'New offer',owner_id:'90000000-0000-4000-8000-000000000001',condition_checks:{},risk_checks:{}})}),env,{})
 const r=await submit('30000000-0000-4000-8000-000000000001');expect(r.status).toBe(200);expect((await r.json()).owner_id).toBe(id)
 const denied=await submit('90000000-0000-4000-8000-000000000001');expect(denied.status).toBe(403);expect((await denied.json()).error).toContain('自己的合作廠商')
})
