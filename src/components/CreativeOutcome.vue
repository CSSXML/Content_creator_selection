<script setup>
import {t} from '../localization.js'
import {achievementOptions,returnOptions} from '../../shared/opportunities.js'
defineProps({model:Object})
const fields={completed_work:'想拍的作品完成了嗎？',found_partner:'找到合適的互拍或共創夥伴了嗎？',creative_space:'活動提供足夠的創作空間嗎？'}
</script>
<template><section class="creative-outcome"><h3>{{t('創作與關係回顧（私人）')}}</h3><label v-for="(label,key) in fields" :key="key">{{t(label)}}<select v-model="model[key]" :aria-label="t(label)"><option v-for="(name,value) in achievementOptions" :value="value">{{t(name)}}</option></select></label><label>{{t('相同條件下，還想參加嗎？')}}<select v-model="model.would_return" :aria-label="t('相同條件下，還想參加嗎？')"><option v-for="(name,value) in returnOptions" :value="value">{{t(name)}}</option></select></label><label>{{t('私人作品連結（選填）')}}<input type="url" v-model="model.work_url" maxlength="1000" placeholder="https://"></label><label>{{t('留給下次的創作與合作提醒')}}<textarea v-model="model.lesson" maxlength="3000" rows="3"></textarea></label><p class="review-help">{{t('這些結果只保存在私人案件。想分享給同行，請前往活動另行撰寫作品與心得。')}}</p></section></template>
<style scoped>.creative-outcome{margin:20px 0;padding:20px;border:1px solid #d8dfd0;border-radius:12px}</style>
