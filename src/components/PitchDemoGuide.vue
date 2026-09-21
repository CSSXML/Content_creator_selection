<script setup>
import {computed,watch} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {store} from '../store.js'
import {t} from '../localization.js'
import {pitchDemo,isPitchDemo,endPitchDemo,demoCategory} from '../pitch-demo.js'
import {offerShareCopy,stageCommunityShare} from '../community-share.js'
const route=useRoute(),router=useRouter()
const active=computed(()=>!route.meta.public&&!store.profile?.env_admin&&isPitchDemo(store.profile?.id))
watch(()=>store.profile?.id,(id)=>{if(pitchDemo.value&&id&&id!==pitchDemo.value.owner)endPitchDemo()})
const offer=computed(()=>store.data?.deals.find(d=>d.id===pitchDemo.value?.offerId))
const onOffer=computed(()=>/^\/(offers|deals)\//.test(route.path))
const hint=computed(()=>onOffer.value?'整理邀約、確認未知條款，再評估並儲存；分數依目前個人設定計算。':route.path==='/community/members'?'選擇真實會員；對方同意好友邀請後，才能展示私人留言。':demoCategory.value==='event'?'展示真實活動資訊；沒有活動時保留空白狀態，不建立假活動。':demoCategory.value==='create_together'?'展示找同行與共同創作的貼文；可填入示範草稿，不會自動發布。':'選擇要分享的條件並查看預覽；可保留報酬不公開。')
const step=computed(()=>onOffer.value?0:route.path==='/community/members'?4:demoCategory.value==='event'?2:demoCategory.value==='create_together'||demoCategory.value==='experience'?3:1)
const labels=['P5–6 · 邀約與評估','P7 · 選擇分享到社群','P8 · 活動與機會','P8 · 一起創作','P9 · 好友與私人留言']
const nextLabel=computed(()=>step.value===0?'下一步：選擇分享條件':step.value===1?'下一步：探索活動':step.value===2?'下一步：找人一起創作':step.value===3?'下一步：好友與私人留言':'完成示範')
function next(){if(step.value===0)return share();if(step.value===1)return go({path:'/community',query:{category:'event'}});if(step.value===2)return go({path:'/community',query:{category:'create_together'}});if(step.value===3)return go('/community/members');endPitchDemo()}
function scroll(selector){const el=document.querySelector(selector);if(el){el.scrollIntoView({behavior:'smooth',block:'start'});return true}return false}
async function go(target){if(!confirm(t('切換示範步驟會離開目前頁面，請先儲存需要保留的修改。繼續？')))return;await router.push(target)}
async function share(){if(!offer.value)return;if(!confirm(t('切換示範步驟會離開目前頁面，請先儲存需要保留的修改。繼續？')))return;const contact=store.data.sponsors.find(s=>s.id===offer.value.sponsor_id)||{};stageCommunityShare(store.profile.id,offerShareCopy(offer.value,contact));await router.push({path:'/community',query:{category:'pricing',compose:'1',share:'1'}})}
function review(){if(onOffer.value){if(!scroll('.offer-evaluation'))scroll('.offer-intake')}else if(pitchDemo.value?.offerId)go('/offers/'+pitchDemo.value.offerId)}
</script>
<template><section v-if="active" class="pitch-guide" :aria-label="t('簡報示範導覽')"><div class="pitch-heading"><strong>{{t('Solara Skin 簡報示範')}}</strong><button type="button" class="link" @click="endPitchDemo">{{t('結束示範導覽')}}</button></div><nav :aria-label="t('簡報示範步驟')"><button type="button" :class="{current:step===0}" :aria-current="step===0?'step':undefined" @click="review">{{t(labels[0])}}</button><button type="button" :class="{current:step===1}" :aria-current="step===1?'step':undefined" :disabled="!offer" @click="share">{{t(labels[1])}}</button><button type="button" :class="{current:step===2}" :aria-current="step===2?'step':undefined" @click="go({path:'/community',query:{category:'event'}})">{{t(labels[2])}}</button><button type="button" :class="{current:step===3}" :aria-current="step===3?'step':undefined" @click="go({path:'/community',query:{category:'create_together'}})">{{t(labels[3])}}</button><button type="button" :class="{current:step===4}" :aria-current="step===4?'step':undefined" @click="go('/community/members')">{{t(labels[4])}}</button></nav><div class="pitch-next"><div><strong>{{t('目前步驟')}}: {{t(labels[step])}}</strong><p>{{t(hint)}}</p></div><button type="button" class="button next-demo" :disabled="step===0&&!offer" @click="next">{{t(nextLabel)}} →</button></div><small v-if="!offer&&onOffer">{{t('先儲存示範邀約，即可繼續 P7。')}}</small></section></template>
<style scoped>
.pitch-guide{background:#f2f6ec;border-radius:10px;padding:18px!important;margin:18px 48px 0;padding:16px 0;border-block:1px solid var(--line);color:var(--green)}.pitch-heading{display:flex;justify-content:space-between;gap:16px;align-items:center}.pitch-heading strong{font-size:14px}.pitch-guide nav{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.pitch-guide nav button{border:1px solid var(--line);background:transparent;color:var(--green);padding:9px 12px;border-radius:6px;font-size:12px;min-height:40px}.pitch-guide nav button:disabled{opacity:.45}.pitch-guide p,.pitch-guide small{font-size:12px;color:var(--muted);margin:8px 0 0}@media(max-width:640px){.pitch-guide{background:#f2f6ec;border-radius:10px;padding:18px!important;margin:14px 20px 0}.pitch-heading{align-items:flex-start}}
.pitch-guide nav button.current{background:#193e33;color:#fff;border-color:#193e33;font-weight:700;box-shadow:0 0 0 2px #bacbaf}.pitch-next{display:flex;align-items:center;justify-content:space-between;gap:18px;border-top:1px solid #cfdcc3;padding-top:14px}.pitch-next strong{font-size:13px}.pitch-next .next-demo{background:#f4cf79;color:#253a35;white-space:normal;min-width:170px;font-weight:700}.pitch-next .next-demo:disabled{opacity:.5}@media(max-width:640px){.pitch-next{align-items:stretch;flex-direction:column}}
</style>
