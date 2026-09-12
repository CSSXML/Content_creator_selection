import {readFileSync} from 'node:fs'
import {describe,it,expect} from 'vitest'
import {extractInvitation,uncertainTerms,termGroups,missingFields,sampleInvitation} from '../src/offer-assistant.js'
import {parseEnglishInvitation,scopedTerms} from '../src/offer-extraction-rules.js'
import {evaluateOffer} from '../src/offer-evaluation.js'
import {caseFields} from '../src/fields.js'
import {resources} from '../shared/validation.js'
const nomad=readFileSync(new URL('./fixtures/nomad-invitation.txt',import.meta.url),'utf8')
describe('natural-language invitation regressions',()=>{
 it('extracts NOMAD terms and only three specific uncertainties',()=>{
  const r=extractInvitation(nomad,caseFields),m=r.values
  expect(r.brand).toBe('NOMAD Travel');expect(m.product_name).toBe('NOMAD Carry-On Pro')
  expect(m.proposed_amount).toBe(1200);expect(m.proposed_currency).toBe('USD')
  expect(m.quantity).toBe(5);expect(m.platform).toBe('TikTok, Instagram')
  expect(m.content_format).toContain('1 TikTok video');expect(m.content_format).toContain('1 Instagram Reel');expect(m.content_format).toContain('3 Instagram Story frames')
  expect(m.payment_terms).toContain('within 45 days');expect(m.publish_date).toBe('2026-10-28');expect(m.delivery_date).toBe('2026-10-18')
  expect(m.license_duration).toContain('Organic: six months');expect(m.license_duration).toContain('Paid: 未定');expect(m.revision_limit).toBeUndefined()
  expect(r.uncertainties.map(u=>u.key).sort()).toEqual(['counter_exclusivity','counter_paid_usage','counter_revision'])
  expect(r.rows.find(r=>r.label==='Organic usage').status).toBe('explicit');expect(r.rows.find(r=>r.label==='Paid advertising').status).toBe('partial')
  expect(missingFields(m,termGroups[1])).toEqual([]);expect(missingFields(m,termGroups[2])).toContain('license_duration')
 })
 it('keeps scope-specific risks after the existing API schema round trip',()=>{
  const m=resources.deals.parse({...extractInvitation(nomad,caseFields).values,status:'negotiating',sponsor_id:'10000000-0000-4000-8000-000000000001'})
  const saved=JSON.parse(JSON.stringify(m));expect(uncertainTerms(saved).map(u=>u.key).sort()).toEqual(['counter_exclusivity','counter_paid_usage','counter_revision'])
  expect(evaluateOffer(saved).priorities.join()).toContain('paid advertising');expect(evaluateOffer(saved).priorities.join()).not.toContain('Net 30')
  saved.license_duration='Organic: six months\nPaid: 90 days';saved.competitor_restriction='No other luggage brands from October 1, 2026 to October 28, 2026';saved.revision_limit=2
  expect(uncertainTerms(saved)).toEqual([])
 })
 it('uses rules for modified LumaSkin text instead of exact matching',()=>{
  const r=extractInvitation(sampleInvitation.replaceAll('LumaSkin','FreshSkin').replace('$650','$725'),caseFields)
  expect(r.brand).toBe('FreshSkin');expect(r.values.proposed_amount).toBe(725);expect(r.values.quantity).toBe(3);expect(r.uncertainties).toHaveLength(3)
 })
 it.each(['USD $1,200','$1,200 USD'])('recognizes fee currency placement: %s',amount=>{expect(parseEnglishInvitation(`Our proposed fee is ${amount}.`).values).toMatchObject({proposed_amount:1200,proposed_currency:'USD'})})
 it.each(['creator fee is $1,200','compensation of $1,200','proposed fee $1,200','flat fee of $1,200'])('keeps a bare dollar fee without guessing currency: %s',term=>{const m=parseEnglishInvitation(term+'.').values;expect(m.proposed_amount).toBe(1200);expect(m.proposed_currency).toBeUndefined()})
 it('does not confuse product value with cash compensation',()=>{expect(parseEnglishInvitation('We provide a product (retail value: $280) at no cost.').values.proposed_amount).toBeUndefined()})
 it('supports platform, deadline, payment and explicit revision patterns',()=>{
  const m=parseEnglishInvitation('We request 2 YouTube videos, 1 Facebook post and 3 Threads posts. Go live by November 12, 2026. Draft due November 2. Payment: Net 45. Up to 2 revision rounds.').values
  expect(m.quantity).toBe(6);expect(m.platform).toBe('YouTube, Facebook, Threads');expect(m.publish_date).toBe('2026-11-12');expect(m.delivery_date).toBe('2026-11-02');expect(m.revision_limit).toBe(2)
 })
 it('does not borrow an organic duration for paid usage in the same sentence',()=>{
  const m=parseEnglishInvitation('We may repost organically for six months and use the content in paid advertising.').values
  expect(scopedTerms(m).paidUnknown).toBe(true)
 })
 it('does not turn after-approval payment into a known deadline',()=>{const m=parseEnglishInvitation('Payment will be processed after approval.').values;expect(m.payment_terms).toContain('after approval');expect(uncertainTerms(m).some(u=>u.key==='counter_payment')).toBe(true)})
})
// Composite fixture uses the user's verbatim Mellow clauses and supplied remaining deal terms.
const mellow=readFileSync(new URL('./fixtures/mellow-invitation.txt',import.meta.url),'utf8')
describe('Mellow Coffee revisions, timing and relative exclusivity',()=>{
 it('extracts all stated terms with only paid usage conditions unresolved',()=>{
  const r=extractInvitation(mellow,caseFields),m=r.values
  expect(m.platform).toContain('Instagram');expect(m.platform).toContain('TikTok')
  expect(m.proposed_amount).toBe(900);expect(m.proposed_currency).toBe('USD')
  expect(m.payment_terms).toContain('within 30 days of final content approval')
  expect(m.license_duration).toContain('Organic: 90 days');expect(m.revision_limit).toBe(2)
  expect(r.rows.find(row=>row.label==='發布日期').value).toBe('October 20–25, 2026')
  expect(m.publish_date).toBeUndefined() // A range must not be silently collapsed into one date.
  expect(m.other_requirements).toContain('October 20–25, 2026');expect(m.delivery_date).toBe('2026-10-14')
  expect(r.rows.find(row=>row.label==='Draft deadline').value).toBe('October 14, 2026')
  expect(m.competitor_restriction).toContain('competing ready-to-drink coffee brands')
  expect(m.competitor_restriction).toContain('14 days after your final Mellow Coffee post goes live')
  expect(r.rows.find(row=>row.label==='競品限制').status).toBe('explicit')
  expect(r.rows.find(row=>row.label==='Paid advertising').status).toBe('partial')
  expect(r.uncertainties).toHaveLength(1);expect(r.uncertainties[0]).toMatchObject({key:'counter_paid_usage',title:'Paid advertising 授權條件未定'})
  expect(r.uncertainties[0].description).toContain('使用期限與額外授權費用')
  expect(missingFields(m,termGroups[0])).toEqual([]);expect(missingFields(m,termGroups[2])).toEqual(['license_duration'])
 })
 it('retains one uncertainty across save/reload and clears it only when both paid conditions are resolved',()=>{
  const saved=JSON.parse(JSON.stringify(resources.deals.parse({...extractInvitation(mellow,caseFields).values,status:'negotiating',sponsor_id:'10000000-0000-4000-8000-000000000001'})))
  expect(uncertainTerms(saved)).toHaveLength(1);expect(evaluateOffer(saved).priorities).toHaveLength(1)
  saved.license_duration='Organic: 90 days\nPaid: 30 days\nPaid fee: 未定'
  expect(uncertainTerms(saved)).toHaveLength(1);expect(uncertainTerms(saved)[0].description).toContain('額外授權費用')
  saved.license_duration='Organic: 90 days\nPaid: 30 days\nPaid fee: USD 150'
  expect(uncertainTerms(saved)).toEqual([])
 })
 it.each(['up to two rounds of reasonable revisions','up to 2 rounds of reasonable edits','maximum of two revision rounds'])('recognizes an explicit revision cap: %s',clause=>{
  expect(parseEnglishInvitation(`Our team may request ${clause} before final approval.`).values.revision_limit).toBe(2)
 })
 it('does not infer a revision cap from reasonable edits alone',()=>{
  expect(parseEnglishInvitation('Our team may request reasonable edits.').values.revision_limit).toBeUndefined()
 })
 it('does not invent a draft year when no dated posting context exists',()=>{
  const m=parseEnglishInvitation('We’d like to receive first drafts by October 14.').values
  expect(m.delivery_date).toBeUndefined();expect(m.other_requirements).toContain('October 14')
 })
})
// Composite fixture retains the supplied GlowHaus clauses verbatim and fills in stated supporting terms.
const glowhaus=readFileSync(new URL('./fixtures/glowhaus-invitation.txt',import.meta.url),'utf8')
describe('GlowHaus natural phrasing and deferred paid authorization',()=>{
 it('extracts all core terms without adding unknowns',()=>{
  const r=extractInvitation(glowhaus,caseFields),m=r.values
  expect(r.brand).toBe('GlowHaus');expect(m.product_name).toBe('GlowHaus Mini Light')
  expect(m.platform).toBe('TikTok, Instagram');expect(m.quantity).toBe(5)
  expect(m.content_format).toBe('1 TikTok video + 1 Instagram Reel + 3 Instagram Story frames')
  expect(m.proposed_amount).toBe(1500);expect(m.proposed_currency).toBe('USD')
  expect(r.rows.find(r=>r.label==='發布日期').value).toBe('November 12–16, 2026')
  expect(m.publish_date).toBeUndefined();expect(m.delivery_date).toBe('2026-11-05')
  expect(m.revision_limit).toBe(2);expect(m.payment_terms).toContain('Net 30 from receipt of final invoice')
  expect(m.license_duration).toContain('Organic: 120 days');expect(m.ad_usage).toBe(false)
  expect(m.competitor_restriction).toContain('7 days before post and 21 days after post')
  expect(r.rows.find(r=>r.label==='Paid advertising')).toMatchObject({status:'explicit',value:'目前未授權；若品牌未來需要，將另行協商期限與費用。'})
  expect(r.uncertainties).toEqual([])
  const saved=resources.deals.parse({...m,status:'negotiating',sponsor_id:'10000000-0000-4000-8000-000000000001'})
  expect(uncertainTerms(JSON.parse(JSON.stringify(saved)))).toEqual([])
 })
 it.each(['between November 12 and November 16, 2026','from November 12 to November 16, 2026','November 12–16, 2026'])('normalizes posting ranges: %s',range=>{
  const r=parseEnglishInvitation(`Our posting window is ${range}. First cut due by November 5.`)
  expect(r.rows.find(r=>r.label==='發布日期').value).toBe('November 12–16, 2026');expect(r.values.delivery_date).toBe('2026-11-05')
 })
 it.each(['first cut','first draft','draft','initial version','preview'])('recognizes the draft synonym %s',term=>{
  expect(parseEnglishInvitation(`Published between November 12 and November 16, 2026. Please send your ${term} by November 5.`).values.delivery_date).toBe('2026-11-05')
 })
 it.each([['one TikTok',1],['two posts',2],['three Story frames',3],['four videos',4],['five Instagram Stories',5],['a Reel',1],['an Instagram Story',1]])('recognizes written quantities: %s',(term,count)=>{
  expect(parseEnglishInvitation(`We request ${term}.`).values.quantity).toBe(count)
 })
 it.each(['Our budget for everything is $1,500 USD','Our budget is USD 1500','We offer $1,500 USD'])('recognizes compensation phrasing: %s',text=>{
  expect(parseEnglishInvitation(text).values).toMatchObject({proposed_amount:1500,proposed_currency:'USD'})
 })
 it('keeps a requested paid grant unresolved rather than mistaking it for a future-only discussion',()=>{
  const m=parseEnglishInvitation('We may repost organically for 120 days. We would like to use the content in paid advertising, but the duration has not been finalized.').values
  expect(scopedTerms(m).paidUnknown).toBe(true);expect(m.ad_usage).not.toBe(false)
 })
 it('works without a hardcoded brand name',()=>{
  const r=extractInvitation(glowhaus.replaceAll('GlowHaus','BrightLab'),caseFields)
  expect(r.brand).toBe('BrightLab');expect(r.values.proposed_amount).toBe(1500);expect(r.uncertainties).toEqual([])
 })
})
