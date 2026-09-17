<script setup>
import {ref,computed,watch} from 'vue'
import {api,store} from '../store.js'
import {t} from '../localization.js'
import {participationGoals,personalQuoteContext} from '../../shared/opportunities.js'
const props=defineProps({model:Object,readonly:Boolean})
const selected=ref(null),error=ref(''),choices=ref([]),search=ref(''),offset=ref(0),more=ref(false),busy=ref(false)
const quote=computed(()=>personalQuoteContext(props.model,store.data?.base_price_rules||[]))
const call=(action,input)=>api('/forum/'+action,{method:'POST',body:JSON.stringify(input)})
let sequence=0
watch(()=>props.model.event_post_id,async id=>{const token=++sequence;selected.value=null;error.value='';if(!id)return;try{const row=await call('get',{post_id:id});if(token===sequence)selected.value=row}catch(e){if(token===sequence)error.value=e.message}},{immediate:true})
async function browse(page=0){busy.value=true;error.value='';try{const rows=await call('list',{category:'event',event_name:search.value,offset:page});choices.value=rows.slice(0,20);more.value=rows.length>20;offset.value=page}catch(e){error.value=e.message}finally{busy.value=false}}
</script>
<template><section class="opportunity-panel"><h3>{{t('活動與我的參與目標')}}</h3><p class="review-help">{{t('私人評估：金錢條件與創作機會分開看，不將交流或曝光自動換算成報酬或加分。')}}</p>
 <p v-if="error" role="alert">{{t(error)}} · {{t('活動無法讀取時，可保留原連結或解除。')}}</p><p v-if="selected"><RouterLink class="link" :to="'/community/events/'+selected.id">{{selected.event_name||selected.title}} ↗</RouterLink><small> · {{selected.brand_name}} {{selected.event_date}} {{selected.location}}</small></p><p v-else-if="!model.event_post_id">{{t('尚未連結活動，也可以先填寫個人目標。')}}</p>
 <template v-if="!readonly"><button v-if="model.event_post_id" type="button" class="link" @click="model.event_post_id=null">{{t('解除活動連結')}}</button><details><summary>{{t('選擇或更換活動')}}</summary><label>{{t('搜尋活動')}}<input v-model="search" maxlength="160"></label><button type="button" class="button secondary" :disabled="busy" @click="browse()">{{t('搜尋可連結活動')}}</button><p v-for="item in choices" :key="item.id"><button type="button" class="link" @click="model.event_post_id=item.id">{{item.event_name||item.title}} · {{item.brand_name}} {{item.event_date}}</button></p><div class="form-actions"><button type="button" :disabled="busy||!offset" @click="browse(offset-20)">{{t('上一頁')}}</button><button type="button" :disabled="busy||!more" @click="browse(offset+20)">{{t('下一頁')}}</button></div></details>
 <fieldset class="opportunity-goals"><legend>{{t('我想從這次合作得到什麼（可複選）')}}</legend><label v-for="(label,key) in participationGoals" :key="key" class="check-label"><input type="checkbox" v-model="model.participation_goals" :value="key">{{t(label)}}</label></fieldset><label>{{t('我的創作計畫（私人）')}}<textarea v-model="model.creative_plan" maxlength="3000" rows="3"></textarea></label><label>{{t('預計總投入時數')}}<input type="number" min="0" max="100000" step="0.1" v-model.number="model.planned_hours"></label>
 </template><template v-else><p>{{(model.participation_goals||[]).map(key=>t(participationGoals[key])).join(' · ')||t('尚未設定參與目標')}}</p><p class="private-plan">{{model.creative_plan}}</p><p>{{t('預計總投入時數')}}：{{model.planned_hours??'—'}}</p></template>
 <div class="quote-context"><strong>{{t('金錢條件仍依原報價基準')}}</strong><p>{{t('品牌提案金額')}}：{{quote.amount??'—'}} {{quote.currency}}</p><p>{{t('同內容形式與幣別的個人基準')}}：{{quote.target??'—'}} {{quote.currency}}</p><p v-if="quote.belowMinimum" class="alert">{{t('提案低於你的最低可接受價。創作目標不會抵銷這個差距，請先確認交付範圍再協商。')}}</p><small>{{t('基準僅供核對，仍需比較交付數量、授權與修改義務。目標由你設定，不代表品牌已承諾。')}}</small></div>
</section></template>
<style scoped>
.opportunity-panel{margin:24px 0;padding:20px;border:1px solid #d8dfd0;border-radius:12px;overflow-wrap:anywhere}.opportunity-goals{border:0;margin:18px 0;padding:0}.quote-context{padding:16px;background:#f2f5ed;border-radius:8px;margin-top:18px}.private-plan{white-space:pre-wrap}.opportunity-panel details{margin:12px 0}.opportunity-panel .form-actions{flex-wrap:wrap}
</style>
