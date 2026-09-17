<script setup>
import {ref,watch} from 'vue'
import {api} from '../store.js'
import {t} from '../localization.js'
const props=defineProps({eventId:{type:String,required:true}}),event=ref(null),failed=ref(false)
watch(()=>props.eventId,async(id,old,onCleanup)=>{let current=true;onCleanup(()=>{current=false});event.value=null;failed.value=false;try{const value=await api('/forum/get',{method:'POST',body:JSON.stringify({post_id:id})});if(current)event.value=value}catch{if(current)failed.value=true}},{immediate:true})
</script>
<template><p><RouterLink v-if="event" class="link" :to="'/community/events/'+eventId">{{t('關聯活動')}}：{{event.event_name||event.title}}</RouterLink><span v-else>{{t(failed?'關聯活動目前無法讀取。':'正在載入關聯活動…')}}</span></p></template>
