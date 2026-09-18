import {describe,it,expect} from 'vitest'
import {offerShareCopy,sharedPostContent,stageCommunityShare,takeCommunityShare} from '../src/community-share.js'
import {forumSchemas} from '../server/forum.js'
describe('explicit community share boundary',()=>{
 it('copies only actual allowlisted terms with every term initially excluded',()=>{
  const copy=offerShareCopy({id:'private-id',offer_raw_text:'SECRET EMAIL',notes:'PRIVATE NOTE',reasoning:'PRIVATE EVALUATION',platform:'Instagram',quantity:0,proposed_amount:1200,proposed_currency:'USD',revision_limit:0,license_duration:'30 days',payment_terms:null},{id:'private-contact',name:'Brand A',email:'private@example.test',phone:'5551234567'})
  expect(copy.brand_name).toBe('Brand A');expect(copy.fields.every(f=>f.selected===false)).toBe(true)
  expect(copy.fields.find(f=>f.key==='quantity').value).toBe('0')
  expect(JSON.stringify(copy)).not.toMatch(/SECRET|PRIVATE|private-id|private-contact|example.test|5551234567/)
  expect(sharedPostContent('',copy.fields)).toBe('')
  const field=copy.fields.find(f=>f.key==='platform');field.selected=true;field.value='Edited platform'
  expect(sharedPostContent('My experience',copy.fields)).toBe('My experience\n\n平台: Edited platform')
  field.value='';expect(sharedPostContent('My experience',copy.fields)).toBe('My experience')
 })
 it('omits contact details and identifiers embedded in candidate text and never infers missing terms',()=>{
  const copy=offerShareCopy({payment_terms:'Email jane@example.test',license_duration:'Call +1 (512) 555-1212',content_format:'Ask Jane Private',competitor_restriction:'10000000-0000-4000-8000-000000000001'}, {name:'Brand',contact_person:'Jane Private'})
  expect(copy.fields).toEqual([]);expect(offerShareCopy({},{})).toEqual({brand_name:'',fields:[]})
 })
 it('hands off a detached single-use copy only to its owner',()=>{
  const copy=offerShareCopy({platform:'Instagram'},{name:'Brand'});stageCommunityShare('A',copy);copy.fields[0].value='Mutated'
  expect(takeCommunityShare('A').fields[0].value).toBe('Instagram');expect(takeCommunityShare('A')).toBe(null)
  stageCommunityShare('A',copy);expect(takeCommunityShare('B')).toBe(null);expect(takeCommunityShare('A')).toBe(null)
 })
 it('rejects private source relationships and fabricated identity in publication requests',()=>{
  const post={id:'10000000-0000-4000-8000-000000000001',category:'pricing',title:'Public title',content:'Public content'}
  for(const field of ['source_offer_id','sponsor_id','offer_raw_text','author_id','reasoning','email'])expect(forumSchemas.create.safeParse({...post,[field]:'secret'}).success).toBe(false)
  expect(forumSchemas['brand-context'].safeParse({brand:' '}).success).toBe(false)
  expect(forumSchemas.list.safeParse({brand:'Brand',brand_exact:true,category:'event'}).success).toBe(false)
 })
})
