export const reviewConditions = [
 ['deliverables','交付內容與數量'],['payment','報酬與付款條件'],['rights','授權與內容限制']
]
export function reviewGaps(deal, riskItems=[]) {
 const gaps=reviewConditions.filter(([key])=>deal.condition_checks?.[key]!=='confirmed').map(([,label])=>label)
 if((deal.final_amount??deal.proposed_amount)==null || !(deal.final_amount!=null?deal.final_currency:deal.proposed_currency))gaps.push('金額與幣別')
 if(!deal.content_format || deal.quantity==null)gaps.push('內容形式與數量')
 if(!deal.payment_terms?.trim())gaps.push('付款條件')
 if(riskItems.some(r=>r.enabled && !['clear','issue'].includes(deal.risk_checks?.[r.key])))gaps.push('風險項目')
 return gaps
}
export function relatedDeals(current,deals,sponsors=[]) {
 const tags=d=>new Set([...(d.category_tags||[]),...(sponsors.find(s=>s.id===d.sponsor_id)?.tags||[])])
 const currentTags=tags(current)
 return deals.filter(d=>d.id!==current.id && d.status!=='negotiating').map(d=>{
  const reasons=[]
  if(d.sponsor_id && d.sponsor_id===current.sponsor_id)reasons.push('同品牌')
  if([...tags(d)].some(t=>currentTags.has(t)))reasons.push('同品類')
  if(d.content_format && d.content_format===current.content_format)reasons.push('同內容形式')
  if(d.platform && d.platform===current.platform)reasons.push('同平台')
  if(d.quantity>0 && d.quantity===current.quantity)reasons.push('同交付數量')
  return {...d,matchReasons:reasons}
 }).sort((a,b)=>referenceRank(b)-referenceRank(a)||(b.collab_date||b.created_at||'').localeCompare(a.collab_date||a.created_at||''))
}
function referenceRank(d){const weights={'同內容形式':8,'同平台':4,'同交付數量':4,'同品牌':3,'同品類':2};return d.matchReasons.reduce((n,r)=>n+weights[r],0)}
export function workStatus(deal,outcomes=[],decisions=[]) {
 if(deal.status==='declined')return {label:'已婉拒',priority:4}
 if(deal.status==='collaborated')return outcomes.find(o=>o.deal_id===deal.id)?.review_completed?{label:'已回顧',priority:3}:{label:'待回顧',priority:2}
 if(deal.score?.review_gaps?.length)return {label:'待確認條件',priority:0}
 const latest=decisions.filter(d=>d.deal_id===deal.id).sort((a,b)=>b.created_at.localeCompare(a.created_at))[0]
 return latest?.direction==='accept'?{label:'待完成合作',priority:1}:{label:'待處理邀約',priority:1}
}
