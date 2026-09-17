<script setup>
import {ref,onMounted} from 'vue'
import {api} from '../store.js'
import {t} from '../localization.js'
import CreatorRoles from './CreatorRoles.vue'
import CreatorRoleBadges from './CreatorRoleBadges.vue'
const props=defineProps({eventId:{type:String,required:true}})
const data=ref(null),roles=ref([]),status=ref('interested'),offset=ref(0),busy=ref(false),error=ref('')
const call=(action,input)=>api('/forum/'+action,{method:'POST',body:JSON.stringify({post_id:props.eventId,...input})})
async function load(page=0){data.value=await call('attendees',{status:status.value,offset:page});roles.value=[...(data.value.my_roles||[])];offset.value=page}
async function run(fn){if(busy.value)return;busy.value=true;error.value='';try{await fn()}catch(e){error.value=e.message}finally{busy.value=false}}
async function save(value){await call('attendance',{status:value,creator_roles:roles.value});if(value)status.value=value;await load()}
onMounted(()=>run(()=>load()))
</script>
<template><section class="event-participation">
 <h2>{{t('參與這場活動')}}</h2><p>{{t('選擇狀態後，暱稱與本次角色會顯示給登入會員。這不是正式報名，可隨時移除。')}}</p>
 <p v-if="error" role="alert" class="alert error">{{t(error)}}</p>
 <template v-if="data">
 <p v-if="data.interested_count||data.going_count" class="attendance-counts">{{t('{0} 人有興趣',[data.interested_count])}} · {{t('{0} 人將參加',[data.going_count])}}</p><p v-else>{{t('還沒有人分享參與意願。')}}</p>
 <p role="status">{{t('我的狀態')}}：{{t(data.my_status==='going'?'將參加':data.my_status==='interested'?'有興趣':'尚未選擇')}}</p>
 <details><summary>{{t('本次參與角色（選填）')}}</summary><CreatorRoles v-model="roles" :disabled="busy"/><button v-if="data.my_status" class="link" :disabled="busy" @click="run(()=>save(data.my_status))">{{t('保存本次角色')}}</button></details>
 <div class="form-actions"><button class="button secondary" :aria-pressed="data.my_status==='interested'" :disabled="busy" @click="run(()=>save('interested'))">{{t('有興趣')}}</button><button class="button secondary" :aria-pressed="data.my_status==='going'" :disabled="busy" @click="run(()=>save('going'))">{{t('將參加')}}</button><button v-if="data.my_status" class="link" :disabled="busy" @click="run(()=>save(null))">{{t('移除參與狀態')}}</button></div>
 <div class="form-actions"><button class="button secondary" :aria-pressed="status==='interested'" :disabled="busy" @click="status='interested';run(()=>load())">{{t('有興趣的創作者')}}</button><button class="button secondary" :aria-pressed="status==='going'" :disabled="busy" @click="status='going';run(()=>load())">{{t('將參加的創作者')}}</button></div>
 <p v-if="!data.members.length">{{t('目前沒有公開分享此狀態的創作者。')}}</p><ul class="attendee-list"><li v-for="member in data.members.slice(0,20)" :key="member.id"><strong>{{member.nickname||t('創作者')}}</strong><CreatorRoleBadges :roles="member.creator_roles"/></li></ul>
 <div class="form-actions"><button :disabled="busy||!offset" @click="run(()=>load(offset-20))">{{t('上一頁')}}</button><button :disabled="busy||data.members.length<=20" @click="run(()=>load(offset+20))">{{t('下一頁')}}</button></div>
 </template><button class="link" :disabled="busy" @click="run(()=>load(offset))">{{t('重新整理')}}</button>
</section></template>
<style scoped>.event-participation{margin:24px 0;padding:20px;border:1px solid var(--line);border-radius:10px}.event-participation .form-actions{flex-wrap:wrap;margin:16px 0}.event-participation button[aria-pressed=true]{background:#eaf1df;border-color:#91a879;color:var(--green)}.attendee-list{list-style:none;padding:0}.attendee-list li{padding:12px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}.event-participation details{margin:16px 0}</style>
