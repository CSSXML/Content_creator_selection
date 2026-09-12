import {it,expect,vi,beforeEach} from 'vitest'
const mock=vi.hoisted(()=>({tables:[],writes:[],passwordUpdates:[],authError:null,rpcs:[],profile:{id:'00000000-0000-4000-8000-000000000000',nickname:'operator',role:'admin',is_active:true,env_admin:true}}))
vi.mock('../server/env-admin.js',()=>({envAdminProfile:async()=>mock.profile,envAdminLogin:vi.fn(),clearEnvAdmin:vi.fn()}))
vi.mock('../server/core.js',async importOriginal=>({...await importOriginal(),clients:()=>({admin:{from(table){mock.tables.push(table);const q={select(){return q},eq(){return q},update(value){mock.writes.push({table,value});return q},insert(value){mock.writes.push({table,value});return q},single:async()=>({data:mock.writes.at(-1)?.value || {id:1}}),maybeSingle:async()=>({data:null})};return q},rpc:async(name,args)=>{mock.rpcs.push({name,args});return {data:null,error:mock.authError}},auth:{admin:{updateUserById:async(id,attributes)=>{mock.passwordUpdates.push({id,attributes});return {error:mock.authError}},generateLink:async()=>({error:{message:'synthetic stop after request persisted'}})}}}})}))
import worker from '../server/index.js'
const env={brevo_API_Key:'fixture',brevo_Sender:'sender@example.test'}
const request=(path,body,method='PUT')=>worker.fetch(new Request('https://counter.test/api'+path,{method,headers:{Origin:'https://counter.test','Content-Type':'application/json'},body:JSON.stringify(body)}),env,{})
beforeEach(()=>{mock.tables=[];mock.writes=[];mock.passwordUpdates=[];mock.authError=null;mock.rpcs=[];mock.profile.role='admin'})
it('loads system settings independently of member workspace state',async()=>{
 const r=await worker.fetch(new Request('https://counter.test/api/admin/score-weights'),env,{})
 expect(r.status).toBe(200);expect(mock.tables).toEqual(['system_score_weights','system_score_rules'])
 expect(await r.json()).toEqual({system_weights:{id:1},system_rules:{id:1}})
})
it('lets environment administrators save weights without a matching member account',async()=>{
 const weights={value_weight:30,fit_weight:20,stage_weight:20,risk_weight:20,history_weight:10}
 const r=await request('/admin/score-weights',weights);expect(r.status).toBe(200)
 expect(mock.tables).not.toContain('login_accounts');expect(mock.writes[0]).toEqual({table:'system_score_weights',value:{...weights,updated_by:null}})
})
it('rejects zero weights before writing',async()=>{
 const r=await request('/admin/score-weights',{value_weight:0,fit_weight:0,stage_weight:0,risk_weight:0,history_weight:0});expect(r.status).toBe(400);expect(mock.writes).toEqual([])
})
it('records the environment administrator when creating a member request',async()=>{
 const r=await request('/admin/members',{request_id:'10000000-0000-4000-8000-000000000001',username:'new_member',email:'new@example.test',nickname:'New',role:'member',password:'Fixture-only-123!'},'POST')
 expect(r.status).toBe(200);expect(mock.rpcs[0]).toMatchObject({name:'create_local_member',args:{p_actor:null,p_environment:'operator',p_username:'new_member'}})
})
it('allows member activation without mapping the environment administrator',async()=>{
 const r=await request('/admin/members/10000000-0000-4000-8000-000000000001',{is_active:false},'PATCH');expect(r.status).toBe(200);expect(mock.writes[0]).toEqual({table:'profiles',value:{is_active:false}})
})



const passwordPath='/admin/members/10000000-0000-4000-8000-000000000001/password'
it('updates member passwords through the local credential RPC without returning the password',async()=>{
 const r=await request(passwordPath,{password:'Fixture-only-123!'});expect(r.status).toBe(200);expect(await r.json()).toEqual({ok:true});expect(mock.rpcs).toEqual([{name:'set_member_password',args:{p_member:'10000000-0000-4000-8000-000000000001',p_password:'Fixture-only-123!'}}]);expect(mock.passwordUpdates).toEqual([]);expect(mock.writes).toEqual([])
})
it('rejects short passwords and unexpected fields before Auth updates',async()=>{
 expect((await request(passwordPath,{password:'short'})).status).toBe(400);expect((await request(passwordPath,{password:'Fixture-only-123!',role:'admin'})).status).toBe(400);expect(mock.passwordUpdates).toEqual([])
})
it('denies non-administrators password changes',async()=>{
 mock.profile.role='member';expect((await request(passwordPath,{password:'Fixture-only-123!'})).status).toBe(403);expect(mock.passwordUpdates).toEqual([])
})
it('does not expose provider error details',async()=>{
 mock.authError={code:'P0001',message:'sensitive provider details'};const r=await request(passwordPath,{password:'Fixture-only-123!'});expect(r.status).toBe(503);expect(await r.text()).not.toContain('sensitive provider details')
})
