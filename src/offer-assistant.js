// Prototype extraction adapter. Known demo fixture + conservative labelled-text fallback.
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
 if(group.key==='deliverables')return [...['content_format','quantity'].filter(k=>!present(model[k])),...(!present(model.delivery_date)&&!present(model.publish_date)&&!/(發布|交付|草稿|deadline|draft)/i.test(model.other_requirements||'')?['delivery_date']:[])]
 return [...group.keys.filter(k=>k!=='license_media'&&!present(model[k])),...(group.key==='payment'&&present(model.payment_terms)&&unclearPayment(model)?['payment_terms']:[])]
}
export function uncertainTerms(model){
 return [
  ...(!present(model.revision_limit)?[{key:'counter_revision',field:'revision_limit',title:'修改次數未設定',description:/request revisions|要求修改/i.test(model.offer_raw_text||'')?'品牌提到可能要求修改，但沒有說明修改次數上限。':'邀約中未找到明確的修改次數上限。'}]:[]),
  ...(unclearPayment(model)?[{key:'counter_payment',field:'payment_terms',title:'付款期限不明',description:/campaign|完成後/i.test(model.payment_terms||'')?'品牌表示 campaign 完成後付款，但沒有說明明確付款期限。':'邀約中未找到明確付款期限。'}]:[]),
  ...(!present(model.license_duration)?[{key:'counter_usage',field:'license_duration',title:'授權期限不明',description:(model.license_media||[]).some(v=>/digital marketing/i.test(v))?'品牌希望將 Reel 用於 digital marketing，但沒有說明使用期限。':(model.license_media||[]).length?'品牌希望使用內容，但沒有說明使用期限。':'邀約中未找到明確的授權範圍與使用期限。'}]:[])
 ]
}
export function extractInvitation(text,fields){
 const demo=isDemoInvitation(text),values={offer_raw_text:text};let brand
 if(demo){
  brand='LumaSkin'
  Object.assign(values,{product_name:'Daily Barrier Sunscreen',platform:'Instagram',content_format:'1 Instagram Reel (30–60 秒) + 2 Instagram Stories',quantity:3,proposed_amount:650,proposed_currency:'USD',expected_benefit:'約 USD $80 的免費產品',other_requirements:'發布期間：October 5–10, 2026\nDraft deadline：發布前至少 5 天\n所有內容需清楚展示產品並標註品牌。',license_media:['LumaSkin 社群頻道轉發','Reel 用於 digital marketing'],competitor_restriction:'Sponsored content 不得出現競爭保養品牌',payment_terms:'Campaign 完成後付款（付款期限與方式待確認）'})
 }else{
  const lines=text.split(/\r?\n/)
  for(const f of fields){
   if(['offer_raw_text','stage_value_score','status','sponsor_id'].includes(f.key))continue
   const line=lines.find(l=>l.trim().startsWith(f.label+'：')||l.trim().startsWith(f.label+':'));if(!line)continue
   const value=line.trim().slice(f.label.length+1).trim();if(!value)continue
   if(f.type==='number'){if(/^\d+(\.\d+)?$/.test(value))values[f.key]=Number(value)}
   else if(f.type==='date'){if(/^\d{4}-\d{2}-\d{2}$/.test(value))values[f.key]=value}
   else if(f.type==='tags')values[f.key]=value.split(/[、,，]/).map(v=>v.trim()).filter(Boolean)
   else if(f.type!=='select')values[f.key]=value
  }
  brand=lines.find(l=>/^合作廠商[：:]/.test(l.trim()))?.trim().slice(5).trim()
 }
 const rows=demo?[
  {label:'合作品牌',value:brand},{label:'產品名稱',value:values.product_name},{label:'平台',value:'Instagram'},
  {label:'交付內容',value:'1 Instagram Reel (30–60 秒)\n2 Instagram Stories'},
  {label:'報酬',value:'USD $650'},{label:'額外效益',value:values.expected_benefit},
  {label:'發布日期',value:'October 5–10, 2026'},{label:'Draft deadline',value:'發布前至少 5 天'},
  {label:'競品限制',value:values.competitor_restriction}
 ]:[...(brand?[{label:'合作品牌',value:brand}]:[]),...Object.entries(values).filter(([k])=>k!=='offer_raw_text').map(([k,v])=>({label:fields.find(f=>f.key===k)?.label||k,value:Array.isArray(v)?v.join('、'):v}))]
 const uncertainties=uncertainTerms(values)
 if(!demo){for(const g of termGroups)for(const field of missingFields(values,g)){if(!uncertainties.some(u=>u.field===field))uncertainties.push({key:field,field,title:`${fields.find(f=>f.key===field)?.label||field}待補充`,description:'邀約中未找到可確認的條件。'})}}
 return {values,brand,rows,uncertainties,demo}
}
// A pure merge plan makes conflict preservation independently testable.
export function planExtraction(model,extraction,sponsors=[]){
 const patch={},conflicts=[]
 for(const [key,value] of Object.entries(extraction.values)){
  if(!present(model[key]))patch[key]=value
  else if(JSON.stringify(model[key])!==JSON.stringify(value))conflicts.push(key)
 }
 const matched=sponsors.find(s=>s.name===extraction.brand)
 if(extraction.brand&&model.sponsor_id&&sponsors.find(s=>s.id===model.sponsor_id)?.name!==extraction.brand)conflicts.push('sponsor_id')
 if(!model.sponsor_id&&matched)patch.sponsor_id=matched.id
 return {patch,conflicts,newBrand:!model.sponsor_id&&!matched?extraction.brand:null}
}
