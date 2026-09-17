import {it,expect} from 'vitest'
import {compareOffer,comparisonDraft} from '../shared/comparison.js'
import {relatedDeals} from '../shared/review.js'
const past={id:'past',status:'collaborated',product_name:'以前的合作',platform:'Instagram',content_format:'Reel',quantity:1,final_amount:8000,final_currency:'TWD',license_duration:'30 天',revision_limit:1,ad_usage:false}
const current={...past,id:'current',status:'negotiating',proposed_amount:9000,proposed_currency:'TWD',license_duration:'180 天',revision_limit:null,ad_usage:true}
it('compares proposed money with historical final money and surfaces rights and missing limits',()=>{
 const c=compareOffer(current,past)
 expect(c.price).toContain('增加 1,000 TWD')
 expect(c.differences.find(d=>d.key==='ad_usage')).toMatchObject({before:'不允許',after:'允許',missing:false})
 expect(c.questions).toContain('請確認本次的修改上限。')
})
it('does not compare currencies, unequal scope, missing platforms or declined offers as earnings',()=>{
 for(const patch of [{proposed_currency:'USD'},{quantity:2},{platform:null}])expect(compareOffer({...current,...patch},past).price).toContain('不足')
 expect(compareOffer(current,{...past,status:'declined'}).price).toContain('不足')
})
it('preserves explicit zero and false and treats media order as equivalent',()=>{
 const c=compareOffer({...current,revision_limit:0,ad_usage:false,license_media:['IG','FB']},{...past,revision_limit:0,license_media:['FB','IG']})
 expect(c.differences.some(d=>['revision_limit','ad_usage','license_media'].includes(d.key))).toBe(false)
})
it('carries private historical lessons into reasoning but not outgoing text',()=>{
 const draft=comparisonDraft(current,[past],[{deal_id:'past',next_adjustment:'下次不要低估剪輯工時'}])
 expect(draft.reasoning).toContain('下次不要低估剪輯工時')
 expect(draft.reply_draft).not.toContain('下次不要低估剪輯工時')
 expect(draft.reply_draft).not.toContain('以前的合作')
 expect(draft.reply_draft).toContain('修改上限')
})
it('ranks matching scope above brand-only matches',()=>{
 const rows=relatedDeals({...current,sponsor_id:'brand'},[{...past,sponsor_id:'other'},{id:'brand-only',status:'collaborated',sponsor_id:'brand'}])
 expect(rows[0].id).toBe('past')
})
