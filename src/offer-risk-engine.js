import {uncertainTerms} from './offer-assistant.js'
import {hasValue} from './normalized-offer.js'
export const riskStates=Object.freeze({safe:'CONFIRMED_SAFE',clarify:'CLARIFICATION_NEEDED',negotiate:'NEGOTIATION_POINT',high:'HIGH_RISK',unknown:'UNKNOWN'})
const guidance={
 counter_paid_usage:{priority:1,what:'paid advertising 授權條件',why:'付費媒體創造超出 organic reposting 的商業價值。',ask:'列明平台／投放範圍、明確使用期限，以及額外 licensing fee。'},
 counter_website:{priority:2,what:'Website usage 使用期間',why:'「during the campaign」沒有定義明確的使用起訖。',ask:'約定網站片段的開始／結束日期或有限天數，並於到期後下架。'},
 counter_revision_policy:{priority:3,what:'額外修改例外',why:'有限的事實修正例外不等於可追加創意製作。',ask:'額外修改僅限 factual/product-claim corrections，不含新的 creative direction。',material:false},
 counter_revision:{priority:4,what:'修改次數',why:'未確認上限使製作工時難以估計。',ask:'將標準修改限制為最多 2 次，額外創意修改另行報價。'},
 counter_usage:{priority:2,what:'內容授權範圍與期限',why:'未寫期限不等於永久授權，但仍無法確認授權成本。',ask:'約定例如 90 天的有限使用期、媒體及地區。'},
 counter_payment:{priority:3,what:'付款期限',why:'明確付款時點讓你能安排現金流。',ask:'約定 Net 30 或明確天數，並指定從發票／驗收等哪個事件起算。'},
 counter_exclusivity:{priority:4,what:'競品限制',why:'範圍或期間不明會影響其他合作機會。',ask:'列出競品／品類及限制開始與結束日期。'},
 counter_currency:{priority:1,what:'報酬幣別',why:'只有金額無法比較報酬。',ask:'確認提案幣別及是否另含稅費。'},
 counter_platform:{priority:4,what:'合作平台',why:'尚未定案的平台會改變工作量。',ask:'列明確定的平台，其餘平台另外報價。'},
 counter_format:{priority:4,what:'交付格式與數量',why:'工作量需以實際製作項目計算。',ask:'明訂各平台的格式、長度與數量。'},
 counter_posting:{priority:4,what:'發布日期',why:'約略時間不足以安排製作。',ask:'把約略期間改為確認的發布窗口。'},
 counter_draft_timing:{priority:5,what:'草稿交付日',why:'相對／約略時程需與發布日配合。',ask:'確認草稿日期與品牌回饋截止日。',material:false},
 counter_sharing:{priority:2,what:'自有頻道及未來行銷使用',why:'未來行銷的範圍與商業價值仍不明確。',ask:'約定分享範圍與期限；其他行銷另行確認授權與報酬。'}
}
function item(key,state,title,description,field,extra={}){
 return {key,state,title,description,field,material:state!==riskStates.safe,severity:state===riskStates.high?'high':state===riskStates.negotiate?'warning':'info',level:{CONFIRMED_SAFE:'已確認',CLARIFICATION_NEEDED:'需釐清',NEGOTIATION_POINT:'建議協商',HIGH_RISK:'高風險',UNKNOWN:'資訊不足'}[state],...guidance[key],...extra}
}
export function generateOfferRisks(offer,configured=[]){
 if(offer.kind!=='normalized-offer')throw new TypeError('Risk engine requires a normalized offer')
 // Only normalized editable terms are inspected. Never read offer_raw_text or extraction snapshots.
 const items=uncertainTerms(offer.terms).filter(u=>!(u.key==='counter_paid_usage'&&offer.usage.paid.status==='CONFIRMED')&&!(u.key==='counter_website'&&offer.usage.website.status==='CONFIRMED')).map(u=>item(u.key,u.state==='PARTIALLY_SPECIFIED'||['counter_paid_usage','counter_website','counter_exclusivity'].includes(u.key)?riskStates.clarify:riskStates.unknown,u.key==='counter_revision'?'修改次數上限未確認':u.title,u.description,u.field))
 if(offer.usage.organic.exists&&offer.usage.organic.status==='PARTIALLY_SPECIFIED'&&!items.some(r=>['counter_usage','counter_sharing'].includes(r.key)))items.push(item('counter_usage',riskStates.clarify,'內容授權期限待確認','已知使用範圍，但尚無明確有限期限。','license_duration'))
 if(offer.usage.paid.exists&&offer.usage.paid.status==='PARTIALLY_SPECIFIED'&&!items.some(r=>['counter_paid_usage','counter_usage'].includes(r.key)))items.push(item('counter_paid_usage',riskStates.clarify,'Paid advertising 授權條件未定','需要確認使用期限及額外授權費用。','license_duration'))
 if(offer.revisions.limit!==null)items.push(item('revision_safe',riskStates.safe,'修改上限已確認',`${offer.revisions.limit} 輪標準修改`,'revision_limit'))
 else if(offer.revisions.unlimited){const i=items.findIndex(r=>r.key==='counter_revision');if(i>=0)items.splice(i,1);items.push(item('counter_revision',riskStates.high,'明確要求無限修改','條件明訂 unlimited revisions，需重新協商上限。','other_requirements'))}
 if(offer.payment.status==='CONFIRMED')items.push(item('payment_safe',riskStates.safe,'付款期限已確認',offer.payment.text,'payment_terms'))
 if(offer.usage.organic.status==='CONFIRMED'&&!offer.usage.organic.perpetual)items.push(item('organic_safe',riskStates.safe,'Organic 授權已確認',offer.usage.organic.duration,'license_duration'))
 const perpetual=Object.values(offer.usage).some(u=>u.perpetual&&u.authorized!=='not_authorized')
 if(perpetual)items.push(item('counter_perpetual',riskStates.high,'永久授權','條款明確要求永久或不設時間限制的內容使用。','license_duration',{priority:1,what:'永久授權',why:'無期限使用會影響未來內容控制與合作。',ask:'改為例如 90 天的有限授權，並就延長或付費投放另行報價。'}))
 for(const r of configured.filter(r=>r.enabled)){
  // Generic configured checklist labels are not evidence that the corresponding risk exists.
  const label=`${r.key} ${r.label}`
  if(/永久|perpetual|無限|無上限|unlimited|付款|payment/i.test(label))continue
  const response=offer.riskResponses[r.key]
  items.push(item(r.key,response==='clear'?riskStates.safe:response==='issue'||offer.riskFlags.includes(r.key)?riskStates.negotiate:riskStates.unknown,r.label,response==='issue'?'你已確認此條件需要協商。':'個人檢查項目尚無足夠判斷依據。',null,{priority:6,what:r.label,why:'這是你設定的個人合作條件。',ask:'確認具體條款並記錄可接受的調整。'}))
 }
 const coreMissing=[['quantity',offer.deliverables.quantity,'交付數量'],['content_format',offer.deliverables.format,'內容形式'],['proposed_amount',offer.compensation.amount,'報酬金額']]
 const blockers=coreMissing.filter(([,v])=>!hasValue(v)).map(([field,,label])=>({key:field,state:riskStates.unknown,material:true,title:`${label}待補充`}))
 return {items,active:items.filter(r=>r.state!==riskStates.safe),blockers}
}
