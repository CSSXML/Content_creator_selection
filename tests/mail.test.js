import {it,expect,vi,afterEach} from 'vitest'
import {sendJob} from '../server/mail.js'
const env={brevo_API_Key:'fixture-key',brevo_Sender:'sender@example.test',APP_ORIGIN:'https://counter.test'}
const request=new Request('https://counter.test/api/admin/members')
function fixture(){
 const row={id:'job',related_member_id:'member',recipient_email:'member@example.test',job_type:'welcome',status:'pending',attempts:0}
 const db={
  auth:{admin:{getUserById:async()=>({data:{user:{email_confirmed_at:null}}}),generateLink:async()=>({data:{properties:{hashed_token:'fixture-one-time-token'}}})}},
  from(table){let update,filters=[];const exec=()=>{
    if(table==='profiles')return {data:{is_active:true}}
    if(table==='member_password_tokens')return {data:null}
    if(table==='login_accounts')return {data:{username:'fixture_creator'}}
    if(filters.some(([k,v])=>row[k]!==v))return {data:null}
    if(update)Object.assign(row,update)
    return {data:{...row}}
  };const q={upsert(){return q},single:async()=>exec(),update(value){update=value;return q},eq(k,v){filters.push([k,v]);return q},select(){return q},maybeSingle:async()=>exec(),then(resolve,reject){return Promise.resolve(exec()).then(resolve,reject)}};return q}
 }
 return {db,row}
}
afterEach(()=>vi.unstubAllGlobals())
it('records successful delivery without persisting the one-time link',async()=>{
 const {db,row}=fixture(),fetch=vi.fn(async()=>new Response(JSON.stringify({messageId:'fixture-message'}),{status:201}));vi.stubGlobal('fetch',fetch)
 expect(await sendJob(db,env,request,{...row})).toEqual({status:'sent'})
 expect(row.brevo_message_id).toBe('fixture-message');expect(JSON.stringify(row)).not.toContain('fixture-one-time-token')
 const payload=JSON.parse(fetch.mock.calls[0][1].body);expect(payload.htmlContent).toContain('fixture_creator');expect(payload.htmlContent).toContain('https://counter.test/auth/callback')
})
it('leaves ambiguous transport outcomes locked against automatic retry',async()=>{
 const {db,row}=fixture();vi.stubGlobal('fetch',async()=>{throw new Error('network timeout')})
 expect(await sendJob(db,env,request,{...row})).toEqual({status:'sending'})
 await expect(sendJob(db,env,request,{...row})).rejects.toThrow('對帳')
 expect(row.attempts).toBe(1)
})
it('marks an explicit provider rejection as retryable failure',async()=>{
 const {db,row}=fixture();vi.stubGlobal('fetch',async()=>new Response('',{status:400}))
 expect(await sendJob(db,env,request,{...row})).toEqual({status:'failed'});expect(row.error_message).toBe('Brevo HTTP 400')
})
