import {normalizeOffer,hasValue,finiteNumber} from './normalized-offer.js'
import {generateOfferRisks,riskStates} from './offer-risk-engine.js'
export const demoCreatorContext=Object.freeze({account_stage:'growth',goals:'增加曝光、建立品牌合作',current_audience:'18–24 歲台灣女性',time_budget:'5 小時'})
export function creatorContext(context={}){return Object.values(context||{}).some(hasValue)?context:demoCreatorContext}
const clamp=v=>Math.max(0,Math.min(10,v))
const topics=[/保養|美妝|beauty|skincare|sunscreen/i,/旅遊|旅行|travel|luggage/i,/科技|攝影|technology|camera|lighting/i,/生活|日常|lifestyle|portable fan|personal cooling/i,/飲食|食品|飲料|food|coffee|hydration/i]
function workload(offer){
 const format=offer.deliverables.format||''
 const entries=[...format.matchAll(/(\d+)\s+([^+\n]+)/g)].filter(m=>/reel|video|story|stories|short|影音|影片/i.test(m[2]))
 if(entries.length)return entries.reduce((sum,m)=>sum+Number(m[1])*(/stor/i.test(m[2])?.25:2),0)+Math.min(offer.revisions.limit??1,4)*.25
 return offer.deliverables.quantity===null?null:offer.deliverables.quantity*1.5
}
// Compatibility boundary accepts saved form DTOs, but the engine itself only uses normalized state.
export function evaluateOffer(input,context={},configured=[],choices={},options={}){
 const offer=normalizeOffer(input,options.sponsors||[]),profile=creatorContext(context),riskReport=generateOfferRisks(offer,configured)
 const product=[offer.terms.product_name,offer.terms.product_type,...(offer.terms.category_tags||[])].filter(Boolean).join(' ')
 const audience=[profile.content_type,profile.current_audience,profile.target_audience,profile.goals].filter(Boolean).join(' ')
 const productTopics=topics.filter(re=>re.test(product)),audienceTopics=topics.filter(re=>re.test(audience))
 const matched=productTopics.some(re=>re.test(audience)),mismatch=productTopics.length>0&&audienceTopics.length>0&&!matched
 const fit=matched?8.5:mismatch?4:6.5
 const goals=String(profile.goals||''),growthGoal=/曝光|合作|成長|exposure|growth|partnership/i.test(goals),incomeGoal=/收入|收益|獲利|income|earn/i.test(goals)
 const stage=clamp(({growth:7.2,cold_start:7.5,mature:6.5}[profile.account_stage]??6)+(growthGoal?1:0)+(matched?.5:0)-(mismatch?1:0))
 const estimatedHours=workload(offer),weeklyHours=finiteNumber(profile.time_budget?.toString().match(/\d+(?:\.\d+)?/)?.[0])
 const deadline=offer.timing.draftDate||offer.timing.postingDate
 const asOf=options.asOf||new Date().toISOString().slice(0,10)
 const days=deadline?(Date.parse(deadline)-Date.parse(asOf))/86400000:null
 const weeks=days!==null&&Number.isFinite(days)?Math.max(1/7,days/7):1
 const capacity=weeklyHours===null?null:weeklyHours*weeks
 const loadRatio=estimatedHours!==null&&capacity!==null?estimatedHours/Math.max(.1,capacity):null
 const loadScore=loadRatio===null?null:clamp(9-Math.max(0,loadRatio-.6)*4)
 const rule=(options.rules||[]).find(r=>r.content_format===offer.deliverables.format&&r.currency===offer.compensation.currency)
 const target=finiteNumber(rule?.target_price),fee=offer.compensation.amount
 const ratio=target>0&&fee!==null?fee/target:null
 const valueScore=fee===null||!offer.compensation.currency?null:ratio!==null?clamp(ratio*7):fee===0?2:6.5
 const cost=typeof profile.production_cost==='number'&&profile.currency===offer.compensation.currency?finiteNumber(profile.production_cost):null
 const loss=cost!==null&&fee!==null&&fee<cost
 const high=riskReport.active.filter(r=>r.state===riskStates.high)
 const material=riskReport.active.filter(r=>r.material)
 const blockedTags=(options.preferences?.blacklist_category_tags||[]).filter(t=>(offer.terms.category_tags||[]).includes(t))
 const lowEconomics=ratio!==null&&ratio<.35
 const reject=blockedTags.length>0||loss||(lowEconomics&&(mismatch||high.length>0))||(loadRatio!==null&&loadRatio>3&&mismatch)
 const uncertainCore=riskReport.blockers.length>0||!offer.deliverables.platform||offer.payment.status!=='CONFIRMED'||!hasValue(offer.exclusivity.text)||!hasValue(offer.timing.description||deadline)
 const wholeValue=(fit+stage+(valueScore??5)+(loadScore??6))/4
 const needsNegotiation=material.length>0||uncertainCore||wholeValue<6||ratio!==null&&ratio<.8||loadRatio!==null&&loadRatio>1.3||incomeGoal&&valueScore!==null&&valueScore<5
 const code=reject?'REJECT':needsNegotiation?'NEGOTIATE':'ACCEPT'
 const positives=[],holds=[]
 positives.push(matched?'產品／品類與你目前的內容及受眾方向相符。':mismatch?'這次產品品類與目前創作方向不同，需確認轉換價值。':'目前沒有足夠品類證據判定高度契合；以中性契合度評估。')
 positives.push(`以${{growth:'成長期',cold_start:'冷啟動',mature:'成熟期'}[profile.account_stage]||'目前階段'}與「${goals||'尚未設定目標'}」衡量${growthGoal?'，合作曝光有助累積品牌案例':'，需留意本次合作的實際回報'}。`)
 if(offer.payment.status==='CONFIRMED')positives.push('付款時點已明訂，可據此安排現金流。')
 if(offer.usage.organic.finite)positives.push(`Organic 使用限於 ${offer.usage.organic.duration}，未視為永久授權。`)
 if(loss)holds.push('提案報酬低於你以相同幣別提供的製作成本。')
 if(blockedTags.length)holds.push(`命中你的不合作品類：${blockedTags.join('、')}。`)
 if(ratio!==null&&ratio<.8)holds.push(`提案為你同格式／幣別基準價的 ${(ratio*100).toFixed(0)}%。`)
 if(mismatch)holds.push('產品／品類與已填寫的創作方向存在落差。')
 if(loadRatio!==null&&loadRatio>1)holds.push(`估計 ${estimatedHours.toFixed(1)} 小時工作量，高於目前時程可投入時間 ${capacity.toFixed(1)} 小時。`)
 holds.push(...material.map(r=>r.title),...riskReport.blockers.map(r=>r.title))
 const negotiations=riskReport.active.filter(r=>r.ask).sort((a,b)=>(a.priority??6)-(b.priority??6)).map((r,i)=>({priority:i+1,key:r.key,what:r.what,why:r.why,ask:r.ask,optional:!r.material}))
 if(loadRatio!==null&&loadRatio>1.3)negotiations.push({priority:negotiations.length+1,key:'workload',what:'工作量與交付期限',why:`預估工時超過每週可投入時間 ${weeklyHours} 小時所能支持的排程。`,ask:'減少交付數量或延長交付期限。',optional:false})
 if(ratio!==null&&ratio<.8)negotiations.push({priority:negotiations.length+1,key:'compensation',what:'提案金額',why:'提案低於你的同格式基準價。',ask:`以 ${target} ${offer.compensation.currency} 為協商參考，額外授權另外報價。`,optional:false})
 const rightsScore=high.length?2:material.length?5:8.5
 const reasons=[{kind:mismatch?'attention':'positive',text:positives[0]},{kind:'positive',text:positives[1]},
  {kind:loadRatio!==null&&loadRatio>1?'attention':'positive',text:estimatedHours===null?'交付資料不足，尚無法估計工作量。':`依內容形式粗估 ${estimatedHours.toFixed(1)} 小時；每週可投入時間 ${weeklyHours??'未設定'} 小時${deadline?'，草稿／發布期限 '+deadline:''}。`},
  {kind:holds.length?'attention':'positive',text:holds.length?holds.slice(0,3).join('；'):'核心商業條件已清楚；剩餘的輕微確認事項不阻止接受建議。'}]
 const nextStep=code==='NEGOTIATE'?'先向品牌確認下列重要條件，再更新邀約重新評估。':code==='REJECT'?'說明目前不合適的原因；只有核心條件改善後再考慮。':'確認最終書面條件後，可前往保存接受決定。'
 const benchmarkExplanation=ratio===null?'尚無同格式、同幣別的個人基準價；報酬分數採中性估值。':'報酬使用你的個人基準價比較。'
 const explanation=`${benchmarkExplanation}工時為規則估算，不是品牌保證。`
 // Presentation metadata keeps system phrases translatable while user goals remain raw.
 const presentation=[
  {source:explanation,key:'{0}工時為規則估算，不是品牌保證。',args:[{key:benchmarkExplanation}]},
  {source:positives[1],key:'以{0}與「{1}」衡量{2}。',args:[{key:({growth:'成長期',cold_start:'冷啟動',mature:'成熟期'}[profile.account_stage]||'目前階段')},goals?(profile===demoCreatorContext?{key:goals}:goals):{key:'尚未設定目標'},{key:growthGoal?'，合作曝光有助累積品牌案例':'，需留意本次合作的實際回報'}]},
  ...(estimatedHours===null?[]:[{source:reasons[2].text,key:'依內容形式粗估 {0} 小時；每週可投入時間 {1} 小時{2}。',args:[estimatedHours.toFixed(1),weeklyHours??{key:'未設定'},deadline?{key:'，草稿／發布期限 {0}',args:[deadline]}:'']}]),
  ...(holds.length?[{source:reasons[3].text,parts:holds.slice(0,3).map(key=>({key})),join:'; '}]:[])
 ]
 return {
  code,recommendation:{ACCEPT:'接受',NEGOTIATE:'談判',REJECT:'拒絕'}[code],creatorContext:{...profile},riskReport,
  dimensions:{fit,stage,compensation:valueScore,workload:loadScore,rights:rightsScore},
  metrics:[['品牌契合度',`${fit.toFixed(1)} / 10`],['階段效益',`${stage.toFixed(1)} / 10`],['工作量合理性',loadScore===null?'資料不足':`${loadScore.toFixed(1)} / 10`],['報酬吸引力',valueScore===null?'資料不足':`${valueScore.toFixed(1)} / 10`],['風險程度',high.length?'高':material.length||uncertainCore?'中等':'低']],
  explanation,presentation,
  reasons,positiveFactors:positives.filter((_,i)=>i!==0||matched),holdingFactors:holds,nextStep,negotiationItems:negotiations,
  priorities:negotiations.map(n=>`${n.what}：${n.ask}`),evidence:{estimatedHours,weeklyHours,deadline,asOf,benchmark:rule?.id||null,historyUsed:false}
 }
}
