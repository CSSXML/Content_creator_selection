// Context-sensitive prototype evaluation. No generated values are written into deal scores.
import {present,isDemoInvitation,uncertainTerms,permanentUsage,termGroups,missingFields} from './offer-assistant.js'
export const demoCreatorContext=Object.freeze({account_stage:'growth',goals:'增加曝光、建立品牌合作',current_audience:'18–24 歲台灣女性',time_budget:'5 小時'})
export function creatorContext(context={}){
 const hasContext=Object.values(context||{}).some(present)
 return hasContext?context:demoCreatorContext
}
export function evaluateOffer(model,context={},risks=[],choices={}){
 const profile=creatorContext(context),demo=isDemoInvitation(model.offer_raw_text)
 const uncertainties=uncertainTerms(model),permanent=permanentUsage(model)
 const custom=risks.filter(r=>r.enabled),customUnknown=custom.some(r=>!['clear','issue'].includes(model.risk_checks?.[r.key]))
 const issues=Object.entries(model.risk_checks||{}).filter(([,v])=>v==='issue')
 const incomplete=termGroups.some(g=>missingFields(model,g).length)
 const hours=Number.parseFloat(profile.time_budget),quantity=Number(model.quantity)||0
 const overloaded=Number.isFinite(hours)&&hours>0&&quantity>hours*2
 const stage={growth:8.2,cold_start:8.7,mature:6.4}[profile.account_stage]??7.0
 const fit=demo&&/女性|保養|美妝/.test([profile.current_audience,profile.target_audience,profile.goals].join(' '))?8.8:6.8
 const negotiate=uncertainties.length||permanent||issues.length||incomplete||customUnknown
 const reject=overloaded&&permanent&&choices.counter_perpetual==='希望重新談判'
 const priorities=[
  ...(uncertainties.some(u=>u.key==='counter_platform')?['確認實際合作平台，將尚未定案的平台另列選項。']:[]),
  ...(uncertainties.some(u=>u.key==='counter_format')?['明訂短影音形式與交付數量。']:[]),
  ...(uncertainties.some(u=>u.key==='counter_posting')?['把約略發布期間改成雙方確認的日期。']:[]),
  ...(uncertainties.some(u=>u.key==='counter_sharing')?['列明自有頻道分享範圍、期限及未來行銷另行議價條件。']:[]),
  ...(uncertainties.some(u=>u.key==='counter_currency')?['確認報酬使用的幣別。']:[]),
  ...(uncertainties.some(u=>u.key==='counter_revision_policy')?['確認額外事實修正的適用範圍與次數。']:[]),
  ...(uncertainties.some(u=>u.key==='counter_website')?['確認網站片段的使用起訖與範圍。']:[]),
  ...(uncertainties.some(u=>u.key==='counter_draft_timing')?['依發布時間確認確切草稿交付日。']:[]),
  ...(!present(model.license_duration)||permanent?['將內容授權限制為 90 天，並列明使用媒體。']:[]),
  ...(uncertainties.some(u=>u.key==='counter_paid_usage')?['明訂 paid advertising 的授權期限與費用，與 organic 授權分開。']:[]),
  ...(uncertainties.some(u=>u.key==='counter_exclusivity')?['確認競品限制的開始與結束日期。']:[]),
  ...(!present(model.revision_limit)?['將修改次數限制為最多 2 次。']:[]),
  ...(uncertainties.some(u=>u.key==='counter_payment')?['確認 Net 30 或其他明確付款期限，並約定付款方式。']:[]),
  ...(overloaded?['減少交付數量或延長時程，以符合每週可投入時間。']:[])
 ]
 return {
  recommendation:reject?'拒絕':negotiate||overloaded?'談判':'接受',
  metrics:[['品牌契合度',`${fit.toFixed(1)} / 10`],['階段效益',`${stage.toFixed(1)} / 10`],['工作量合理性',present(model.quantity)?`${overloaded?'4.5':'7.5'} / 10`:'待補交付數量'],['報酬吸引力',present(model.proposed_amount)&&present(model.proposed_currency)?`${model.proposed_amount>0?'7.8':'3.0'} / 10`:'待補報酬'],['風險程度',permanent||issues.length?'高':negotiate?'中等':'低']],
  explanation:profile.account_stage==='growth'&&fit>8?'你目前處於成長期，這次合作的品牌曝光與目標受眾高度符合你的成長方向。':`依你目前的${{cold_start:'冷啟動',growth:'成長期',mature:'成熟期'}[profile.account_stage]||'帳號'}階段，優先衡量這次合作能否推進「${profile.goals||'目前目標'}」，並符合可投入的時間。`,
  reasons:[
   {kind:'positive',text:fit>8?'品牌與目前受眾高度匹配。':'品牌與目前目標仍有進一步確認契合度的空間。'},
   ...(present(model.proposed_amount)&&present(model.quantity)?[{kind:overloaded?'attention':'positive',text:overloaded?'交付數量可能超過目前可投入時間。':model.proposed_amount>0?'報酬與工作量大致合理。':'此次沒有現金報酬，需確認其他效益。'}]:[]),
   ...uncertainties.map(u=>({kind:'attention',text:u.key==='counter_usage'?'Digital marketing usage 沒有授權期限。':u.title+'。'})),
   ...(permanent?[{kind:'attention',text:'永久授權會長期影響內容控制與未來合作。'}]:[]),
   ...(customUnknown?[{kind:'attention',text:'個人風險項目仍有待確認條件。'}]:[]),
   ...(issues.length?[{kind:'attention',text:'你已確認有風險的條件，建議一併納入協商。'}]:[])
  ],priorities
 }
}
