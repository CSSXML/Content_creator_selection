import {it,expect} from 'vitest'
import {communityCategories} from '../shared/community-categories.js'
import {forumSchemas} from '../server/forum.js'
import {creatorRoles} from '../shared/creator-roles.js'
import catalog from '../mutilang.json'
const id='10000000-0000-4000-8000-000000000001'
it('retains legacy category ids and adds Create Together with the four product purposes',()=>{
 expect(Object.keys(communityCategories)).toEqual(['pricing','event','create_together','experience'])
 expect(Object.values(communityCategories).map(c=>catalog.locales.en[c.label])).toEqual(['Deals & Pricing','Events & Opportunities','Create Together','Event Experiences'])
 for(const category of Object.keys(communityCategories)){
  expect(forumSchemas.create.parse({id,category,title:'Creator question',content:'Details'})).toMatchObject({category,creator_roles:[]})
  expect(forumSchemas.list.parse({category})).toMatchObject({category})
 }
})
it('keeps event metadata and contextual multi-role choices in the existing post schema',()=>{
 const post={id,category:'create_together',title:'Shoot together',content:'Looking for a collaborator',event_name:'Brand day',event_mode:'offline',event_date:'2026-10-01',location:'Taipei',organizer:'Brand',event_url:'https://example.test/event',creator_roles:['UGC','KOC']}
 expect(forumSchemas.create.parse(post)).toMatchObject(post)
 expect(forumSchemas.create.safeParse({...post,category:'matching'}).success).toBe(false)
 expect(forumSchemas.create.safeParse({...post,creator_roles:['verified']}).success).toBe(false)
 expect(creatorRoles.map(r=>r.key)).toEqual(['UGC','KOC','KOL'])
})
