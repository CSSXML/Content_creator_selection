<script setup>
import {computed,ref,watch} from 'vue'
import {useRouter} from 'vue-router'
import {api,store} from '../store.js'
import {t} from '../localization.js'
import {offerShareCopy,shareableBrand,stageCommunityShare} from '../community-share.js'
const props=defineProps({model:{type:Object,required:true},contact:{type:Object,default:()=>({})}})
const router=useRouter(),brand=computed(()=>shareableBrand(props.contact)),count=ref(null),error=ref(false),loading=ref(false)
watch(brand,async(value,old,onCleanup)=>{
 let current=true;onCleanup(()=>{current=false});count.value=null;error.value=false;loading.value=!!value
 if(!value)return
 try{const result=await api('/forum/brand-context',{method:'POST',body:JSON.stringify({brand:value})});if(!Number.isSafeInteger(result.count)||result.count<0)throw Error('Invalid count');if(current)count.value=result.count}catch{if(current)error.value=true}finally{if(current)loading.value=false}
},{immediate:true})
function share(terms){stageCommunityShare(store.profile.id,terms?offerShareCopy(props.model,props.contact):{brand_name:brand.value,fields:[]});router.push({path:'/community',query:{category:'pricing',compose:'1',share:'1'}})}
</script>
<template><aside class="deal-community-context" :aria-label="t('社群交流參考')">
 <h3>{{t('社群交流參考')}}</h3><p v-if="loading">{{t('正在查詢品牌討論…')}}</p><p v-else-if="error">{{t('目前無法載入社群討論，不影響你的評估。')}}</p><p v-else-if="!brand">{{t('選擇品牌後，可查看相關社群討論。')}}</p>
 <template v-else-if="count!==null"><p v-if="count">{{t('{0} 則創作者討論提及 {1}。',[count,brand])}}</p><p v-else>{{t('目前還沒有關於這個品牌的創作者討論。')}}</p><RouterLink v-if="count" class="link" :to="{path:'/community',query:{category:'pricing',brand,brand_exact:'1'}}">{{t('查看相關討論')}} →</RouterLink></template>
 <div v-if="brand" class="ask-community"><button type="button" class="link" @click="share(false)">{{t('詢問社群')}} →</button><small>{{t('只帶入品牌名稱，問題由你撰寫。')}}</small></div><div class="share-experience"><button type="button" class="link" @click="share(true)">{{t('向社群分享合作經驗')}}</button><small>{{t('分享為選填；請先儲存私人案件的修改。下一步可選擇與編輯分享內容，不會自動發布。')}}</small></div>
</aside></template>
<style scoped>.deal-community-context{margin:24px 0;padding:20px 0;border-top:1px solid var(--line);font-size:13px}.deal-community-context h3{font-size:15px;margin:0 0 10px}.ask-community,.share-experience{margin-top:20px;display:flex;flex-direction:column;align-items:flex-start;gap:8px}.ask-community small,.share-experience small{color:var(--muted)}</style>
