import {it,expect} from 'vitest'
import {memberDataClient} from '../server/member-data.js'
const owner='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002'
function fixture(){
 const calls=[]
 const admin={from(table){const q={select(v){calls.push(['select',table,v]);return q},eq(k,v){calls.push(['eq',k,v]);return q},insert(v){calls.push(['insert',table,v]);return q},update(v){calls.push(['update',table,v]);return q},delete(){calls.push(['delete',table]);return q},upsert(v,o){calls.push(['upsert',table,v,o]);return q}};return q},rpc(name,args){calls.push(['rpc',name,args])}}
 return {calls,db:memberDataClient(admin,owner)}
}
it('scopes reads, updates and deletes to the authenticated owner even with a conflicting filter',()=>{
 const {db,calls}=fixture();db.from('sponsors').select('*').eq('owner_id',other);db.from('deals').update({owner_id:other,id:other,product_name:'Changed'});db.from('sponsor_notes').delete()
 expect(calls.filter(c=>c[0]==='eq'&&c[1]==='owner_id'&&c[2]===owner)).toHaveLength(3)
 expect(calls.find(c=>c[0]==='update')[2]).toEqual({product_name:'Changed'})
})
it('overrides forged ownership on insert/upsert and protects profile roles',()=>{
 const {db,calls}=fixture();db.from('deals').insert({owner_id:other,product_name:'Local'});db.from('creator_context').upsert({owner_id:other,platform:'test'});db.from('profiles').update({nickname:'Name',role:'admin',is_active:true,id:other})
 expect(calls.find(c=>c[0]==='insert')[2].owner_id).toBe(owner);expect(calls.find(c=>c[0]==='upsert')[2].owner_id).toBe(owner)
 expect(calls.find(c=>c[0]==='update')[2]).toEqual({nickname:'Name'});expect(calls).toContainEqual(['eq','id',owner])
})
it('denies credentials, global writes, history mutations and arbitrary RPCs',()=>{
 const {db}=fixture();for(const table of ['member_requests','member_sessions','email_jobs'])expect(()=>db.from(table)).toThrow('權限')
 expect(()=>db.from('system_score_weights').update({value_weight:1})).toThrow('權限');expect(()=>db.from('offer_versions').delete()).toThrow('權限');expect(()=>db.from('sponsors').upsert({id:other})).toThrow('權限');expect(()=>db.rpc('set_member_password',{})).toThrow('權限')
})
it('binds decision saving to the server identity, not the input owner',()=>{
 const {db,calls}=fixture();db.rpc('save_review_decision',{p_owner:other,p_input:{id:'fixture'}})
 expect(calls).toEqual([['rpc','save_member_review_decision',{p_owner:owner,p_input:{id:'fixture'}}]])
})
