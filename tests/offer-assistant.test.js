import {describe,it,expect} from 'vitest'
import {extractInvitation,sampleInvitation,evaluateOffer} from '../src/offer-assistant.js'
import {caseFields} from '../src/fields.js'
describe('local offer assistant adapter',()=>{
 it('extracts labelled sample terms without inventing missing terms',()=>{const r=extractInvitation(sampleInvitation,caseFields);expect(r.brand).toBe('範例生活品牌');expect(r.values.proposed_amount).toBe(18000);expect(r.values.revision_limit).toBeUndefined();expect(r.values.stage_value_score).toBeUndefined();expect(r.values.offer_raw_text).toBe(sampleInvitation)})
 it('keeps unstructured text without fabricated deal terms',()=>expect(extractInvitation('Hello, would you like to collaborate?',caseFields).values).toEqual({offer_raw_text:'Hello, would you like to collaborate?'}))
 it('does not accept perpetual rights even when the user accepts the risk',()=>{const m={...extractInvitation(sampleInvitation,caseFields).values,risk_checks:{counter_perpetual:'issue'},stage_value_score:3};const result=evaluateOffer(m);expect(result.recommendation).toBe('談判');expect(result.reasons.join()).toContain('90 天');expect(m.stage_value_score).toBe(3)})
 it('does not treat zero revisions or zero compensation as missing',()=>{const m={content_format:'Reels',quantity:1,delivery_date:'2026-10-01',proposed_amount:0,proposed_currency:'TWD',payment_terms:'30 天內匯款',license_duration:'90 天',revision_limit:0,competitor_restriction:'無',condition_checks:{deliverables:'confirmed',payment:'confirmed',rights:'confirmed'}};expect(evaluateOffer(m).recommendation).toBe('接受')})
})
