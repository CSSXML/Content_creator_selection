import {it,expect,vi} from 'vitest'
import {forumSchemas,forumRoute} from '../server/forum.js'
const id='10000000-0000-4000-8000-000000000001'
const post={id,category:'event',title:'一起去活動',content:'台北見',event_url:'https://example.test/event',event_date:'2026-10-01'}
it('validates content, dates, safe links and rejects forged ownership',()=>{
 expect(forumSchemas.create.safeParse(post).success).toBe(true)
 for(const patch of [{author_id:id},{content:' '},{event_url:'javascript:alert(1)'},{event_date:'2026-02-30'},{category:'private'}])expect(forumSchemas.create.safeParse({...post,...patch}).success).toBe(false)
})
it('binds the RPC to the authenticated identity and explicit trusted admin mode',async()=>{
 const rpc=vi.fn(async name=>({data:name==='take_rate_limit'?true:{ok:true}}))
 await forumRoute(new Request('https://site.test/api/forum/create',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(post)}),{SUPABASE_SECRET_KEY:'fixture'},{admin:{rpc}},{id,role:'member'},'/forum/create')
 expect(rpc).toHaveBeenLastCalledWith('creator_forum',{p_owner:id,p_action:'create',p_input:forumSchemas.create.parse(post),p_environment:false})
})
it('denies members moderation and environment admins content creation before database calls',async()=>{
 const rpc=vi.fn(),req=new Request('https://site.test/api/forum/reports',{method:'POST'})
 await expect(forumRoute(req,{}, {admin:{rpc}},{id,role:'member'},'/forum/reports')).rejects.toThrow('管理員')
 await expect(forumRoute(req,{}, {admin:{rpc}},{id,role:'admin',env_admin:true},'/admin/forum/create')).rejects.toThrow('管理檢舉')
 expect(rpc).not.toHaveBeenCalled()
})
it('supports overlapping contribution roles without inferring tiers and keeps older posts unlabelled',()=>{
 expect(forumSchemas.create.parse(post).creator_roles).toEqual([])
 expect(forumSchemas.create.parse({...post,creator_roles:['UGC','KOC'],brand_name:' Brand A ',event_name:' Meetup ',event_mode:'offline'})).toMatchObject({creator_roles:['UGC','KOC'],brand_name:'Brand A',event_name:'Meetup',event_mode:'offline'})
 for(const roles of [['VIP'],['KOC','KOC'],['UGC','KOC','KOL','UGC'],[null]])expect(forumSchemas.create.safeParse({...post,creator_roles:roles}).success).toBe(false)
 expect(forumSchemas.comment.parse({id,post_id:id,content:'Personal experience',creator_roles:['KOC']})).toMatchObject({creator_roles:['KOC']})
 expect(forumSchemas.create.safeParse({...post,verified:true}).success).toBe(false)
})
it('validates server-side brand, event and role filters for posts and comments',()=>{
 expect(forumSchemas.list.parse({brand:' Brand A ',event_name:' Evening ',creator_role:'KOL',event_mode:'offline',offset:20})).toEqual({brand:'Brand A',event_name:'Evening',creator_role:'KOL',event_mode:'offline',offset:20})
 expect(forumSchemas.comments.parse({post_id:id,creator_role:'UGC'})).toEqual({post_id:id,creator_role:'UGC',offset:0})
 expect(forumSchemas.list.safeParse({creator_role:'influencer'}).success).toBe(false)
 expect(forumSchemas.list.safeParse({event_mode:'unknown'}).success).toBe(false)
})
