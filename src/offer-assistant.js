// Local prototype adapter. Replace these functions with authenticated extraction/evaluation APIs.
// Only explicitly labelled terms are parsed; missing terms are never invented.
export const sampleInvitation = `合作廠商：範例生活品牌
產品名稱：日常保養組
平台：Instagram
內容形式：Reels
交付數量：1
品牌提案金額：18000
提案幣別：TWD
授權期限：永久授權
競品限制：合作期間不得推薦同類產品
付款時點與條件：發布後付款`

export function extractInvitation(text, fields) {
 const result = {offer_raw_text:text}, lines=text.split(/\r?\n/)
 for(const f of fields){
  if(['offer_raw_text','stage_value_score','status','sponsor_id'].includes(f.key))continue
  const line=lines.find(line=>line.trim().startsWith(f.label+'：')||line.trim().startsWith(f.label+':'))
  if(!line)continue
  const value=line.trim().slice(f.label.length+1).trim()
  if(!value)continue
  if(f.type==='number'){if(/^\d+(\.\d+)?$/.test(value))result[f.key]=Number(value)}
  else if(f.type==='date'){if(/^\d{4}-\d{2}-\d{2}$/.test(value))result[f.key]=value}
  else if(f.type==='tags')result[f.key]=value.split(/[、,，]/).map(v=>v.trim()).filter(Boolean)
  else if(f.type!=='select')result[f.key]=value
 }
 const brand=lines.find(l=>/^合作廠商[：:]/.test(l.trim()))?.trim().slice(5).trim()
 return {values:result,brand}
}
export const termGroups=[
 {key:'deliverables',label:'交付內容與數量',keys:['content_format','quantity','delivery_date'],missing:'需補充內容、數量或交付日期'},
 {key:'payment',label:'報酬與付款條件',keys:['proposed_amount','proposed_currency','payment_terms'],missing:'需補充報酬或付款條件'},
 {key:'rights',label:'授權與內容限制',keys:['license_duration','revision_limit','competitor_restriction'],missing:'需補充授權、修改次數或排他條款'}
]
export const present=v=>v!==null&&v!==undefined&&v!==''&&(!Array.isArray(v)||v.length>0)
export const unclearPayment=m=>!/(\d+\s*(天|日|days)|\d{4}[-/]\d{1,2}[-/]\d{1,2}|預付|月結)/i.test(m.payment_terms||'')
export function evaluateOffer(model,context={},risks=[]) {
 const permanent=/永久|perpetual|forever/i.test(model.license_duration||'')
 const unresolved=risks.some(r=>r.enabled&&!['clear','issue'].includes(model.risk_checks?.[r.key]))||termGroups.some(g=>g.keys.some(k=>!present(model[k]))||model.condition_checks?.[g.key]!=='confirmed')
 const issue=permanent||!present(model.revision_limit)||unclearPayment(model)||Object.values(model.risk_checks||{}).includes('issue')
 return {
  recommendation:issue||unresolved?'談判':'接受',
  metrics:[['品牌契合度','待 AI 分析'],['階段效益','8.2 / 10'],['工作量合理性',present(model.quantity)?'需核對製作工時':'資料不足'],['報酬吸引力','需對照個人基準價'],['風險程度',permanent?'高':issue||unresolved?'需釐清':'低（示範）']],
  explanation:context.account_stage==='growth'?'示範說明：成長期可優先考量品牌曝光與目標受眾；實際契合度仍需分析 Brief 與創作者情境。':'示範說明：階段效益由系統結合帳號階段、目標與受眾產生；8.2 為介面展示分數。',
  reasons:[...(permanent?['永久授權風險偏高，建議將授權改為 90 天。']:[]),...(!present(model.revision_limit)?['建議明訂修改次數，避免額外工作量。']:[]),...(unclearPayment(model)?['請品牌補充付款期限與方式。']:[]),...(unresolved?['仍有缺漏或未確認條件，先補齊再決定。']:['條件已確認，可進一步核對品牌與受眾契合度。'])]
 }
}
