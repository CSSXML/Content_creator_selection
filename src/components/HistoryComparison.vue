<script setup>
import {computed} from 'vue'
import {t} from '../localization.js'
import {achievementOptions,returnOptions} from '../../shared/opportunities.js'
import {compareOffer} from '../../shared/comparison.js'
const props=defineProps({current:Object,previous:Object,outcome:Object})
const comparison=computed(()=>compareOffer(props.current,props.previous,props.outcome))
</script>
<template>
 <section class="history-differences" :aria-label="t('重要差異')">
  <h4>{{t('重要差異')}}</h4><p>{{t(comparison.price)}}</p>
  <p v-if="previous.status==='declined'">{{t('這是婉拒紀錄，可參考條件與理由，不代表實際合作結果。')}}</p>
  <ul><li v-for="d in comparison.differences" :key="d.key"><strong>{{t(d.label)}}</strong>：{{t(d.before)}} → {{t(d.after)}}<span v-if="d.missing"> · {{t('本次待確認')}}</span></li></ul>
  <p v-if="!comparison.differences.length">{{t('已記錄的比較欄位相同，仍請核對完整邀約。')}}</p>
  <p v-if="comparison.learning"><strong>{{t('上次給自己的提醒')}}：</strong>{{comparison.learning}}</p>
  <template v-if="previous.status==='collaborated'&&outcome?.creative_review"><h4>{{t('過去的創作與關係成果')}}</h4><p>{{t('作品完成')}}：{{t(achievementOptions[outcome.creative_review.completed_work]||'尚未確認')}} · {{t('找到夥伴')}}：{{t(achievementOptions[outcome.creative_review.found_partner]||'尚未確認')}}</p><p>{{t('再參加意願')}}：{{t(returnOptions[outcome.creative_review.would_return]||'尚未決定')}}</p><p v-if="outcome.creative_review.lesson">{{outcome.creative_review.lesson}}</p></template>
 </section>
</template>
<style scoped>
.history-differences{margin:16px 0;padding:16px;background:var(--bg,#f6f5f1);border:1px solid #deded5;border-radius:12px;overflow-wrap:anywhere}.history-differences h4{margin:0 0 8px}.history-differences ul{padding-left:20px}.history-differences li{margin:8px 0}
</style>
