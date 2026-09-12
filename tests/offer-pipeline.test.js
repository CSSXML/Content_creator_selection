import {describe,it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {caseFields,clean} from '../src/fields.js'
import {resources} from '../shared/validation.js'
import {extractInvitation,planExtraction} from '../src/offer-assistant.js'
import {normalizeOffer,offerSummary,decisionFieldKeys,historyFieldKeys} from '../src/normalized-offer.js'
import {generateOfferRisks} from '../src/offer-risk-engine.js'
import {evaluateOffer,demoCreatorContext} from '../src/offer-evaluation.js'
const invitation=readFileSync(new URL('./fixtures/solara-review-invitation.txt',import.meta.url),'utf8')
const configured=[{key:'revision',label:'修改次數無上限',enabled:true},{key:'license',label:'永久授權',enabled:true},{key:'payment',label:'付款條件不明',enabled:true}]
const extracted=()=>extractInvitation(invitation,caseFields)
const confirmed=()=>({...planExtraction({status:'negotiating'},extracted()).patch,status:'negotiating',condition_checks:{deliverables:'confirmed',payment:'confirmed'},risk_checks:{},risk_flags:[]})
const run=(m=confirmed(),context=demoCreatorContext,options={})=>evaluateOffer(normalizeOffer(m),context,configured,{},{asOf:'2026-09-12',...options})
describe('normalized offer pipeline',()=>{
 it('extracts, confirms, normalizes and evaluates the full Solara offer',()=>{
  const x=extracted(),m=confirmed(),n=normalizeOffer(m),r=run(m)
  expect(x.brand).toBe('Solara');expect(n.brand).toMatchObject({name:'Solara',status:'detected'})
  expect(n.deliverables.quantity).toBe(4);expect(n.deliverables.format).toContain('30–45 seconds')
  expect(n.compensation).toMatchObject({amount:1000,currency:'USD'});expect(n.timing.description).toContain('October 18–22, 2026');expect(n.timing.draftDate).toBe('2026-10-12')
  expect(n.payment.status).toBe('CONFIRMED');expect(n.usage.organic.duration).toBe('90 days');expect(n.revisions.limit).toBe(2)
  expect(n.exclusivity.status).toBe('CONFIRMED')
  expect(r.riskReport.active.map(r=>r.key).sort()).toEqual(['counter_paid_usage','counter_revision_policy','counter_website'])
  expect(r.riskReport.active.some(r=>r.state==='HIGH_RISK')).toBe(false)
  expect(r.code).toBe('NEGOTIATE');expect(r.creatorContext).toMatchObject(demoCreatorContext);expect(r.reasons.length).toBeGreaterThanOrEqual(2);expect(r.reasons.length).toBeLessThanOrEqual(4)
  expect(r.negotiationItems.map(n=>n.key)).toEqual(['counter_paid_usage','counter_website','counter_revision_policy'])
  for(const item of r.negotiationItems){expect(item.what).toBeTruthy();expect(item.why).toBeTruthy();expect(item.ask).toBeTruthy()}
  expect(r.negotiationItems[2].optional).toBe(true)
  const summary=offerSummary(n);expect(summary.find(([k])=>k.includes('Organic'))[0]).toContain('✓');expect(summary.find(([k])=>k.includes('Paid'))[0]).toContain('◐');expect(summary[0][1]).toBe('Solara')
 })
 it('matches normalized brand names and never confuses the sender or agency with the brand',()=>{
  const p=planExtraction({},extracted(),[{id:'b',name:'  SOLARA  '}]);expect(p.patch.sponsor_id).toBe('b');expect(p.newBrand).toBeNull()
  expect(extractInvitation('We write on behalf of Solara. Best, Emily at Example Agency.',caseFields).brand).toBe('Solara')
  expect(extractInvitation('Emily here. Solara-owned Instagram and TikTok may repost the content. Best, Example Agency',caseFields).brand).toBe('Solara')
  expect(planExtraction({sponsor_id:'user-brand'},extracted(),[{id:'user-brand',name:'My choice'}]).patch.sponsor_id).toBeUndefined()
 })
 it('has no raw-email dependency downstream, and ignores contradictory stale checklist values',()=>{
  const m=confirmed();m.risk_checks={revision:'issue',license:'issue',payment:'issue'};m.risk_flags=['revision','license','payment']
  Object.defineProperty(m,'offer_raw_text',{get(){throw Error('Raw invitation must not be read after confirmation')}})
  const n=normalizeOffer(m),r=generateOfferRisks(n,configured)
  expect(n.terms).not.toHaveProperty('offer_raw_text');expect(r.active.map(r=>r.key).sort()).toEqual(['counter_paid_usage','counter_revision_policy','counter_website'])
  expect(evaluateOffer(n,demoCreatorContext,configured,{},{asOf:'2026-09-12'}).code).toBe('NEGOTIATE')
 })
 it('uses user edits immediately and accepts when only the narrow revision exception remains',()=>{
  const m=confirmed();m.license_duration='Organic: 90 days\nPaid: 30 days\nPaid fee: USD 250\nWebsite: 30 days';m.revision_limit=3
  const r=run(m)
  expect(normalizeOffer(m).revisions.limit).toBe(3);expect(r.riskReport.active.map(r=>r.key)).toEqual(['counter_revision_policy']);expect(r.code).toBe('ACCEPT')
  m.payment_terms='Payment after campaign';expect(run(m).riskReport.active.some(r=>r.key==='counter_payment')).toBe(true)
 })
 it('preserves normalized semantics through the current persistence schema',()=>{
  const m=confirmed(),brand={id:'10000000-0000-4000-8000-000000000001',name:'Solara'};m.sponsor_id=brand.id
  const row=resources.deals.parse({...clean(m,caseFields),sponsor_id:m.sponsor_id,status:'negotiating',condition_checks:m.condition_checks,risk_checks:m.risk_checks})
  const n=normalizeOffer(JSON.parse(JSON.stringify(row)),[brand]);expect(n.brand.status).toBe('associated');expect(n.brand.name).toBe('Solara');expect(generateOfferRisks(n,configured).active.map(r=>r.key).sort()).toEqual(['counter_paid_usage','counter_revision_policy','counter_website'])
 })
 it('distinguishes unknown usage from explicit perpetual usage',()=>{
  for(const duration of [null,'TBD','Organic: 90 days\nPaid: 未定']){const n=normalizeOffer({...confirmed(),license_duration:duration});expect(generateOfferRisks(n).active.some(r=>r.key==='counter_perpetual')).toBe(false)}
  for(const duration of ['in perpetuity','perpetual','forever','without time limitation','永久授權']){const n=normalizeOffer({...confirmed(),license_duration:duration});expect(generateOfferRisks(n).active.find(r=>r.key==='counter_perpetual').state).toBe('HIGH_RISK')}
 })
 it('only calls revisions unlimited with explicit evidence',()=>{
  expect(generateOfferRisks(normalizeOffer({...confirmed(),revision_limit:null,other_requirements:''})).active.find(r=>r.key==='counter_revision').state).toBe('UNKNOWN')
  const m={...confirmed(),revision_limit:null,other_requirements:'Revision policy: unlimited revisions'};expect(generateOfferRisks(normalizeOffer(m)).active.find(r=>r.key==='counter_revision').state).toBe('HIGH_RISK');m.revision_limit=2;expect(generateOfferRisks(normalizeOffer(m)).active.some(r=>r.key==='counter_revision')).toBe(false)
 })
 it('excludes outcome fields from current offer evaluation without dropping historical data',()=>{
  const m=confirmed(),before=run(m);Object.assign(m,{final_amount:1,final_currency:'TWD',collab_date:'2020-01-01',account_boost_permission:true,decline_reason:'Old reason',stage_value_score:0})
  const n=normalizeOffer(m),after=run(m);expect(after.code).toBe(before.code);expect(after.dimensions).toEqual(before.dimensions);expect(n.decision.final_amount).toBe(1);expect(n.history.collab_date).toBe('2020-01-01');for(const k of [...decisionFieldKeys,...historyFieldKeys])expect(n.terms).not.toHaveProperty(k)
 })
 it('uses creator fit, economics and capacity for accept/negotiate/reject instead of counting risk cards',()=>{
  const m=confirmed();m.license_duration='90 days';m.other_requirements='發布期間：October 18–22, 2026';
  const fit={account_stage:'growth',goals:'生活內容曝光與合作',content_type:'lifestyle',time_budget:'5 hours'}
  const rules=[{id:'rule',content_format:m.content_format,currency:'USD',target_price:1000}]
  expect(run(m,fit,{rules}).code).toBe('ACCEPT')
  const poor={account_stage:'mature',goals:'income',content_type:'skincare',time_budget:'0.25 hours'}
  const r=run({...m,proposed_amount:100},poor,{rules});expect(r.code).toBe('REJECT');expect(r.dimensions).not.toEqual(run(m,fit,{rules}).dimensions)
  expect(run({...m,proposed_amount:null,license_duration:null},fit).code).not.toBe('REJECT')
 })
})
