<script setup>
import {startPitchDemo,savePitchOffer,isPitchDemo} from '../pitch-demo.js'
import DealCommunityContext from '../components/DealCommunityContext.vue'
import {t as _t} from '../localization.js'
import {ref,computed,nextTick} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {store,run,save,api,refresh,statusLabels} from '../store.js'
import Fields from '../components/Fields.vue'
import EventOpportunity from '../components/EventOpportunity.vue'
import CreativeOutcome from '../components/CreativeOutcome.vue'
import {emptyCreativeReview} from '../../shared/opportunities.js'
import Photos from '../components/Photos.vue'
import HistoryComparison from '../components/HistoryComparison.vue'
import {comparisonDraft} from '../../shared/comparison.js'
import OfferAssistant from '../components/OfferAssistant.vue'
import '../offer-assistant.css'
import {normalizeOffer,decisionFieldKeys,historyFieldKeys} from '../normalized-offer.js'
import {caseFields,baseFields,clean} from '../fields.js'
import {labels,scoreDeals} from '../../shared/scoring.js'
import {resources} from '../../shared/validation.js'
import {relatedDeals} from '../../shared/review.js'
const route=useRoute(),router=useRouter(),id=route.params.id
const existing=computed(()=>store.data?.deals.find(d=>d.id===id))
// API/form data is JSON; strip nested Vue proxies as well as the outer object.
const clone=v=>JSON.parse(JSON.stringify(v))
const model=ref(existing.value?clone(existing.value):{sponsor_id:route.query.sponsor||null,status:'negotiating',category_tags:[],license_media:[],risk_flags:[],stage_value_score:null})
model.value.participation_goals ||= [];model.value.creative_plan ||= '';model.value.planned_hours ??= null;
if(typeof route.query.event==='string')model.value.event_post_id=route.query.event
model.value.condition_checks ||= {};model.value.risk_checks ||= {}
const normalized=computed(()=>normalizeOffer(model.value,store.data.sponsors))
const decision=ref({id:crypto.randomUUID(),direction:'negotiate',reasoning:'',reply_draft:''})
const previousOutcome=computed(()=>store.data.deal_outcomes.find(o=>o.deal_id===id))
const outcome=ref({creative_review:{...emptyCreativeReview(),...clone(previousOutcome.value?.creative_review||{})},final_conditions:{summary:previousOutcome.value?.final_conditions?.summary||''},actual_hours:previousOutcome.value?.actual_hours??null,publish_result:previousOutcome.value?.publish_result||'',benefit_status:previousOutcome.value?.benefit_status||'unknown',reflection:previousOutcome.value?.reflection||'',next_adjustment:previousOutcome.value?.next_adjustment||'',review_completed:previousOutcome.value?.review_completed||false,performance_metrics:clone(previousOutcome.value?.performance_metrics||[])})
const decisions=computed(()=>store.data.deal_decisions.filter(d=>d.deal_id===id).sort((a,b)=>b.created_at.localeCompare(a.created_at)))
const selected=ref({}),search=ref(''),showAll=ref(false)
const candidates=computed(()=>relatedDeals(existing.value||model.value,store.data.deals,store.data.sponsors).filter(d=>(showAll.value||search.value||d.matchReasons.length||Object.hasOwn(selected.value,d.id))&&[brand(d),d.product_name,d.content_format].join(' ').toLowerCase().includes(search.value.toLowerCase())))
const risks=computed(()=>store.data.preferences?.risk_check_items ?? store.data.system_rules.risk_check_items)
const fields=computed(()=>[{key:'sponsor_id',label:'合作廠商',type:'select',required:true,options:store.data.sponsors.map(s=>({label:s.name,value:s.id}))},{key:'status',label:'合作狀態',type:'select',required:true,options:Object.entries(statusLabels).map(([value,label])=>({value,label}))},...caseFields.map(f=>f.key==='other_requirements'?{...f,label:'Deadline / 時程與其他要求'}:f)])
const firstKeys=['sponsor_id','status','product_name','platform','content_format','quantity','proposed_amount','proposed_currency','offer_raw_text','expected_benefit','delivery_date','publish_date','license_duration','license_region','license_media','revision_limit','competitor_restriction','payment_terms','other_requirements','product_type','category_tags','ad_usage','cancellation_terms']
const basics=computed(()=>fields.value.filter(f=>firstKeys.includes(f.key)&&!['sponsor_id','expected_benefit'].includes(f.key)))
const more=computed(()=>fields.value.filter(f=>!firstKeys.includes(f.key)&&f.key!=='stage_value_score'&&!decisionFieldKeys.includes(f.key)&&!historyFieldKeys.includes(f.key)))
const decisionFields=computed(()=>fields.value.filter(f=>decisionFieldKeys.includes(f.key)))
const historicalFields=computed(()=>fields.value.filter(f=>historyFieldKeys.includes(f.key)))
const tab=ref(route.params.mode==='outcome'?'decision':'details'),brandName=ref(''),showBrand=ref(false),showBase=ref(false),base=ref({}),formError=ref(''),savedId=ref(id)
const offerStarted=ref(Boolean(id)),assistant=ref(null)
async function startDemo(){
 brandName.value='Solara Skin';brandEmail.value='';await saveBrand()
 if(brandError.value||canonicalBrand(store.data.sponsors.find(s=>s.id===model.value.sponsor_id)?.name)!=='solara skin')return
 startPitchDemo(store.profile.id);await nextTick();await assistant.value.startSolaraDemo()
}
const brandSearch=ref(''),brandEmail=ref(''),brandError=ref(''),flowReady=ref(Boolean(id))
const validBrand=computed(()=>store.data.sponsors.some(s=>s.id===model.value.sponsor_id))
const canonicalBrand=value=>String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase()
const matchingBrands=computed(()=>store.data.sponsors.filter(s=>canonicalBrand(s.name).includes(canonicalBrand(brandSearch.value))))
function selectBrand(sponsor){model.value.sponsor_id=sponsor.id;brandError.value='';formError.value='';showBrand.value=false}
const contextFields=computed(()=>fields.value.filter(f=>f.key==='expected_benefit'))
const benefitLabels={achieved:'已實現',partial:'部分實現',not_achieved:'未實現',unknown:'尚無法判斷'}
function brand(d){return store.data.sponsors.find(s=>s.id===d.sponsor_id)?.name||'未命名品牌'}
function result(d){return store.data.deal_outcomes.find(o=>o.deal_id===d.id)}
function lastDecision(d){return store.data.deal_decisions.filter(x=>x.deal_id===d.id).sort((a,b)=>b.created_at.localeCompare(a.created_at))[0]}
function value(d,k){const v=d[k];return v==null||v===''?'待確認':typeof v==='boolean'?(v?'允許':'不允許'):Array.isArray(v)?v.join('、')||'待確認':v}
function amount(d){return `${d.final_amount??d.proposed_amount??'待確認'} ${d.final_amount!=null?d.final_currency||'':d.proposed_currency||''}`}
function toggle(d,checked){if(checked&&Object.keys(selected.value).length>=20){store.error='最多引用 20 筆合作。';return}if(checked)selected.value[d.id]=d.matchReasons.join('、')||'手動選擇';else delete selected.value[d.id]}
function openBase(){const currency=model.value.proposed_currency;const found=store.data.base_price_rules.find(r=>r.content_format===model.value.content_format&&r.currency===currency);base.value=found?clone(found):{content_format:model.value.content_format||'',currency:currency||''};showBase.value=true}
async function saveBrand(){await run(async()=>{
 brandError.value=''
 const matches=store.data.sponsors.filter(s=>canonicalBrand(s.name)===canonicalBrand(brandName.value))
 if(matches.length){
  if(matches.length>1){brandError.value=_t('有多筆同名品牌，請從合作廠商選單選擇。');return}
  model.value.sponsor_id=matches[0].id;showBrand.value=false;brandName.value='';formError.value=''
  store.notice=_t('已連結現有品牌，邀約內容已保留。');return
 }
 const parsed=resources.sponsors.safeParse({name:brandName.value.trim(),email:brandEmail.value.trim(),tags:[]})
 if(!parsed.success){brandError.value=_t('請填寫品牌名稱及有效的電子郵件（或留空）。');return}
 const row=await save('/data/sponsors',parsed.data)
 model.value.sponsor_id=row.id;store.data.sponsors=[...store.data.sponsors.filter(s=>s.id!==row.id),row]
 showBrand.value=false;brandName.value='';brandEmail.value='';formError.value='';store.notice='品牌已建立，可繼續填寫邀約。'
 try{await refresh()}catch(e){store.error='品牌已建立，但清單重新載入失敗：'+e.message}
})}
async function saveBase(){await run(async()=>{const b={...clean(base.value,baseFields),currency:base.value.currency.toUpperCase(),score_bands:base.value.score_bands??null};await save('/data/base_price_rules'+(base.value.id?'/'+base.value.id:''),b,base.value.id?'PUT':'POST');await refresh();showBase.value=false;store.notice='基準價已保存。'})}
async function submit(){await run(async()=>{
 formError.value=''
 try{
  if(!validBrand.value||!flowReady.value)return
  const b={...clean(model.value,fields.value),event_post_id:model.value.event_post_id??null,participation_goals:model.value.participation_goals,creative_plan:model.value.creative_plan,planned_hours:model.value.planned_hours===''?null:model.value.planned_hours,condition_checks:model.value.condition_checks,risk_checks:model.value.risk_checks,risk_flags:[...new Set([...(model.value.risk_flags||[]).filter(k=>!['clear','issue'].includes(model.value.risk_checks[k])),...Object.entries(model.value.risk_checks).filter(([,v])=>v==='issue').map(([k])=>k)])]}
  for(const k of ['proposed_currency','final_currency'])if(b[k])b[k]=b[k].trim().toUpperCase()
  const parsed=resources.deals.safeParse(b)
  if(!parsed.success)throw new Error(parsed.error.issues.map(i=>`${fields.value.find(f=>f.key===i.path[0])?.label||'合作條件'}：${i.message}`).join('；'))
  const row=await save('/data/deals'+(savedId.value?'/'+savedId.value:''),parsed.data,savedId.value?'PUT':'POST')
  savedId.value=row.id
  if(isPitchDemo(store.profile.id)&&canonicalBrand(store.data.sponsors.find(s=>s.id===row.sponsor_id)?.name)==='solara skin')savePitchOffer(store.profile.id,row.id)
  const data=store.data
  data.deals=scoreDeals([...data.deals.filter(d=>d.id!==row.id),row],{preferences:data.preferences||{},weights:data.personal_weights||data.system_weights,rules:data.base_price_rules,sponsors:data.sponsors,systemRules:data.system_rules})
  await router.replace('/offers/'+row.id)
  try{await refresh()}catch(e){store.error='案件已寫入資料庫，不需重複新增。重新載入失敗：'+e.message}
  store.notice='案件已儲存，條件與評分已更新。'
 }catch(e){formError.value=e.message;throw e}
})}
function prepareComparison(){
 const references=store.data.deals.filter(d=>Object.hasOwn(selected.value,d.id))
 if(!references.length)return
 const draft=comparisonDraft(existing.value,references,store.data.deal_outcomes)
 if((decision.value.reasoning||decision.value.reply_draft)&&!confirm(_t('以比較結果取代目前的判斷理由與回覆草稿？')))return
 decision.value={...decision.value,direction:'negotiate',...draft};tab.value='decision'
 store.notice='已帶入比較依據與待確認事項，請編輯後保存；尚未寄出回覆。'
}
async function saveDecision(){await run(async()=>{await save('/data/deal_decisions',{...decision.value,deal_id:id,references:Object.entries(selected.value).map(([deal_id,reason])=>({deal_id,reason}))});await refresh();decision.value.id=crypto.randomUUID();store.notice='已保存判斷及當時依據，尚未寄出任何回覆。'})}
async function saveOutcome(){await run(async()=>{await save('/data/deal_outcomes'+(previousOutcome.value?'/'+previousOutcome.value.id:''),{...outcome.value,actual_hours:outcome.value.actual_hours===''?null:outcome.value.actual_hours,deal_id:id},previousOutcome.value?'PUT':'POST');await refresh();store.notice='合作結果與回顧已保存。'})}
async function remove(){if(!confirm(_t('確定刪除此案件與相關紀錄？請先刪除所有照片。')))return;await run(async()=>{await api('/data/deals/'+id,{method:'DELETE'});await refresh();router.push('/dashboard')})}
function addMetric(){outcome.value.performance_metrics.push({name:'',value:null,unit:'次',scope:'post',period_start:null,period_end:null,source:''})}
function refs(d){return (store.data.decision_references||[]).filter(r=>r.decision_id===d.id)}
const comparisonKeys=[['content_format','內容形式'],['quantity','交付數量'],['license_duration','授權期限'],['license_region','授權地區'],['license_media','授權媒體'],['ad_usage','廣告使用'],['account_boost_permission','帳號投放'],['revision_limit','修改次數'],['payment_terms','付款條件'],['competitor_restriction','競品限制']]
</script>
<template><div class="page review-page"><RouterLink class="link" to="/dashboard">{{_t("← 回到工作空間")}}</RouterLink><div class="page-heading"><div><p class="eyebrow">{{id?'OFFER REVIEW':'NEW BRAND INVITATION'}}</p><h1>{{existing?.product_name || (id?_t("案件詳情"):_t("新增品牌邀約"))}}</h1><p class="muted">{{_t("從一封品牌邀約開始，讓 Counter 協助整理，再由你做決定。")}}</p></div><button v-if="id" class="link danger" @click="remove">{{_t("刪除案件")}}</button></div>
<div v-if="existing" class="review-summary"><h2>{{_t("已儲存邀約")}}</h2><p>{{_t("核對或修改本次條件後，可重新產生 Counter 建議。")}}</p></div>
<p v-if="id" class="review-help">{{_t("合作條件 → 找相似案件與看差異 → 採取行動 → 回填結果")}}</p><nav v-if="id" class="tabs" :aria-label="_t(&quot;案件分頁&quot;)"><button v-for="[v,l] in [['details','合作條件'],['compare','過往合作對照'],['decision','判斷與結果'],['history','修改歷程']]" :class="{active:tab===v}" @click="tab=v">{{_t(l)}}</button></nav>
<template v-if="tab==='details'"><form class="panel" @submit.prevent="submit" novalidate>
<OfferAssistant ref="assistant" :offer="normalized" :base-rules="store.data.base_price_rules" :preferences="store.data.preferences||{}" :model="model" :fields="fields" :risks="risks" :context="store.data.context||{}" :sponsors="store.data.sponsors" @ready="offerStarted=true" @flow="flowReady=$event">
<template #brand><div v-if="!id&&!offerStarted" class="demo-invitation"><button type="button" class="button secondary" :disabled="store.loading" @click="startDemo">{{_t('開始 Solara Skin 示範')}}</button><p class="review-help">{{_t('虛構案例：US$750，1 Reel＋2 Stories。將建立或沿用你的 Solara Skin 品牌，並帶入示範邀約；不會自動儲存邀約或發布社群貼文。')}}</p></div><div class="offer-brand">
<label>{{_t('搜尋品牌聯絡人')}}<input v-model="brandSearch" :placeholder="_t('搜尋你的品牌聯絡人…')" maxlength="200"></label>
<div class="offer-brand-results"><button v-for="sponsor in matchingBrands" :key="sponsor.id" type="button" class="button secondary" :aria-pressed="model.sponsor_id===sponsor.id" @click="selectBrand(sponsor)">{{model.sponsor_id===sponsor.id?'✓ ':''}}{{sponsor.name}}</button></div>
<p v-if="!matchingBrands.length" class="review-help">{{_t('沒有符合的品牌，可以在下方新增。')}}</p>
<button type="button" class="link" @click="showBrand=!showBrand">{{_t('＋ 在這裡新增品牌')}}</button>
<div v-if="showBrand" class="review-toolbar"><label>{{_t('品牌名稱')}} *<input v-model="brandName" maxlength="200" required></label><label>{{_t('聯絡電子郵件（選填）')}}<input v-model="brandEmail" type="email" maxlength="200"></label><button type="button" class="button secondary" :disabled="store.loading||!brandName.trim()" @click="saveBrand">{{_t('建立品牌')}}</button><button type="button" class="link" @click="showBrand=false">{{_t('取消')}}</button></div>
<p v-if="brandError" role="alert" class="alert error">{{brandError}}</p>
</div></template>
<template #default><Fields :fields="basics" :model="model"/><details class="review-section"><summary>{{_t("其他提案備註（選填）")}}</summary><Fields :fields="more" :model="model"/></details><template v-if="id||model.status!=='negotiating'"><details class="review-section"><summary>{{_t("協商結果／決定（不納入提案評估）")}}</summary><Fields :fields="decisionFields" :model="model"/></details><details class="review-section"><summary>{{_t("合作後／歷史紀錄（不納入提案評估）")}}</summary><Fields :fields="historicalFields" :model="model"/></details></template>
</template><template #context><EventOpportunity :model="model"/><button type="button" class="link" @click="openBase">{{_t("設定這類內容的個人基準價")}}</button><Fields :fields="contextFields" :model="model"/><RouterLink class="link" to="/settings/preferences">{{_t("調整風險項目")}}</RouterLink></template>
</OfferAssistant>
<p v-if="formError" class="alert error" role="alert">{{formError}}</p><div v-if="offerStarted&&flowReady&&validBrand" class="form-actions"><button class="button secondary" :disabled="store.loading">{{_t("儲存並重新評分")}}</button><span class="review-help">{{_t("儲存本次合作條件，方便之後追蹤與比較。")}}</span></div></form><DealCommunityContext :model="model" :contact="store.data.sponsors.find(s=>s.id===model.sponsor_id)||{}"/><Photos v-if="id" :deal-id="id"/></template>
<section v-if="id&&tab==='compare'" class="panel"><h2>{{_t("過往合作對照")}}</h2><p>{{_t("優先依內容形式、平台與交付數量排列，再參考品牌與品類。勾選要引用的案件，保存判斷時一起留下比較理由。不同範圍或幣別不直接換算。")}}</p><div class="review-toolbar"><input v-model="search" :aria-label="_t(&quot;搜尋參考案件&quot;)" :placeholder="_t(&quot;搜尋品牌或內容&quot;)"><label class="check-label"><input type="checkbox" v-model="showAll">{{_t("查看全部已完成／婉拒案件")}}</label></div>
<p class="review-help">{{_t("本次：{0} · {1} · 期待：{2}", [amount(existing), existing.content_format||_t("內容形式待確認"), existing.expected_benefit||_t("未填寫")])}}</p>
<div class="comparison-list"><article v-for="d in candidates" :key="d.id"><h3>{{brand(d)}} · {{d.product_name||_t("未命名合作")}}</h3><p>{{d.matchReasons.join(' / ')||_t("手動參考")}} · {{_t(statusLabels[d.status])}} · {{d.collab_date||_t("日期未填")}}</p><label class="check-label"><input type="checkbox" :checked="Object.hasOwn(selected,d.id)" @change="toggle(d,$event.target.checked)">{{_t("引用這筆合作")}}</label><label v-if="Object.hasOwn(selected,d.id)">{{_t("比較理由")}}<input v-model="selected[d.id]" maxlength="1000" required></label><HistoryComparison :current="existing" :previous="d" :outcome="result(d)"/><dl><dt>{{_t("報酬")}}</dt><dd>{{amount(d)}}<br><small>{{_t("本次：{0}", [amount(existing)])}}</small></dd><template v-for="[key,label] in comparisonKeys" :key="key"><dt>{{_t(label)}}</dt><dd>{{value(d,key)}}<small v-if="String(value(d,key))!==String(value(existing,key))" style="display:block">{{_t("本次：{0}", [value(existing,key)])}}</small></dd></template><dt>{{_t("當時判斷")}}</dt><dd>{{lastDecision(d)?.reasoning||d.decline_reason||_t("未記錄")}}</dd><dt>{{_t("期待效益")}}</dt><dd>{{d.expected_benefit||_t("未記錄")}}</dd><dt>{{_t("實際工時")}}</dt><dd>{{result(d)?.actual_hours??_t("未記錄")}}</dd><dt>{{_t("發布結果")}}</dt><dd>{{result(d)?.publish_result||_t("未記錄")}}</dd><dt>{{_t("效益回顧")}}</dt><dd>{{benefitLabels[result(d)?.benefit_status]||_t("未回顧")}} · {{result(d)?.reflection||''}}</dd><dt>{{_t("下次調整")}}</dt><dd>{{result(d)?.next_adjustment||_t("未記錄")}}</dd></dl><p v-for="(m,i) in result(d)?.performance_metrics||[]" :key="i">{{m.name}}：{{m.value}} {{m.unit}} · {{m.scope==='account'?_t("帳號平均"):_t("單篇")}}<br><small>{{m.period_start}}–{{m.period_end}} · {{m.source}}</small></p><RouterLink class="link" :to="'/offers/'+d.id">{{_t("開啟原案件")}}</RouterLink></article></div><p v-if="!candidates.length">{{_t("尚無符合的舊案。可查看全部案件或手動補入過去合作，沒有資料不會生成假參考。")}}</p><button class="button secondary" :disabled="!Object.keys(selected).length" @click="prepareComparison">{{_t("將差異帶入協商草稿")}}</button> <button class="button" @click="tab='decision'">{{_t("前往保存判斷（已選 {0} 筆）", [Object.keys(selected).length])}}</button></section>
<template v-if="id&&tab==='decision'"><section class="panel"><h2>{{_t("這次，你的判斷是？")}}</h2><EventOpportunity :model="existing" readonly/><p>{{_t("依據已儲存的案件條件與目前個人設定保存快照；修改條件後請先儲存案件。")}}</p><p>{{_t("期待效益：{0} · 已選 {1} 筆參考案", [existing.expected_benefit||_t("未填寫"), Object.keys(selected).length])}} <button class="link" @click="tab='compare'">{{_t("選擇／修改參考")}}</button></p><form @submit.prevent="saveDecision"><label>{{_t("方向")}}<select v-model="decision.direction"><option value="accept">{{_t("接受")}}</option><option value="negotiate">{{_t("協商")}}</option><option value="decline">{{_t("婉拒")}}</option></select></label><label>{{_t("判斷理由")}}<textarea v-model="decision.reasoning" rows="3"></textarea></label><label>{{_t("回覆草稿")}}<textarea v-model="decision.reply_draft" rows="4" :placeholder="_t(&quot;這裡只保存草稿，不會自動寄出。&quot;)"></textarea></label><button class="button" :disabled="store.loading">{{_t("保存判斷")}}</button></form>
<article class="note" v-for="d in decisions" :key="d.id"><small>{{{accept:_t("接受"),negotiate:_t("協商"),decline:_t("婉拒")}[d.direction]}} · {{new Date(d.created_at).toLocaleString()}}</small><p>{{d.reasoning}}</p><p class="pre-wrap">{{d.reply_draft}}</p><details class="snapshot"><summary>{{_t("當時的決策依據")}}</summary><template v-if="d.context_snapshot"><p>{{_t("階段：{0} · 目前受眾：{1} · 目標受眾：{2}", [d.context_snapshot.account_stage||_t("未填寫"), d.context_snapshot.current_audience||_t("未填寫"), d.context_snapshot.target_audience||_t("未填寫")])}}</p><p>{{_t("目標：{0}", [d.context_snapshot.goals||_t("未填寫")])}}</p><p>{{_t("邀約版本：{0} · 規則版本：{1}", [store.data.offer_versions.find(v=>v.id===d.offer_version_id)?.version_number||_t("未記錄"), d.rules_snapshot?.calculation_version||_t("未記錄")])}}</p><details><summary>{{_t("查看當時基準價與規則")}}</summary><pre>{{JSON.stringify(d.rules_snapshot,null,2)}}</pre></details><p v-for="r in refs(d)" :key="r.reference_deal_id"><RouterLink class="link" :to="'/offers/'+r.reference_deal_id">{{_t("查看參考案")}}</RouterLink> · {{r.reason}}</p><p v-if="!refs(d).length">{{_t("沒有保留的參考案。未引用或來源已刪除。")}}</p></template><p v-else>{{_t("舊版紀錄未保存當時情境，不以目前設定回填。")}}</p></details></article></section>
<DealCommunityContext :model="existing" :contact="store.data.sponsors.find(s=>s.id===existing.sponsor_id)||{}"/><section class="panel"><h2>{{_t("實際合作結果")}}</h2><p class="review-help">{{_t("保存實際工時、合作結果與下次調整；未來比較相似邀約時，會顯示這次留下的提醒。")}}</p><p>{{_t("對照原本期待：{0}。合作完成狀態請在合作條件中更新。", [existing.expected_benefit||_t("未記錄")])}}</p><form @submit.prevent="saveOutcome"><CreativeOutcome :model="outcome.creative_review"/><p v-if="existing.event_post_id"><RouterLink class="link" :to="'/community/events/'+existing.event_post_id">{{_t("前往活動另寫公開作品與心得")}} →</RouterLink></p><label>{{_t("最終條件摘要")}}<textarea v-model="outcome.final_conditions.summary" rows="3"></textarea></label><label>{{_t("實際工時")}}<input v-model.number="outcome.actual_hours" type="number" min="0" step="0.1"></label><label>{{_t("發布結果")}}<textarea v-model="outcome.publish_result" rows="3"></textarea></label><label>{{_t("原本期待是否實現")}}<select v-model="outcome.benefit_status"><option v-for="(label,key) in benefitLabels" :value="key">{{_t(label)}}</option></select></label><label>{{_t("回顧與證據")}}<textarea v-model="outcome.reflection" rows="3"></textarea></label><label>{{_t("同樣條件再來，下次怎麼調整？")}}<textarea v-model="outcome.next_adjustment" rows="3"></textarea></label><h3>{{_t("內容表現（選填）")}}</h3><p class="review-help">{{_t("手動記錄觀察期間與來源，不將數據變化直接歸因於合作。")}}</p><div class="metric-row" v-for="(m,i) in outcome.performance_metrics" :key="i"><label>{{_t("指標名稱")}}<input v-model="m.name" required maxlength="100"></label><label>{{_t("數值")}}<input v-model.number="m.value" type="number" min="0" step="any" required></label><label>{{_t("單位")}}<input v-model="m.unit" maxlength="30"></label><label>{{_t("數據範圍")}}<select v-model="m.scope"><option value="post">{{_t("單篇合作")}}</option><option value="account">{{_t("帳號平均")}}</option></select></label><label>{{_t("觀察起日")}}<input v-model="m.period_start" type="date" required></label><label>{{_t("觀察迄日")}}<input v-model="m.period_end" type="date" :min="m.period_start" required></label><label>{{_t("數據來源")}}<input v-model="m.source" required maxlength="500" :placeholder="_t(&quot;例如 Instagram Insights&quot;)"></label><button type="button" class="link danger" @click="outcome.performance_metrics.splice(i,1)">{{_t("移除此指標")}}</button></div><button type="button" class="link" :disabled="outcome.performance_metrics.length>=20" @click="addMetric">{{_t("＋ 新增指標")}}</button><label class="check-label"><input type="checkbox" v-model="outcome.review_completed">{{_t("已完成這次回顧")}}</label><button class="button" :disabled="store.loading">{{_t("保存結果")}}</button></form></section></template>
<section v-if="id&&tab==='history'" class="panel"><h2>{{_t("狀態歷程")}}</h2><p v-for="h in store.data.deal_status_history.filter(x=>x.deal_id===id).sort((a,b)=>b.changed_at.localeCompare(a.changed_at))">{{new Date(h.changed_at).toLocaleString()}} · {{statusLabels[h.previous_status] || _t("新建")}} → {{_t(statusLabels[h.new_status])}}</p><h2>{{_t("邀約版本")}}</h2><details v-for="v in store.data.offer_versions.filter(x=>x.deal_id===id).sort((a,b)=>b.version_number-a.version_number)"><summary>{{_t("版本 {0} · {1}", [v.version_number, new Date(v.created_at).toLocaleString()])}}</summary><p class="pre-wrap">{{v.raw_input || _t("沒有邀約原文")}}</p><dl><template v-for="f in fields"><dt>{{_t(f.label)}}</dt><dd>{{v.confirmed_conditions[f.key] ?? _t("待確認")}}</dd></template></dl><p>{{_t("條件確認：{0}", [v.confirmed_conditions.condition_checks||_t("舊版未記錄")])}}</p><p>{{_t("風險確認：{0}", [v.confirmed_conditions.risk_checks||_t("舊版未記錄")])}}</p></details></section>
<details v-if="existing&&tab==='history'" class="score-disclosure"><summary>{{_t("查看五維評分 · {0} / 100（依目前規則）", [existing.score.total??'—'])}}</summary><div class="score-panel"><div class="score-total"><p>{{_t("輔助比較")}}</p><strong>{{existing.score.total??'—'}}</strong><span>{{_t(existing.score.grade)}}</span></div><div class="score-dimensions"><article v-for="(label,key) in labels"><div><span>{{_t(label)}}</span><strong>{{existing.score.scores[key]?.toFixed(1)??'—'}}</strong></div><small>{{existing.score.reasons[key]}}</small></article><p class="footnote">{{_t("預設權重 30 / 20 / 20 / 15 / 15；個人權重優先。歷史分數不是實際成效預測。缺漏維度排除後重新正規化；資料不足時暫停接受建議。")}}</p></div></div></details>
<div v-if="showBase" class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="quick-base"><div class="section-heading"><h2 id="quick-base">{{_t("這類內容的個人基準價")}}</h2><button class="icon-button" @click="showBase=false" :aria-label="_t(&quot;關閉基準價&quot;)">×</button></div><p>{{_t("自己設定的參考，不代表市場行情。")}}</p><form @submit.prevent="saveBase"><Fields :fields="baseFields" :model="base"/><button class="button" :disabled="store.loading">{{_t("儲存基準價")}}</button></form></section></div>
</div></template>
