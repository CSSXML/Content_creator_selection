import {z} from 'zod'
import {body,check,HttpError,rate} from './core.js'
const schemas={
 search:z.object({query:z.string().trim().max(100).default(''),offset:z.number().int().min(0).max(10000).default(0)}).strict(),
 list:z.object({offset:z.number().int().min(0).max(10000).default(0)}).strict(),
 request:z.object({member_id:z.uuid()}).strict(),
 respond:z.object({friendship_id:z.uuid(),accept:z.boolean()}).strict(),
 messages:z.object({friendship_id:z.uuid(),before:z.string().regex(/^[1-9][0-9]{0,18}$/).optional()}).strict(),
 send:z.object({friendship_id:z.uuid(),content:z.string().trim().min(1).max(2000),client_id:z.uuid()}).strict()
}
export async function communityRoute(req,env,db,profile,path){
 const action=path.slice('/community/'.length)
 if(!schemas[action]||req.method!=='POST')throw new HttpError(404,'找不到此功能。')
 const input=schemas[action].parse(await body(req))
 await rate(req,env,db.admin,'community-'+action,action==='send'?60:120)
 return check(await db.admin.rpc('member_community',{p_owner:profile.id,p_action:action,p_input:input}))
}
