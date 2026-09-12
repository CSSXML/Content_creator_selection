import {describe,it,expect} from 'vitest'
import {scoreDeals,defaultWeights,weighted,grade} from '../shared/scoring.js'
import {resources,weightsSchema,bands} from '../shared/validation.js'
import {imageType} from '../server/images.js'
const deal={id:'a',sponsor_id:'brand-a',status:'negotiating',content_format:'短影音',proposed_amount:1000,proposed_currency:'USD',category_tags:['生活'],stage_value_score:8,risk_flags:[]}
const context={weights:defaultWeights,preferences:{preferred_category_tags:['生活'],blacklist_category_tags:[],risk_check_items:[]},rules:[{content_format:'短影音',currency:'USD',target_price:1000}],sponsors:[]}
describe('personal scoring',()=>{
 it('uses the member baseline with explained five dimensions',()=>{const s=scoreDeals([deal],context)[0].score;expect(s.scores).toEqual({value:80,fit:100,stage:80,risk:100,history:50});expect(s.total).toBe(82.5);expect(s.reasons.value).toContain('1.00')})
 it('renormalizes missing values rather than scoring them zero',()=>{const s=scoreDeals([{...deal,stage_value_score:null}],{...context,rules:[]})[0].score;expect(s.scores.value).toBeNull();expect(s.missing).toEqual(['value','stage']);expect(s.total).toBe(85)})
 it('does not compare different currencies',()=>expect(scoreDeals([{...deal,proposed_currency:'TWD'}],context)[0].score.scores.value).toBeNull())
 it('uses a final amount of zero instead of the proposed amount',()=>expect(scoreDeals([{...deal,final_amount:0,final_currency:'USD'}],context)[0].score.scores.value).toBe(0))
 it('excludes blacklisted brands before ranking',()=>{const s=scoreDeals([deal],{...context,sponsors:[{id:'brand-a',tags:['禁區']}],preferences:{blacklist_category_tags:['禁區']}})[0].score;expect(s.excluded).toBe(true);expect(s.total).toBeNull()})
 it('declined cases never enter scoring',()=>expect(scoreDeals([{...deal,status:'declined'}],context)[0].score.total).toBeNull())
 it('caps risk deductions at zero',()=>{const c={...context,preferences:{risk_check_items:[{key:'a',enabled:true,deduction:80,label:'A'},{key:'b',enabled:true,deduction:70,label:'B'}]}};expect(scoreDeals([{...deal,risk_flags:['a','b'],risk_checks:{a:'issue',b:'issue'}}],c)[0].score.scores.risk).toBe(0)})
 it('respects an explicitly empty personal risk list',()=>{const c={...context,systemRules:{risk_check_items:[{key:'a',enabled:true,deduction:80}]}};expect(scoreDeals([{...deal,risk_flags:['a']}],c)[0].score.scores.risk).toBe(100)})
 it('ignores disabled checks',()=>expect(scoreDeals([{...deal,risk_flags:['a']}],{...context,preferences:{risk_check_items:[{key:'a',enabled:false,deduction:90}]}})[0].score.scores.risk).toBe(100))
 it('never includes the current case in its own history',()=>expect(scoreDeals([{...deal,status:'collaborated'}],context)[0].score.scores.history).toBe(50))
 it('prefers same-sponsor history and avoids recursive history',()=>{const rows=[deal,{...deal,id:'b',status:'collaborated',stage_value_score:0},{...deal,id:'c',sponsor_id:'other',status:'collaborated',stage_value_score:10}];const s=scoreDeals(rows,context)[0].score;expect(s.reasons.history).toContain('同廠商 1 筆');expect(s.scores.history).toBe(weighted({value:80,fit:100,stage:0,risk:100},defaultWeights,['value','fit','stage','risk']))})
 it('uses same-category history as fallback',()=>{const s=scoreDeals([deal,{...deal,id:'b',sponsor_id:'other',status:'collaborated'}],context)[0].score;expect(s.reasons.history).toContain('同品類 1 筆')})
 it('returns no total when every weighted dimension is missing',()=>expect(weighted({value:null},{value_weight:100},['value'])).toBeNull())
 it('supports fractional grade boundaries',()=>{expect(grade(84.99)).toBe('建議接，可協商');expect(grade(85)).toBe('強烈建議接');expect(grade(64.99)).toBe('需審慎評估')})
})
describe('input constraints',()=>{
 it('rejects zero or negative weights',()=>{expect(weightsSchema.safeParse(Object.fromEntries(Object.keys(defaultWeights).map(k=>[k,0]))).success).toBe(false);expect(weightsSchema.safeParse({...defaultWeights,value_weight:-1}).success).toBe(false)})
 it('requires a valid ordered conversion table',()=>{expect(bands.safeParse([{ratio:1,score:80}]).success).toBe(false);expect(bands.safeParse([{ratio:0,score:0},{ratio:0,score:80}]).success).toBe(false)})
 it('requires a collaboration date',()=>expect(resources.deals.safeParse({...deal,sponsor_id:'00000000-0000-4000-8000-000000000001',status:'collaborated'}).success).toBe(false))
 it('requires matching currency for amounts',()=>expect(resources.deals.safeParse({...deal,sponsor_id:'00000000-0000-4000-8000-000000000001',final_amount:20}).success).toBe(false))
 it('removes client-supplied ownership and role fields',()=>expect(resources.sponsors.parse({name:'A',owner_id:'other',role:'admin'})).toEqual({name:'A',tags:[]}))
 it('rejects mislabeled scripts as photos',()=>{expect(imageType(new TextEncoder().encode('<svg><script>x</script></svg>'))).toBeNull();expect(imageType(new Uint8Array([137,80,78,71,13,10,26,10]))).toBe('image/png')})
})
