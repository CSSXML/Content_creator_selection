<script setup>
import {t as _t} from '../localization.js'
import {ref,onMounted,onUnmounted} from 'vue'
import {api,run,store,refresh} from '../store.js'
const props=defineProps({dealId:String,avatar:Boolean}),rows=ref([])
const path=props.avatar?'/me/avatar':`/deals/${props.dealId}/photos`
async function load(){rows.value=await api(path)}
onMounted(()=>run(load))
const timer=setInterval(()=>load().catch(()=>{}),50000);onUnmounted(()=>clearInterval(timer))
async function upload(e){const file=e.target.files[0];if(!file)return;await run(async()=>{if(file.size>2000000)throw new Error('每張照片最多 2,000,000 bytes。');await api(path,{method:'POST',body:file,headers:{'Content-Type':file.type}});if(props.avatar)await refresh();await load();store.notice='照片已更新。'});e.target.value=''}
async function remove(row){if(!confirm(_t('確定刪除此照片？')))return;await run(async()=>{await api(path+(props.avatar?'':'/'+row.id),{method:'DELETE'});if(props.avatar)await refresh();await load()})}
</script>
<template><section class="panel"><div class="section-heading"><div><h2>{{avatar?_t("會員大頭照"):_t("產品照片")}}</h2><p class="muted">{{_t("{0} · 每張 2 MB 以內 · JPEG / PNG / WebP", [avatar?_t("保留一張目前頭像"):_t("每案最多 4 張")])}}</p></div><label class="button secondary upload">＋ {{avatar?_t("更換"):_t("上傳")}}<input type="file" accept="image/jpeg,image/png,image/webp" :disabled="store.loading || (!avatar&&rows.length>=4)" @change="upload"></label></div><div class="photos"><figure v-for="row in rows" :key="row.id"><img v-if="row.url" :src="row.url" :alt="avatar?_t(&quot;會員頭像&quot;):_t(&quot;產品照片&quot;)" :class="{round:avatar}"><div v-else class="photo-pending">{{_t("上傳未完成")}}</div><button class="link danger" @click="remove(row)">{{_t("刪除")}}</button></figure><p v-if="!rows.length" class="muted">{{_t("尚未上傳照片。")}}</p></div></section></template>
