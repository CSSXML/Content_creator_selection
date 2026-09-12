import { HttpError } from './core.js'
// This adapter is available only after authentication. Never expose the service client to a member.
const writable=new Set(['sponsors','deals','note_categories','sponsor_notes','base_price_rules','deal_outcomes','creator_context','creator_preferences','personal_score_weights'])
const readable=new Set([...writable,'profiles','deal_decisions','offer_versions','deal_status_history','decision_references'])
const globalRead=new Set(['system_score_weights','system_score_rules'])
const singleton=new Set(['creator_context','creator_preferences','personal_score_weights'])
export function memberDataClient(admin,owner){
 if(!owner)throw new HttpError(403,'缺少會員身分。')
 const deny=()=>{throw new HttpError(403,'沒有操作權限。')}
 return {
  from(table){
   if(!readable.has(table)&&!globalRead.has(table))return deny()
   const field=table==='profiles'?'id':'owner_id',scope=q=>globalRead.has(table)?q:q.eq(field,owner)
   const own=value=>{if(!value||Array.isArray(value))return deny();return {...value,[field]:owner}}
   return {
    select(columns='*'){return scope(admin.from(table).select(columns))},
    insert(value){if(!writable.has(table)||singleton.has(table))return deny();return admin.from(table).insert(own(value))},
    update(value){if(table==='profiles')value=Object.fromEntries(Object.entries(value).filter(([k])=>['nickname','professional_tags'].includes(k)));else if(!writable.has(table))return deny();const {id,owner_id,...changes}=value;return scope(admin.from(table).update(changes))},
    delete(){if(!writable.has(table))return deny();return scope(admin.from(table).delete())},
    upsert(value){if(!singleton.has(table))return deny();return admin.from(table).upsert(own(value),{onConflict:'owner_id'})}
   }
  },
  rpc(name,args){if(name!=='save_review_decision')return deny();return admin.rpc('save_member_review_decision',{p_owner:owner,p_input:args.p_input})}
 }
}
