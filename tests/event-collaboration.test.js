import {it,expect} from 'vitest'
import {resources} from '../shared/validation.js'
import {forumSchemas} from '../server/forum.js'
import {emptyCreativeReview,personalQuoteContext} from '../shared/opportunities.js'
import {scoreDeals} from '../shared/scoring.js'
const id='20000000-0000-4000-8000-000000000001'
const deal={id,sponsor_id:id,status:'negotiating',content_format:'Reel',quantity:1,proposed_amount:3000,proposed_currency:'TWD'}
it('keeps creative goals independent of money and scoring',()=>{
 const enriched={...deal,event_post_id:id,participation_goals:['portfolio','co_create'],creative_plan:'Meet friends and film',planned_hours:7}
 expect(resources.deals.parse(enriched)).toMatchObject({event_post_id:id,planned_hours:7})
 expect(scoreDeals([deal],{})[0].score).toEqual(scoreDeals([enriched],{})[0].score)
 expect(personalQuoteContext(enriched,[{content_format:'Reel',currency:'TWD',target_price:8000,min_acceptable:5000}])).toMatchObject({target:8000,belowMinimum:true})
 expect(personalQuoteContext({...enriched,proposed_currency:'USD'},[{content_format:'Reel',currency:'TWD',target_price:8000}]).target).toBeNull()
})
it('validates goals, time and private creative outcomes separately from public contributions',()=>{
 expect(resources.deals.safeParse({...deal,participation_goals:['fame']}).success).toBe(false)
 expect(resources.deals.safeParse({...deal,planned_hours:-1}).success).toBe(false)
 expect(resources.deals.safeParse({...deal,participation_goals:['portfolio','portfolio']}).success).toBe(false)
 const outcome={deal_id:id,final_conditions:{summary:''},creative_review:{...emptyCreativeReview(),completed_work:'yes',would_return:'conditional'}}
 expect(resources.deal_outcomes.safeParse(outcome).success).toBe(true)
 expect(resources.deal_outcomes.safeParse({...outcome,creative_review:{...outcome.creative_review,work_url:'javascript:alert(1)'}}).success).toBe(false)
 const contribution={id,post_id:id,kind:'partner',needs:['shoot','create'],content:'Film together',can_offer:'Editing',availability:'2 pm'}
 expect(forumSchemas.comment.parse(contribution)).toMatchObject({kind:'partner',needs:['shoot','create']})
 for(const patch of [{deal_id:id},{proposed_amount:3000},{creative_review:outcome.creative_review},{needs:['shoot','shoot']},{kind:'secret'},{work_url:'javascript:alert(1)'}])expect(forumSchemas.comment.safeParse({...contribution,...patch}).success).toBe(false)
})
