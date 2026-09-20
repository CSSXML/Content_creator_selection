<script setup>
import {computed,watch} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {store} from '../store.js'
import {t} from '../localization.js'
import {pitchDemo,isPitchDemo,endPitchDemo} from '../pitch-demo.js'
import {offerShareCopy,stageCommunityShare} from '../community-share.js'
const route=useRoute(),router=useRouter()
const active=computed(()=>!route.meta.public&&!store.profile?.env_admin&&isPitchDemo(store.profile?.id))
watch(()=>store.profile?.id,(id)=>{if(pitchDemo.value&&id&&id!==pitchDemo.value.owner)endPitchDemo()})
const offer=computed(()=>store.data?.deals.find(d=>d.id===pitchDemo.value?.offerId))
const onOffer=computed(()=>/^\/(offers|deals)\//.test(route.path))
const hint=computed(()=>onOffer.value?'整理邀約、確認未知條款，再評估並儲存；分數依目前個人設定計算。':route.path==='/community/members'?'選擇真實會員；對方同意好友邀請後，才能展示私人留言。':route.query.category==='event'?'展示真實活動資訊；沒有活動時保留空白狀態，不建立假活動。':route.query.category==='create_together'?'展示找同行與共同創作的貼文；可填入示範草稿，不會自動發布。':'選擇要分享的條件並查看預覽；可保留報酬不公開。')
function scroll(selector){const el=document.querySelector(selector);if(el){el.scrollIntoView({behavior:'smooth',block:'start'});return true}return false}
async function go(target){if(!confirm(t('切換示範步驟會離開目前頁面，請先儲存需要保留的修改。繼續？')))return;await router.push(target)}
async function share(){if(!offer.value)return;if(!confirm(t('切換示範步驟會離開目前頁面，請先儲存需要保留的修改。繼續？')))return;const contact=store.data.sponsors.find(s=>s.id===offer.value.sponsor_id)||{};stageCommunityShare(store.profile.id,offerShareCopy(offer.value,contact));await router.push({path:'/community',query:{category:'pricing',compose:'1',share:'1'}})}
function review(){if(onOffer.value){if(!scroll('.offer-evaluation'))scroll('.offer-intake')}else if(pitchDemo.value?.offerId)go('/offers/'+pitchDemo.value.offerId)}
</script>
<template><section v-if="active" class="pitch-guide" :aria-label="t('簡報示範導覽')"><div class="pitch-heading"><strong>{{t('Solara Skin 簡報示範')}}</strong><button type="button" class="link" @click="endPitchDemo">{{t('結束示範導覽')}}</button></div><nav :aria-label="t('簡報示範步驟')"><button type="button" @click="review">P5–6 · {{t('邀約與評估')}}</button><button type="button" :disabled="!offer" @click="share">P7 · {{t('選擇分享到社群')}}</button><button type="button" @click="go({path:'/community',query:{category:'event'}})">P8 · {{t('活動與機會')}}</button><button type="button" @click="go({path:'/community',query:{category:'create_together'}})">P8 · {{t('一起創作')}}</button><button type="button" @click="go('/community/members')">P9 · {{t('好友與私人留言')}}</button></nav><p>{{t(hint)}}</p><small v-if="!offer&&onOffer">{{t('先儲存示範邀約，即可繼續 P7。')}}</small></section></template>
<style scoped>
.pitch-guide{margin:18px 48px 0;padding:16px 0;border-block:1px solid var(--line);color:var(--green)}.pitch-heading{display:flex;justify-content:space-between;gap:16px;align-items:center}.pitch-heading strong{font-size:14px}.pitch-guide nav{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.pitch-guide nav button{border:1px solid var(--line);background:transparent;color:var(--green);padding:9px 12px;border-radius:6px;font-size:12px;min-height:40px}.pitch-guide nav button:disabled{opacity:.45}.pitch-guide p,.pitch-guide small{font-size:12px;color:var(--muted);margin:8px 0 0}@media(max-width:640px){.pitch-guide{margin:14px 20px 0}.pitch-heading{align-items:flex-start}}
</style>
