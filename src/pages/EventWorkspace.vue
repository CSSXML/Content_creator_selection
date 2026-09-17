<script setup>
import {ref,onMounted,computed} from 'vue'
import {useRoute,onBeforeRouteLeave} from 'vue-router'
import {api,store} from '../store.js'
import {t} from '../localization.js'
import {collaborationNeeds,contributionKinds} from '../../shared/opportunities.js'
import EventParticipation from '../components/EventParticipation.vue'
import EventConnections from '../components/EventConnections.vue'
import CreatorRoles from '../components/CreatorRoles.vue'
import CreatorRoleBadges from '../components/CreatorRoleBadges.vue'
const route=useRoute(),id=route.params.eventId,event=ref(null),busy=ref(false),error=ref(''),notice=ref('')
const rows=ref([]),kind=ref(''),need=ref(''),offset=ref(0),more=ref(false),caseId=ref('')
const fresh=()=>({id:crypto.randomUUID(),post_id:id,kind:'idea',content:'',needs:[],can_offer:'',availability:'',work_url:'',creator_roles:[]})
const draft=ref(fresh()),ownCases=computed(()=>store.data?.deals||[]),linked=computed(()=>ownCases.value.filter(d=>d.event_post_id===id))
const call=(action,input)=>api('/forum/'+action,{method:'POST',body:JSON.stringify(input)})
async function run(fn){if(busy.value)return;busy.value=true;error.value='';notice.value='';try{await fn()}catch(e){error.value=e.message}finally{busy.value=false}}
async function load(page=0){const data=await call('comments',{post_id:id,offset:page,...(kind.value?{kind:kind.value}:{}),...(need.value?{need:need.value}:{})});rows.value=data.slice(0,20);more.value=data.length>20;offset.value=page}
async function send(){const payload={...draft.value,needs:draft.value.kind==='partner'?draft.value.needs:[],can_offer:draft.value.kind==='partner'?draft.value.can_offer:'',availability:draft.value.kind==='partner'?draft.value.availability:'',work_url:draft.value.kind==='result'?draft.value.work_url:''};await call('comment',payload);draft.value=fresh();notice.value='已分享到這場活動。';kind.value=payload.kind;need.value='';await load()}
async function remove(row){if(!confirm(t('刪除這則活動分享？')))return;await call('remove-comment',{id:row.id});await load(offset.value)}
onBeforeRouteLeave(()=>!draft.value.content.trim()||confirm(t('放棄目前尚未送出的留言？')))
onMounted(()=>run(async()=>{event.value=await call('get',{post_id:id});await load()}))
</script>
<template><div class="page event-workspace">
 <RouterLink to="/community/discussions" class="link">← {{t('活動與創作者交流')}}</RouterLink>
 <p v-if="error" class="alert error" role="alert">{{t(error)}}</p><p v-if="notice" class="alert success" role="status">{{t(notice)}}</p>
 <div v-if="!event&&!busy" class="panel"><p>{{t('活動目前無法讀取。私人案件與已保存的回顧不受影響。')}}</p><button @click="run(async()=>{event=await call('get',{post_id:id});await load()})">{{t('重新整理')}}</button></div>
 <template v-if="event"><header class="panel"><p class="eyebrow">EVENTS &amp; OPPORTUNITIES</p><h1>{{event.event_name||event.title}}</h1><p>{{[event.brand_name,event.event_date,event.location,event.organizer].filter(Boolean).join(' · ')}}</p><p class="event-text">{{event.content}}</p><a v-if="/^https?:\/\//.test(event.event_url)" :href="event.event_url" target="_blank" rel="noopener noreferrer" class="link">{{t('查看活動資訊')}} ↗</a><p class="muted">{{t('提出點子 → 找人一起拍 → 留下作品與經驗')}}</p><small>{{t('此區貼文與留言供所有登入會員閱讀。')}}</small></header>
 <EventParticipation :event-id="id"/><EventConnections :event-id="id"/>
 <section class="panel private-bridge"><h2>{{t('這個機會，適合我嗎？')}}</h2><p>{{t('用私人案件評估報價、交付義務與創作目標。連結活動不會公開案件、報價或回顧。')}}</p><div class="form-actions"><RouterLink class="button" :to="{path:'/offers/new',query:{event:id}}">{{t('建立私人合作評估')}}</RouterLink></div><p v-for="deal in linked" :key="deal.id"><RouterLink class="link" :to="'/offers/'+deal.id">{{t('我的已連結案件')}}：{{deal.product_name||t('未命名案件')}}</RouterLink></p><details v-if="ownCases.length"><summary>{{t('連結既有私人案件')}}</summary><label>{{t('選擇我的案件')}}<select v-model="caseId"><option value="">{{t('請選擇')}}</option><option v-for="deal in ownCases" :key="deal.id" :value="deal.id">{{deal.product_name||t('未命名案件')}}</option></select></label><RouterLink v-if="caseId" class="link" :to="{path:'/offers/'+caseId,query:{event:id}}">{{t('前往確認連結並保存')}} →</RouterLink></details></section>
 <section class="panel"><div class="section-heading"><h2>{{t('這場活動，一起做什麼？')}}</h2><button class="link" :disabled="busy" @click="run(()=>load(offset))">{{t('重新整理')}}</button></div>
 <div class="event-filters"><label>{{t('查看交流階段')}}<select v-model="kind" :disabled="busy" @change="need='';run(()=>load())"><option value="">{{t('全部討論')}}</option><option v-for="(label,key) in contributionKinds" :value="key">{{t(label)}}</option></select></label><label v-if="kind==='partner'">{{t('找夥伴需求')}}<select v-model="need" :disabled="busy" @change="run(()=>load())"><option value="">{{t('全部需求')}}</option><option v-for="(label,key) in collaborationNeeds" :value="key">{{t(label)}}</option></select></label></div>
 <p v-if="!rows.length">{{t('這個階段還沒有分享，留下第一個點子吧。')}}</p>
 <article v-for="row in rows" :key="row.id" class="event-contribution"><span class="badge">{{t(contributionKinds[row.kind||'discussion'])}}</span><p><strong>{{row.nickname||t('創作者')}}</strong> · {{new Date(row.created_at).toLocaleString()}}</p><p class="event-text">{{row.content}}</p><div class="event-needs"><span class="badge" v-for="n in row.needs||[]" :key="n">{{t(collaborationNeeds[n])}}</span></div><p v-if="row.can_offer"><strong>{{t('我能提供')}}：</strong>{{row.can_offer}}</p><p v-if="row.availability"><strong>{{t('時間與集合安排')}}：</strong>{{row.availability}}</p><a v-if="/^https?:\/\//.test(row.work_url||'')" :href="row.work_url" target="_blank" rel="noopener noreferrer" class="link">{{t('查看共同創作成果')}} ↗</a><details v-if="row.creator_roles?.length"><summary>{{t('交流角色（輔助資訊）')}}</summary><CreatorRoleBadges :roles="row.creator_roles"/></details><button v-if="row.author_id===store.profile.id" class="link danger" :disabled="busy" @click="run(()=>remove(row))">{{t('刪除留言')}}</button></article>
 <div class="form-actions"><button :disabled="busy||!offset" @click="run(()=>load(offset-20))">{{t('上一頁留言')}}</button><button :disabled="busy||!more" @click="run(()=>load(offset+20))">{{t('下一頁留言')}}</button></div></section>
 <section class="panel"><h2>{{t('加入這場活動的共創')}}</h2><form @submit.prevent="run(send)"><fieldset :disabled="busy"><label>{{t('我要分享')}}<select v-model="draft.kind"><option v-for="(label,key) in contributionKinds" :value="key">{{t(label)}}</option></select></label><label>{{t('點子、需求或心得')}}<textarea v-model="draft.content" required maxlength="2000" rows="4" :placeholder="t('例如：想拍一支活動幕後短片，找人互拍；或分享這次完成的作品與合作經驗。')"></textarea></label>
 <template v-if="draft.kind==='partner'"><fieldset class="need-picker"><legend>{{t('這次想找什麼（可複選）')}}</legend><label v-for="(label,key) in collaborationNeeds" :key="key" class="check-label"><input type="checkbox" v-model="draft.needs" :value="key">{{t(label)}}</label></fieldset><label>{{t('我能提供')}}<textarea v-model="draft.can_offer" maxlength="1000" rows="2" :placeholder="t('例如：運鏡、剪輯、出鏡或器材')"></textarea></label><label>{{t('時間與集合安排')}}<input v-model="draft.availability" maxlength="200" :placeholder="t('例如：活動當天下午兩點，在入口集合')"></label></template>
 <label v-if="draft.kind==='result'">{{t('作品連結（選填）')}}<input type="url" v-model="draft.work_url" maxlength="1000" placeholder="https://"></label>
 <details><summary>{{t('交流角色（輔助資訊）')}}</summary><CreatorRoles v-model="draft.creator_roles" :disabled="busy"/></details><p class="review-help">{{t('只分享你願意讓會員看見的內容；私人報價與案件回顧不會自動帶入。')}}</p><button class="button" :disabled="busy||!draft.content.trim()">{{t('分享到活動')}}</button></fieldset></form></section>
 <p><RouterLink class="link" to="/community/members">{{t('會員與好友')}}</RouterLink> · <RouterLink class="link" :to="{path:'/community/discussions',query:{report:id}}">{{t('檢舉此活動或討論')}}</RouterLink></p>
 </template></div></template>
<style scoped>
.event-workspace{max-width:1000px}.event-workspace .panel{margin:20px 0}.event-workspace fieldset{min-width:0;border:0;padding:0}.event-workspace h1,.event-contribution p{overflow-wrap:anywhere}.event-text{white-space:pre-wrap;overflow-wrap:anywhere}.event-contribution{padding:22px 0;border-top:1px solid #dde3d7}.event-contribution details{margin:12px 0}.event-needs,.event-filters{display:flex;flex-wrap:wrap;gap:12px}.event-filters label{flex:1;min-width:180px}.private-bridge{border-left:4px solid #789459}.need-picker{margin:16px 0!important}.event-workspace .form-actions{flex-wrap:wrap}.event-workspace details{margin-top:12px}
</style>
