import {it,expect} from 'vitest'
import {authRoute} from '../server/auth.js'
import {authenticateMember} from '../server/member-auth.js'
const id='10000000-0000-4000-8000-000000000001'
const env={SUPABASE_SECRET_KEY:'fixture',SUPABASE_JWT_SECRET:'fixture-signing-key-at-least-32-characters'}
function fixture(){
 const sessions=[];let active=true,challengeUsed=false
 const db={admin:{rpc:async(name,args)=>{
  if(name==='take_rate_limit')return {data:true}
  if(name==='consume_challenge'){const data=!challengeUsed;challengeUsed=true;return {data}}
  if(name==='verify_member_password')return {data:args.p_identifier==='member'&&args.p_password==='Fixture-password-123!'?id:null}
  throw Error('Unexpected RPC')
 },from(table){let filters=[],mutation,values
  const exec=()=>{
   if(table==='profiles')return {data:{id,role:'member',is_active:active}}
   if(table!=='member_sessions')throw Error('Unexpected table')
   if(mutation==='insert'){sessions.push(values);return {data:null}}
   const row=sessions.find(x=>filters.every(f=>f(x)))
   if(row&&mutation==='update')Object.assign(row,values)
   if(row&&mutation==='delete')sessions.splice(sessions.indexOf(row),1)
   return {data:row?{...row}:null}
  }
  const q={insert(v){mutation='insert';values=v;return q},update(v){mutation='update';values=v;return q},delete(){mutation='delete';return q},eq(k,v){filters.push(x=>x[k]===v);return q},gt(k,v){filters.push(x=>x[k]>v);return q},select(){return q},single:async()=>exec(),maybeSingle:async()=>exec(),then(resolve,reject){return Promise.resolve(exec()).then(resolve,reject)}};return q
 }}}
 return {db,sessions,disable(){active=false}}
}
function req(path,body={},cookie=''){return new Request('https://counter.test/api'+path,{method:'POST',headers:{'content-type':'application/json',cookie},body:JSON.stringify(body)})}
const cookies=headers=>headers.getSetCookie().map(x=>x.split(';')[0]).join('; ')
it('logs in with local credentials, rotates refresh cookies once, and revokes on logout',async()=>{
 const {db,sessions}=fixture(),headers=new Headers(),login=req('/auth/login',{identifier:'member',password:'Fixture-password-123!',challenge_id:id,code:'123456'})
 expect(await authRoute(login,env,db,'/auth/login',headers)).toEqual({ok:true});expect(sessions).toHaveLength(1)
 const first=cookies(headers);expect(headers.getSetCookie().every(c=>c.includes('HttpOnly'))).toBe(true)
 expect((await authenticateMember(req('/me',{},first),env,db)).id).toBe(id)
 const next=new Headers();await authRoute(req('/auth/refresh',{},first),env,db,'/auth/refresh',next)
 await expect(authRoute(req('/auth/refresh',{},first),env,db,'/auth/refresh',new Headers())).rejects.toThrow('重新登入')
 await authRoute(req('/auth/logout',{},cookies(next)),env,db,'/auth/logout',new Headers());expect(sessions).toHaveLength(0)
 await expect(authenticateMember(req('/me',{},first),env,db)).rejects.toThrow('登入已過期')
})
it('does not issue a session for wrong passwords or a replayed CAPTCHA',async()=>{
 const {db,sessions}=fixture(),login=req('/auth/login',{identifier:'member',password:'wrong',challenge_id:id,code:'123456'})
 await expect(authRoute(login,env,db,'/auth/login',new Headers())).rejects.toThrow('密碼不正確');expect(sessions).toHaveLength(0)
 await expect(authRoute(req('/auth/login',{identifier:'member',password:'Fixture-password-123!',challenge_id:id,code:'123456'}),env,db,'/auth/login',new Headers())).rejects.toThrow('驗證數字')
})
