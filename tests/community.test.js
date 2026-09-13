import {it,expect,vi} from 'vitest'
import {settings} from '../shared/validation.js'
import {audienceText} from '../shared/audience.js'
import {communityRoute} from '../server/community.js'
const owner='10000000-0000-4000-8000-000000000001',peer='10000000-0000-4000-8000-000000000002'
const req=body=>new Request('https://counter.test/api/community/request',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})
it('validates followers, free-text costs and structured age groups',()=>{
 expect(settings.profile.parse({nickname:'Creator',follower_count:10000})).toEqual({nickname:'Creator',follower_count:10000})
 for(const count of [-1,1.5,1e13])expect(settings.profile.safeParse({follower_count:count}).success).toBe(false)
 const fan_demographics={male:['26-35'],female:['15-25','76-85']}
 expect(settings.context.parse({fan_demographics,production_cost:'交通 500 元 + 5 小時'}).production_cost).toBe('交通 500 元 + 5 小時')
 expect(audienceText(fan_demographics)).toBe('男性 26-35 歲；女性 15-25、76-85 歲')
 expect(settings.context.safeParse({fan_demographics:{male:['14-18'],female:[]}}).success).toBe(false)
 expect(settings.profile.parse({nickname:'Name',professional_tags:['old']})).not.toHaveProperty('professional_tags')
 expect(settings.context.parse({account_handle:'old'})).not.toHaveProperty('account_handle')
})
it('rejects forged identities and empty messages before accessing the database',async()=>{
 const rpc=vi.fn(),db={admin:{rpc}}
 await expect(communityRoute(req({member_id:peer,p_owner:peer}),{},db,{id:owner},'/community/request')).rejects.toThrow()
 await expect(communityRoute(req({friendship_id:peer,content:'  ',client_id:peer}),{},db,{id:owner},'/community/send')).rejects.toThrow()
 expect(rpc).not.toHaveBeenCalled()
})
it('binds social RPC to the authenticated owner and passes no user identity override',async()=>{
 const rpc=vi.fn(async name=>({data:name==='take_rate_limit'?true:{status:'pending'},error:null}))
 await communityRoute(req({member_id:peer}),{SUPABASE_SECRET_KEY:'fixture'}, {admin:{rpc}},{id:owner},'/community/request')
 expect(rpc).toHaveBeenLastCalledWith('member_community',{p_owner:owner,p_action:'request',p_input:{member_id:peer}})
})
