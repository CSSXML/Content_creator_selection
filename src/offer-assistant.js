import {parseEnglishInvitation,scopedTerms} from './offer-extraction-rules.js'
// Rule-based prototype extraction adapter with labelled-text fallback.
// Return source-derived values only. Replace this adapter, not the page, for production AI.
export const sampleInvitation = `Subject: Collaboration Opportunity with LumaSkin

Hi Joanna,

We’ve been following your content and would love to invite you to collaborate with LumaSkin for the launch of our new Daily Barrier Sunscreen.

For this campaign, we’re looking for:
- 1 Instagram Reel (30–60 seconds)
- 2 Instagram Stories
- The product should be clearly featured and tagged in all content.

We’d like the Reel to go live between October 5–10, 2026. A draft should be submitted at least 5 days before posting for our team to review.

Our proposed compensation is USD $650, plus complimentary products valued at approximately $80.

Payment will be processed after the campaign is completed.

We would also like permission to repost the content on LumaSkin’s social media channels and use the Reel in our digital marketing materials.

Please avoid featuring competing skincare brands in the sponsored content.

We may request revisions if the content does not align with the campaign brief.

If you're interested, please let us know and we’ll send over the full campaign guidelines.

Best,
Emily
Partnerships Team
LumaSkin`
// Fictional pitch-demo invitation; unknown terms intentionally remain unknown.
export const solaraDemoInvitation=sampleInvitation.replaceAll('LumaSkin','Solara Skin').replace('$650','$750')
export const present=v=>v!==null&&v!==undefined&&(typeof v!=='string'||v.trim()!=='')&&(!Array.isArray(v)||v.length>0)
const normalize=text=>text.replace(/[’‘]/g,"'").replace(/[–—]/g,'-').replace(/\s+/g,' ').trim()
export const isDemoInvitation=text=>normalize(text||'')===normalize(sampleInvitation)
export const unclearPayment=m=>!/(\d+\s*(天|日|days)|net\s*\d+|\d{4}[-/]\d{1,2}[-/]\d{1,2}|預付|月結)/i.test(m.payment_terms||'')
export const permanentUsage=m=>/永久|perpetual|forever/i.test(m.license_duration||'')
export const termGroups=[
 {key:'deliverables',label:'交付內容與數量',keys:['content_format','quantity','delivery_date','publish_date','other_requirements'],missing:'需補充交付內容、數量或時程'},
 {key:'payment',label:'報酬與付款條件',keys:['proposed_amount','proposed_currency','payment_terms'],missing:'需補充報酬或付款條件'},
 {key:'rights',label:'授權與內容限制',keys:['license_duration','license_media','revision_limit','competitor_restriction'],missing:'需補充授權、修改次數或排他條款'}
]
export function missingFields(model,group){
 if(group.key==='deliverables')return [...(scopedTerms(model).draftApproximate||scopedTerms(model).platformPartial||scopedTerms(model).postingPartial?['other_requirements']:[]),...(scopedTerms(model).formatPartial?['content_format']:[]),...['content_format','quantity'].filter(k=>!present(model[k])),...(!present(model.delivery_date)&&!present(model.publish_date)&&!/(發布|交付|草稿|deadline|draft|Posting timing)/i.test(model.other_requirements||'')?['delivery_date']:[])]
 return [...group.keys.filter(k=>k!=='license_media'&&!present(model[k])),...(group.key==='payment'&&present(model.payment_terms)&&unclearPayment(model)?['payment_terms']:[]),...(group.key==='rights'&&(scopedTerms(model).paidUnknown||scopedTerms(model).websiteUnknown||scopedTerms(model).sharingPartial)?['license_duration']:[]),...(group.key==='rights'&&scopedTerms(model).revisionPartial?['other_requirements']:[]),...(group.key==='rights'&&scopedTerms(model).exclusivityUnknown?['competitor_restriction']:[])]
}
export function uncertainTerms(model){
 const scoped=scopedTerms(model)
 return [
  ...(scoped.platformPartial?[{key:'counter_platform',field:'other_requirements',state:'PARTIALLY_SPECIFIED',title:'部分平台尚未確定',description:'已確認的平台已保留；maybe、potentially 等平台選項仍需確認。'}]:[]),
  ...(scoped.formatPartial?[{key:'counter_format',field:'content_format',state:'PARTIALLY_SPECIFIED',title:'內容形式部分明確',description:'已提到 short-form content，確切內容形式尚未定案。'}]:[]),
  ...(scoped.postingPartial?[{key:'counter_posting',field:'other_requirements',state:'PARTIALLY_SPECIFIED',title:'發布時間部分明確',description:'已保留約略發布期間，確切日期仍待確認。'}]:[]),
  ...(scoped.sharingPartial?[{key:'counter_sharing',field:'license_duration',state:'PARTIALLY_SPECIFIED',title:'內容授權部分明確',description:'品牌希望在自有頻道分享內容，並可能用於未來行銷，但使用平台、期限與付費使用條件尚未完整說明。'}]:[]),
  ...(present(model.proposed_amount)&&!present(model.proposed_currency)?[{key:'counter_currency',field:'proposed_currency',state:'PARTIALLY_SPECIFIED',title:'報酬幣別待確認',description:'報酬金額已提出；僅有 $ 符號無法確定幣別。'}]:[]),
  ...(scoped.revisionPartial?[{key:'counter_revision_policy',field:'other_requirements',state:'PARTIALLY_SPECIFIED',title:'修改條件部分明確',description:`一般包含 ${model.revision_limit} 輪修改；額外的事實修正範圍與次數仍可確認。`}]:[]),
  ...(scoped.websiteUnknown?[{key:'counter_website',field:'license_duration',state:'PARTIALLY_SPECIFIED',title:'Website usage 起訖待確認',description:'已提出網站使用範圍；during the campaign 尚未定義確切使用起訖。'}]:[]),
  ...(scoped.draftApproximate?[{key:'counter_draft_timing',field:'other_requirements',state:'PARTIALLY_SPECIFIED',title:'草稿時程為約略時間',description:'已保留發布前的相對時程，確切交稿時間可再確認。'}]:[]),
  ...(scoped.paidUnknown?[{key:"counter_paid_usage",field:"license_duration",title:scoped.paidFeeUnknown?"Paid advertising 授權條件未定":"Paid advertising 授權期限未定",description:scoped.paidFeeUnknown?(scoped.paidDurationUnknown?"Paid social advertising 已提出，但使用期限與額外授權費用尚未確定。":"Paid advertising 使用期限已有約定，但額外授權費用尚未確定。") :"Organic 授權已有期限，但付費廣告的使用期限仍未確定。"}]:[]),
  ...(scoped.exclusivityUnknown?[{key:"counter_exclusivity",field:"competitor_restriction",state:"PARTIALLY_SPECIFIED",title:"競品限制期間需要確認",description:/direct competitors/i.test(model.competitor_restriction||'')?"品牌要求避免直接競品合作，但競品範圍仍不明確；若僅以 campaign period 表示限制期間，亦需確認起訖。":"Campaign period 尚未定義明確起訖日期，發布截止日不等同排他期間。"}]:[]),
  ...(!present(model.revision_limit)?[{key:'counter_revision',field:'revision_limit',title:'修改次數未設定',description:/request (?:reasonable )?(?:revisions|edits)|要求修改/i.test(model.offer_raw_text||'')?'品牌提到可能要求修改，但沒有說明修改次數上限。':'邀約中未找到明確的修改次數上限。'}]:[]),
  ...(unclearPayment(model)?[{key:'counter_payment',field:'payment_terms',title:'付款期限不明',description:/campaign|完成後/i.test(model.payment_terms||'')?'品牌表示 campaign 完成後付款，但沒有說明明確付款期限。':'邀約中未找到明確付款期限。'}]:[]),
  ...(!present(model.license_duration)?[{key:'counter_usage',field:'license_duration',title:'授權期限不明',description:(model.license_media||[]).some(v=>/digital marketing/i.test(v))?'品牌希望將 Reel 用於 digital marketing，但沒有說明使用期限。':(model.license_media||[]).length?'品牌希望使用內容，但沒有說明使用期限。':'邀約中未找到明確的授權範圍與使用期限。'}]:[])
 ]
}
export function extractInvitation(text,fields){
 const demo=isDemoInvitation(text),natural=parseEnglishInvitation(text),values={offer_raw_text:text,...natural.values};let brand=natural.brand
 {
  const lines=text.split(/\r?\n/)
  for(const f of fields){
   if(['offer_raw_text','stage_value_score','status','sponsor_id'].includes(f.key)||present(values[f.key]))continue
   const line=lines.find(l=>l.trim().startsWith(f.label+'：')||l.trim().startsWith(f.label+':'));if(!line)continue
   const value=line.trim().slice(f.label.length+1).trim();if(!value)continue
   if(f.type==='number'){if(/^\d+(\.\d+)?$/.test(value))values[f.key]=Number(value)}
   else if(f.type==='date'){if(/^\d{4}-\d{2}-\d{2}$/.test(value))values[f.key]=value}
   else if(f.type==='tags')values[f.key]=value.split(/[、,，]/).map(v=>v.trim()).filter(Boolean)
   else if(f.type!=='select')values[f.key]=value
  }
  brand=brand||lines.find(l=>/^合作廠商[：:]/.test(l.trim()))?.trim().slice(5).trim()
 }
 const rows=natural.rows.length?natural.rows:[...(brand?[{label:'合作品牌',value:brand}]:[]),...Object.entries(values).filter(([k])=>k!=='offer_raw_text').map(([k,v])=>({label:fields.find(f=>f.key===k)?.label||k,value:Array.isArray(v)?v.join('、'):v}))]
 const uncertainties=uncertainTerms(values)
 {for(const g of termGroups)for(const field of missingFields(values,g)){if(!uncertainties.some(u=>u.field===field))uncertainties.push({key:field,field,title:`${fields.find(f=>f.key===field)?.label||field}待補充`,description:'邀約中未找到可確認的條件。'})}}
 return {values,brand,rows:rows.map(r=>({...r,state:r.status==='partial'?'PARTIALLY_SPECIFIED':'CONFIRMED'})),uncertainties:uncertainties.map(u=>({...u,state:u.state||(['counter_paid_usage','counter_exclusivity'].includes(u.key)?'PARTIALLY_SPECIFIED':'MISSING')})),demo}
}
// A pure merge plan makes conflict preservation independently testable.
export function planExtraction(model,extraction,sponsors=[]){
 const patch={},conflicts=[]
 for(const [key,value] of Object.entries(extraction.values)){
  if(!present(model[key]))patch[key]=value
  else if(JSON.stringify(model[key])!==JSON.stringify(value))conflicts.push(key)
 }
 const canonical=v=>String(v||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase()
 const matches=sponsors.filter(s=>canonical(s.name)===canonical(extraction.brand))
 const matched=matches.length===1?matches[0]:null
 if(!model.sponsor_id&&!present(model.brand_name)&&extraction.brand)patch.brand_name=extraction.brand
 if(extraction.brand&&model.sponsor_id&&canonical(sponsors.find(s=>s.id===model.sponsor_id)?.name)!==canonical(extraction.brand))conflicts.push('sponsor_id')
 if(!model.sponsor_id&&matched)patch.sponsor_id=matched.id
 return {patch,conflicts,newBrand:!model.sponsor_id&&!matched&&!matches.length?extraction.brand:null}
}
