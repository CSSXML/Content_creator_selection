import {describe,it,expect} from 'vitest'
import {forumSchemas} from '../server/forum.js'
const id='10000000-0000-4000-8000-000000000001',event='10000000-0000-4000-8000-000000000002'
describe('event participation boundary',()=>{
 it('accepts set/change/remove and existing optional contextual roles only',()=>{
  for(const status of ['interested','going',null])expect(forumSchemas.attendance.parse({post_id:event,status}).creator_roles).toEqual([])
  expect(forumSchemas.attendance.parse({post_id:event,status:'going',creator_roles:['UGC','KOL']}).creator_roles).toEqual(['UGC','KOL'])
  for(const input of [{status:'attended'},{status:'going',member_id:id},{status:'going',creator_roles:['UGC','UGC']},{status:'going',creator_roles:['verified']}])expect(forumSchemas.attendance.safeParse({post_id:event,...input}).success).toBe(false)
 })
 it('links only collaboration and experience posts; preserves ordinary posts',()=>{
  const post={id,title:'Join me',content:'Shoot together'}
  for(const category of ['create_together','experience'])expect(forumSchemas.create.parse({...post,category,event_post_id:event,availability:'Saturday 2pm',content_type:'Short-form video'}).event_post_id).toBe(event)
  for(const category of ['event','pricing'])expect(forumSchemas.create.safeParse({...post,category,event_post_id:event}).success).toBe(false)
  expect(forumSchemas.create.safeParse({...post,category:'experience',event_post_id:id}).success).toBe(false)
  expect(forumSchemas.create.parse({...post,category:'pricing'}).event_post_id).toBe(null)
  expect(forumSchemas.list.parse({category:'create_together',event_post_id:event}).event_post_id).toBe(event)
 })
})
