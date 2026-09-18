import {beforeAll,afterAll,it,expect,vi} from 'vitest'
import worker from '../server/index.js'
import {tokenHash} from '../server/member-auth.js'
const A='10000000-0000-4000-8000-000000000001',B='10000000-0000-4000-8000-000000000002',offer='20000000-0000-4000-8000-000000000001'
const tokens={A:crypto.randomUUID()+crypto.randomUUID(),B:crypto.randomUUID()+crypto.randomUUID()},hashes={[await tokenHash(tokens.A)]:A,[await tokenHash(tokens.B)]:B}
const env={SUPABASE_URL:'https://privacy-fixture.example.test',SUPABASE_PUBLISHABLE_KEY:'fixture-public',SUPABASE_SECRET_KEY:'fixture-secret'},calls=[]
const privateTables=['sponsors','deals','sponsor_notes','deal_decisions','deal_outcomes','offer_versions','deal_status_history','decision_references','note_categories','base_price_rules']
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}})
beforeAll(()=>vi.stubGlobal('fetch',async(input,options={})=>{
 const url=new URL(String(input)),table=url.pathname.split('/').at(-1),q=url.searchParams;calls.push({table,q,body:options.body})
 if(table==='member_sessions'){const member=hashes[q.get('access_hash')?.slice(3)];return json(member?{id:crypto.randomUUID(),member_id:member}:null)}
 if(table==='profiles')return json({id:q.get('id').slice(3),role:'member',nickname:'Creator',is_active:true})
 if(table==='take_rate_limit')return json(true)
 if(table==='creator_forum'){
  const args=JSON.parse(options.body);expect([A,B]).toContain(args.p_owner);expect(args.p_environment).toBe(false)
  if(args.p_action==='create'){expect(args.p_owner).toBe(B);expect(args.p_input).not.toHaveProperty('source_offer_id');return json({ok:true})}
  return json(args.p_action==='brand-context'?{count:1}:[{id:'30000000-0000-4000-8000-000000000001',category:'pricing',brand_name:'Brand',content:'Only selected public terms'}])
 }
 if(privateTables.includes(table)){
  const owner=q.get('owner_id');expect([`eq.${A}`,`eq.${B}`]).toContain(owner)
  if(owner===`eq.${B}`&&q.has('id'))return json({code:'PGRST116',message:'No owned row'},406)
  if(options.method==='PATCH')return json({code:'PGRST116',message:'No owned row'},406)
  return json(owner===`eq.${A}`?[{id:offer,owner_id:A,notes:'PRIVATE NOTES',offer_raw_text:'PRIVATE EMAIL',email:'private@example.test'}]:[])
 }
 if(['creator_context','creator_preferences','personal_score_weights'].includes(table)){expect(q.get('owner_id')).toBe(`eq.${B}`);return json(null)}
 if(['system_score_weights','system_score_rules'].includes(table))return json({})
 throw Error('Unexpected API boundary '+table)
}))
afterAll(()=>vi.unstubAllGlobals())
const request=(token,path,method='GET',body)=>worker.fetch(new Request('https://counter.test/api'+path,{method,headers:{cookie:'counter_access='+token,Origin:'https://counter.test','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),env,{waitUntil(){}})
it('requires real sessions and ignores forged source/identity inputs',async()=>{
 expect((await request('invalid','/forum/brand-context','POST',{brand:'Brand'})).status).toBe(401)
 const post={id:crypto.randomUUID(),category:'pricing',brand_name:'Brand',title:'Public',content:'Chosen terms'}
 for(const extra of [{source_offer_id:offer},{author_id:A},{sponsor_id:offer},{offer_raw_text:'private'}])expect((await request(tokens.B,'/forum/create','POST',{...post,...extra})).status).toBe(400)
 expect((await request(tokens.B,'/forum/create','POST',post)).status).toBe(200)
})
it('Community context/feed reads never query private contacts or offers',async()=>{
 calls.length=0
 const response=await request(tokens.B,'/forum/brand-context','POST',{brand:'Brand'});expect(await response.json()).toEqual({count:1})
 const feed=await request(tokens.B,'/forum/list','POST',{category:'pricing',brand:'Brand',brand_exact:true});expect(JSON.stringify(await feed.json())).not.toMatch(/PRIVATE|private@example|source_offer/)
 expect(calls.some(c=>privateTables.includes(c.table))).toBe(false)
})
it('another member cannot fetch source offers/contact/evaluation or mutate private records',async()=>{
 const state=await request(tokens.B,'/state');expect(state.status).toBe(200);const data=await state.json()
 for(const table of privateTables)expect(data[table]).toEqual([])
 for(const path of ['/data/deals/'+offer,'/data/sponsors/'+offer,'/data/deal_decisions/'+offer])expect((await request(tokens.B,path)).status).toBe(404)
 expect((await request(tokens.B,'/data/sponsors/'+offer,'PUT',{name:'Hijack'})).status).toBe(404)
 expect((await request(tokens.B,'/deals/'+offer+'/photos')).status).toBe(404)
})
