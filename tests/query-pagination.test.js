import {it,expect} from 'vitest'
import {allRows,check,missingColumn} from '../server/core.js'
it('paginates composite-key references without querying a nonexistent id or losing tied rows',async()=>{
 const records=Array.from({length:501},(_,i)=>({decision_id:'same-decision',reference_deal_id:String(i).padStart(4,'0'),owner_id:'owner'})).reverse()
 records.push({decision_id:'other',reference_deal_id:'other',owner_id:'someone-else'})
 const orders=[]
 const db={from(table){expect(table).toBe('decision_references');let sort=[],range,owner
  const q={select(){return q},order(column){if(column==='id')throw Error('column decision_references.id does not exist');sort.push(column);return q},range(a,b){range=[a,b];return q},eq(k,v){expect(k).toBe('owner_id');owner=v;return q},then(resolve,reject){orders.push(sort);return Promise.resolve({data:records.filter(r=>r.owner_id===owner).sort((a,b)=>{for(const key of sort){const n=a[key].localeCompare(b[key]);if(n)return n}return 0}).slice(range[0],range[1]+1)}).then(resolve,reject)}};return q
 }}
 const result=await allRows(db,'decision_references','owner');expect(result).toHaveLength(501);expect(new Set(result.map(r=>r.reference_deal_id)).size).toBe(501);expect(result[0].reference_deal_id).toBe('0000');expect(result.at(-1).reference_deal_id).toBe('0500');expect(orders).toHaveLength(2)
})
it('reports only a missing identifier without exposing provider details or assuming a migration will fix it',()=>{
 const error={code:'42703',message:'column decision_references.id does not exist; private payload',details:'secret'}
 expect(()=>check({error})).toThrow('decision_references.id')
 try{check({error})}catch(e){expect(e.message).not.toContain('private');expect(e.message).not.toContain('secret');expect(e.message).toContain('修正程式查詢')}
 expect(missingColumn({code:'PGRST204',message:"Could not find the 'access_hash' column of 'member_sessions' in the schema cache"})).toBe('access_hash')
 expect(missingColumn({code:'42703',message:'private raw error'})).toBeNull()
})
