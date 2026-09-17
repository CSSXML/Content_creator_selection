<script setup>
import {t} from '../localization.js'
defineProps({eventId:{type:String,required:true}})
</script>
<template><div class="event-connections form-actions"><RouterLink class="button secondary" :to="{path:'/community',query:{category:'create_together',event:eventId}}">{{t('尋找一起創作的夥伴')}}</RouterLink><RouterLink class="button" :to="{path:'/community',query:{category:'create_together',event:eventId,compose:'1'}}">{{t('建立共創貼文')}}</RouterLink><RouterLink class="link" :to="{path:'/community',query:{category:'experience',event:eventId}}">{{t('查看活動經驗')}}</RouterLink><RouterLink class="link" :to="{path:'/community',query:{category:'experience',event:eventId,compose:'1'}}">{{t('分享活動經驗')}}</RouterLink></div></template>
<style scoped>.event-connections{flex-wrap:wrap;margin:20px 0}</style>
