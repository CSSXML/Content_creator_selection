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
