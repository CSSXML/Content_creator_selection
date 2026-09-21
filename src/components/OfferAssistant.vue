<script setup>
import {t as _t,formatSystemMessage} from '../localization.js'
import {ref,computed,watch,nextTick} from 'vue'
import {extractInvitation,sampleInvitation,solaraDemoInvitation,termGroups,present,missingFields,planExtraction,uncertainTerms} from '../offer-assistant.js'
import {normalizeOffer,offerSummary} from '../normalized-offer.js'
import {generateOfferRisks} from '../offer-risk-engine.js'
import {evaluateOffer,creatorContext,demoCreatorContext} from '../offer-evaluation.js'
const props=defineProps({offer:Object,model:Object,fields:Array,risks:Array,context:Object,sponsors:Array,baseRules:Array,preferences:Object})
const emit=defineEmits(['ready','flow'])
const text=ref(''),opened=ref(false),message=ref(''),preview=ref(null),assessment=ref(null),upload=ref(null),root=ref(null)
const detailsOpen=ref(Boolean(props.model.id)),applied=ref(false),choices=ref({}),evaluationMessage=ref('')
const selectedBrand=computed(()=>props.sponsors?.find(s=>s.id===props.model.sponsor_id))
const brandStep=ref(!props.model.id),brandAcknowledged=ref('')
const flowReady=computed(()=>Boolean(selectedBrand.value)&&!brandStep.value)
watch(flowReady,value=>emit('flow',value),{immediate:true})
watch(selectedBrand,value=>{if(!value)brandStep.value=true})
const canonical=value=>String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase()
const brandMismatch=computed(()=>preview.value?.brand&&selectedBrand.value&&canonical(preview.value.brand)!==canonical(selectedBrand.value.name))
const mismatchKey=computed(()=>JSON.stringify([props.model.sponsor_id,preview.value?.brand]))
const needsBrandConfirmation=computed(()=>brandMismatch.value&&brandAcknowledged.value!==mismatchKey.value)
async function changeBrand(){brandStep.value=true;await nextTick();scrollTo('.offer-brand-step')}
async function continueInvitation(){if(!selectedBrand.value)return;brandStep.value=false;await nextTick();scrollTo('.offer-intake')}
const demoActive=ref(false)
async function startSolaraDemo(){demoActive.value=true;text.value=solaraDemoInvitation;opened.value=true;await continueInvitation()}
defineExpose({startSolaraDemo})
const started=ref(Boolean(props.model.id))
function start(){started.value=true;emit('ready')}
const profile=computed(()=>creatorContext(props.context))
const offer=computed(()=>props.offer||normalizeOffer(props.model,props.sponsors))
const riskReport=computed(()=>generateOfferRisks(offer.value,props.risks||[]))
const complete=computed(()=>termGroups.map(g=>{
 const missing=missingFields(offer.value.terms,g)
 const partial=uncertainTerms(offer.value.terms).filter(u=>u.state==='PARTIALLY_SPECIFIED'&&(g.key==='deliverables'?['counter_draft_timing','counter_platform','counter_format','counter_posting'].includes(u.key):g.key==='payment'?u.key==='counter_currency':g.key==='rights'&&['counter_revision_policy','counter_website','counter_sharing','counter_exclusivity'].includes(u.key)))
 return {...g,missingFields:missing,partialOnly:missing.length>0&&missing.every(k=>partial.some(u=>u.field===k)),partialSummary:partial.map(u=>u.title).join('、'),confirmed:offer.value.confirmations[g.key]==='confirmed'}
}))
const conflicts=computed(()=>preview.value?planExtraction(props.model,preview.value,props.sponsors).conflicts:[])
const currentSummary=computed(()=>offerSummary(offer.value,_t))
function assessmentText(text){const message=assessment.value?.presentation?.find(item=>item.source===text);return message?formatSystemMessage(message):_t(text)}
const cards=computed(()=>riskReport.value.active.map(r=>({...r,actions:
 r.key==='counter_revision'?[['確認有限制','edit'],['確實未限制','issue'],['確認未知','unknown']]:
 r.key==='counter_perpetual'?[['接受','issue'],['希望重新談判','issue']]:
 r.field?[['補充條件','edit'],['確認未知','unknown']]:[['已確認無此問題','clear'],['有此問題','issue'],['確認未知','unknown']]
})))
const pending=computed(()=>cards.value.filter(c=>c.material&&!choices.value[c.key]&&!['clear','issue'].includes(offer.value.riskResponses[c.key])))
watch(()=>JSON.stringify([offer.value,props.context,props.risks,props.baseRules,props.preferences]),()=>{assessment.value=null;evaluationMessage.value=''}, {flush:'sync'})
watch(text,()=>{preview.value=null;message.value=''})
for(const g of termGroups)watch(()=>JSON.stringify(g.keys.map(k=>props.model[k])),()=>{props.model.condition_checks[g.key]='unknown'},{flush:'sync'})
// Editing one term invalidates only its associated response, never unrelated saved risks.
for(const [field,keys] of [['revision_limit',['counter_revision','counter_revision_policy']],['other_requirements',['counter_revision_policy','counter_draft_timing','counter_platform','counter_posting']],['content_format',['counter_format']],['proposed_currency',['counter_currency']],['license_duration',['counter_usage','counter_perpetual','counter_paid_usage','counter_website','counter_sharing']],['license_media',['counter_usage','counter_paid_usage','counter_website','counter_sharing']],['payment_terms',['counter_payment']],['competitor_restriction',['counter_exclusivity']]]){
 watch(()=>JSON.stringify(props.model[field]),()=>{if(field==='other_requirements')props.model.condition_checks.rights='unknown';for(const key of keys){delete choices.value[key];delete props.model.risk_checks[key];props.model.risk_flags=(props.model.risk_flags||[]).filter(k=>k!==key)}},{flush:'sync'})
}
async function edit(key){start();detailsOpen.value=true;await nextTick();const label=root.value.querySelector(`[data-offer-field="${key}"]`);if(label){label.closest('details')?.setAttribute('open','');label.scrollIntoView({behavior:'smooth',block:'center'});label.querySelector('input,textarea,select')?.focus({preventScroll:true})}}
function scrollTo(selector){root.value.querySelector(selector)?.scrollIntoView({behavior:'smooth',block:'start'})}
async function parse(){preview.value=extractInvitation(text.value,props.fields);message.value='';await nextTick();scrollTo('.offer-preview')}
async function apply(){
 if(!flowReady.value||needsBrandConfirmation.value)return
 const extraction=preview.value,plan=planExtraction(props.model,extraction,props.sponsors)
 start();Object.assign(props.model,plan.patch)
 // Let the parent publish the updated normalized offer before confirming its terms.
 await nextTick()
 for(const g of termGroups){if(!missingFields(offer.value.terms,g).length&&!plan.conflicts.includes('offer_raw_text')&&!g.keys.some(k=>plan.conflicts.includes(k)))props.model.condition_checks[g.key]='confirmed'}
 preview.value=null;opened.value=false;applied.value=true;detailsOpen.value=true
 message.value=plan.conflicts.length?`已套用整理結果，保留 ${plan.conflicts.length} 項你原先填寫的內容。`:'已套用合作條件，接下來只需確認疑點。'
 await nextTick();scrollTo('.offer-details')
}
async function readFile(event){
 const file=event.target.files?.[0];if(!file)return
 event.target.value='';preview.value=null;opened.value=true
 if(file.size>2*1024*1024){message.value='檔案上限為 2 MB。';return}
 if(!/\.(txt|md)$/i.test(file.name)){message.value=`請複製 ${file.name} 的文字並貼在下方。可直接讀取 TXT 或 Markdown。`;return}
 try{text.value=await file.text();message.value=`已讀取 ${file.name}，可以開始整理。`}catch{message.value='無法讀取檔案，請改為貼上文字。'}
}
function act(card,action){if(action[1]==='edit'){edit(card.field);return}if(card.key==='counter_revision'&&action[1]==='issue'&&offer.value.revisions.limit===null)props.model.other_requirements=[props.model.other_requirements,'Revision policy: unlimited revisions (user confirmed)'].filter(Boolean).join('\n');props.model.risk_checks[card.key]=action[1];choices.value[card.key]=action[0]}
function evaluate(){
 if(!flowReady.value){changeBrand();return}
 if(pending.value.length){evaluationMessage.value=`還有 ${pending.value.length} 項疑點需要回應。無法確認的條件可選「確認未知」，Counter 會列入談判建議。`;scrollTo('.offer-risk-section');return}
 assessment.value=evaluateOffer(offer.value,profile.value,props.risks,choices.value,{rules:props.baseRules||[],preferences:props.preferences||{}});evaluationMessage.value=''
}
</script>
<template><div ref="root" class="offer-workflow">
<ol class="offer-steps" :aria-label="_t('邀約評估流程')"><li>{{_t('01 品牌')}} {{selectedBrand?'✓':''}}</li><li>{{_t('02 邀約')}} {{applied?'✓':''}}</li><li>{{_t('03 核對條件')}}</li><li>{{_t('04 確認疑點')}}</li><li>{{_t('05 個人情境（選填）')}}</li><li>{{_t('06 評估與建議')}}</li></ol>
<section class="offer-brand-step">
<p class="eyebrow">01 / BRAND</p>
<template v-if="brandStep||!selectedBrand"><h2>{{_t('這份邀約來自哪個品牌？')}}</h2><p>{{_t('先選擇現有品牌或新增品牌，再繼續整理邀約。')}}</p><slot name="brand"/><p v-if="selectedBrand" class="offer-badge">✓ {{selectedBrand.name}}</p><p v-else class="review-help">{{_t('請先選擇或建立品牌，讓邀約從一開始就連結正確的品牌資料。')}}</p><div><button type="button" class="button" :disabled="!selectedBrand" @click="continueInvitation">{{_t('繼續填寫邀約')}}</button></div></template>
<div v-else class="section-heading"><strong>✓ {{selectedBrand.name}}</strong><button type="button" class="link" @click="changeBrand">{{_t('更換品牌')}}</button></div>
</section>
<div v-show="flowReady">
<section class="offer-intake"><p class="eyebrow">02 / INVITATION</p><span class="offer-badge">{{_t("示範模式")}}</span><h2>{{_t("把品牌邀約交給 Counter")}}</h2><p>{{_t("貼上 Email、DM 或合作 Brief，我們會先整理合作條件，再由你確認。")}}</p>
<div class="offer-actions"><button type="button" class="button" @click="opened=true">{{_t("貼上邀約內容")}}</button><button type="button" class="button secondary" @click="upload.click()">{{_t("上傳 Brief")}}</button><button type="button" class="link" @click="edit('product_name')">{{_t("或手動輸入合作條件")}}</button></div><input ref="upload" type="file" hidden accept=".txt,.md,.pdf,.docx" @change="readFile">
<div v-if="opened" class="offer-paste"><label>{{_t("貼上的邀約內容")}}<textarea v-model="text" rows="8" maxlength="20000" :placeholder="_t(&quot;貼上完整 Email、DM 或合作 Brief…&quot;)"/></label><div class="offer-actions"><button type="button" class="button" :disabled="!text.trim()" @click="parse">{{_t("整理合作條件")}}</button><button type="button" class="link" @click="text=demoActive?solaraDemoInvitation:sampleInvitation">{{_t("試用範例邀約")}}</button></div></div><p v-if="message" role="status">{{_t(message)}}</p>
<div v-if="preview" class="offer-preview" aria-live="polite"><h3 tabindex="-1">{{_t("整理完成 ✓")}}</h3><p>{{_t("我們從邀約中找到 {0} 項合作條件，另有 {1} 項需要確認。", [preview.rows.length, _t(preview.uncertainties.length)])}}</p>
<h4>{{_t("已整理的合作條件")}}</h4><dl class="offer-extracted-grid"><div v-for="row in preview.rows" :key="row.label"><dt><span aria-hidden="true">{{row.status==='partial'?'◐':'✓'}}</span> {{_t(row.label)}} <small v-if="row.status==='partial'">{{_t("（部分明確）")}}</small></dt><dd>{{_t(row.value)}}</dd></div></dl><p v-if="!preview.rows.length">{{_t("目前沒有可直接套用的條件。你可以補充邀約文字，或改用手動輸入。")}}</p>
<div class="offer-uncertain"><h4>{{_t("需要確認 {0}", [_t(preview.uncertainties.length)])}}</h4><p class="review-help">{{_t("需要確認的疑點，不會被視為無限制或安全。")}}</p><article v-for="item in preview.uncertainties" :key="item.key"><h5>⚠ {{_t(item.title)}}</h5><p>{{_t(item.description)}}</p></article></div>
<div v-if="brandMismatch" class="offer-conflict offer-brand-mismatch" role="status"><p>{{_t('邀約提及不同的品牌名稱，請確認。')}}</p><p>{{_t('已選品牌：{0}',[selectedBrand.name])}}<br>{{_t('邀約提及：{0}',[preview.brand])}}</p><div class="offer-actions"><button type="button" class="button secondary" :aria-pressed="!needsBrandConfirmation" @click="brandAcknowledged=mismatchKey">{{_t('保留 {0}',[selectedBrand.name])}}</button><button type="button" class="link" @click="changeBrand">{{_t('更換品牌')}}</button></div></div>
<p v-if="conflicts.length" class="offer-conflict">{{_t("有 {0} 項與原有內容不同，套用時會保留：{1}。", [conflicts.length, conflicts.map(k=>fields.find(f=>f.key===k)?.label||k).join('、')])}}</p><div class="offer-actions"><button type="button" class="button" :disabled="needsBrandConfirmation" @click="apply">{{_t("確認並套用")}}</button><span class="review-help">{{_t("已有內容會保留，套用後仍可編輯。")}}</span></div></div></section>
<template v-if="started"><section class="offer-section offer-details"><p class="eyebrow">03 / REVIEW TERMS</p><h2>{{_t("整理後的合作條件")}}</h2><p class="review-help">{{applied?_t("條件已帶入。核對摘要，需要調整時再展開編輯。"):_t("貼上邀約，讓 Counter 先整理；也可以直接手動輸入。")}}</p>
<dl v-if="applied||offer.id" class="offer-extracted-grid offer-applied-summary"><div v-for="[label,value] in currentSummary" :key="label"><dt>{{_t(label)}}</dt><dd>{{value}}</dd></div></dl>
<button type="button" class="link" @click="opened=true;scrollTo('.offer-intake')">{{_t("返回邀約")}}</button><details class="offer-editor" :open="detailsOpen" @toggle="detailsOpen=$event.target.open"><summary>{{_t("查看與編輯合作條件")}}</summary><slot/></details><button type="button" class="button secondary offer-next" @click="scrollTo('.offer-confirmation')">{{_t("接著確認缺漏與疑點")}}</button></section>
<section class="offer-section offer-confirmation"><p class="eyebrow">04 / CONFIRM MISSING TERMS</p><h2>{{_t("條件完整度")}}</h2><article v-for="g in complete" :key="g.key" class="offer-completeness"><div><h3>{{_t(g.label)}}</h3><p>{{g.partialOnly?g.partialSummary.split('、').map(_t).join(' / '):g.missingFields.length?(g.key==='payment'&&offer.payment.status!=='CONFIRMED'?_t("缺少付款期限"):_t(g.missing)):g.confirmed?_t("✓ 已核對合作條件"):_t("條件已齊備，可一併確認")}}</p></div><span class="offer-badge">{{g.partialOnly?_t("部分明確"):g.missingFields.length?_t("需補充"):g.confirmed?_t("已確認"):_t("未確認")}}</span><button type="button" class="link" @click="edit(g.missingFields[0]||g.keys[0])">{{g.missingFields.length?_t("補充"):_t("編輯")}}</button><button v-if="!g.missingFields.length&&!g.confirmed" type="button" class="button secondary" @click="model.condition_checks[g.key]='confirmed'">{{_t("確認{0}", [_t(g.label)])}}</button></article></section>
<section class="offer-section offer-risk-section"><h2>{{_t("Counter 發現的風險")}}</h2><p class="review-help">{{_t("只需回應需要釐清的條件。資訊不足可以保持未知，並列入談判。")}}</p><p v-if="evaluationMessage" role="status" class="offer-conflict">{{_t(evaluationMessage)}}</p><div class="offer-risks"><article v-for="card in cards" :key="card.key" :data-risk="card.key" class="offer-risk-card" :class="card.severity"><span class="offer-badge">{{_t(card.level)}}</span><h3>{{_t(card.title)}}</h3><p>{{_t(card.description)}}</p><div class="offer-actions"><button v-for="action in card.actions" :key="action[0]" type="button" class="button secondary" :aria-pressed="choices[card.key]===action[0]" @click="act(card,action)">{{_t(action[0])}}</button></div><p class="review-help" role="status">{{_t(choices[card.key])||({issue:_t("已記錄有此風險"),clear:_t("已確認無此問題")}[offer.riskResponses[card.key]])||(offer.riskFlags.includes(card.key)?_t("先前有風險紀錄"):_t("尚未回應"))}}</p></article></div><p v-if="!cards.length">{{_t("目前沒有需要另外確認的風險項目。")}}</p></section>
<details class="offer-my-context offer-section"><summary><span class="eyebrow">05 / MY CONTEXT — OPTIONAL</span><span>{{_t("我的情境（選填）")}}</span><small>{{_t("私人資料，只有你能查看")}}</small></summary><p class="review-help">{{_t("個人目標與創作計畫不是品牌承諾或報酬；可略過，直接評估。")}}</p><slot name="context"/><section class="offer-context-card offer-section" :aria-label="_t(&quot;本次評估依據&quot;)"><div class="section-heading"><h2>{{_t("本次評估依據")}}</h2><RouterLink class="link" to="/settings/profile">{{_t("編輯創作者情境")}}</RouterLink></div><span v-if="profile===demoCreatorContext" class="offer-badge">{{_t("範例情境")}}</span><dl class="offer-profile-grid"><div v-for="[label,value] in [['帳號階段',({cold_start:'冷啟動',growth:'成長期',mature:'成熟期'}[profile.account_stage])],['目前目標',profile.goals],['主要粉絲群',profile.current_audience],['每週可投入時間',profile.time_budget]]" :key="label"><dt>{{_t(label)}}</dt><dd>{{(label==="帳號階段"||profile===demoCreatorContext?_t(value):value)||_t("尚未設定")}}</dd></div></dl></section>
</details><section class="offer-evaluation offer-section"><p class="eyebrow">06 / EVALUATION</p><div class="section-heading"><h2>{{_t("Counter 評估")}}</h2><button type="button" class="button" @click="evaluate">{{assessment?_t("重新評估"):_t("評估這份邀約")}}</button></div><template v-if="assessment"><div class="offer-metrics"><article v-for="[label,value] in assessment.metrics" :key="label"><span>{{_t(label)}}</span><strong>{{_t(value)}}</strong></article></div><p>{{assessmentText(assessment.explanation)}}</p><div class="offer-recommendation" role="status"><h3>{{_t("建議：{0}", [_t(assessment.recommendation)])}}</h3><ul class="offer-reasons"><li v-for="reason in assessment.reasons" :key="reason.text"><span aria-hidden="true">{{reason.kind==='positive'?'✓':'⚠'}}</span> {{assessmentText(reason.text)}}</li></ul><h4>{{_t("這份邀約的有利條件")}}</h4><ul><li v-for="factor in assessment.positiveFactors" :key="factor">{{assessmentText(factor)}}</li></ul><h4>{{_t("目前阻礙")}}</h4><ul v-if="assessment.holdingFactors.length"><li v-for="factor in assessment.holdingFactors" :key="factor">{{assessmentText(factor)}}</li></ul><p v-else>{{_t("目前沒有阻止接受的重要未決條件。")}}</p><template v-if="assessment.negotiationItems.length"><h4>{{_t("建議優先談這 {0} 件事", [_t(assessment.negotiationItems.length)])}}</h4><ol><li v-for="item in assessment.negotiationItems" :key="item.key"><strong>{{_t(item.what)}} {{item.optional?_t("（選擇性確認）"):''}}</strong><p>{{_t(item.why)}}</p><p>{{_t("希望達成：{0}", [_t(item.ask)])}}</p></li></ol></template><h4>{{_t("下一步")}}</h4><p>{{_t(assessment.nextStep)}}</p></div></template><p v-else class="offer-empty">{{_t("回應上方疑點後，Counter 會結合你的創作者情境，說明這份邀約是否適合，以及下一步該談什麼。")}}</p></section>
</template></div></div></template>
