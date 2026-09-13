<script setup>
import {ref,computed,onMounted} from 'vue'
import {onBeforeRouteLeave} from 'vue-router'
import defaults from '../../mutilang.json'
import {translationCatalog,mergeCatalog} from '../../shared/translations.js'
import {api,save} from '../store.js'
import {t,applyTranslations} from '../localization.js'
const draft=ref(structuredClone(defaults)),revision=ref(0),query=ref(''),page=ref(0),busy=ref(false),loaded=ref(false),error=ref(''),notice=ref(''),dirty=ref(false),upload=ref(null)
const keys=computed(()=>Object.keys(draft.value.locales['zh-TW']).filter(key=>[key,draft.value.locales['zh-TW'][key],draft.value.locales.en[key]].some(v=>v.toLowerCase().includes(query.value.toLowerCase())))),visible=computed(()=>keys.value.slice(page.value*30,page.value*30+30))
async function work(fn){if(busy.value)return;busy.value=true;error.value='';notice.value='';try{await fn()}catch(e){error.value=e.issues||e instanceof SyntaxError?'語系檔案格式不正確，請確認版本、中英文鍵值與參數標記。':e.message}finally{busy.value=false}}
async function load(){if(dirty.value&&!confirm(t('尚未儲存的語系修改將被取代，確定重新載入？')))return;const data=await api('/admin/translations');draft.value=mergeCatalog(defaults,translationCatalog.parse(data.catalog));revision.value=data.revision;loaded.value=true;dirty.value=false;page.value=0}
async function publish(){const catalog=translationCatalog.parse(draft.value);const result=await save('/admin/translations',{revision:revision.value,catalog},'PUT');revision.value=result.revision;applyTranslations(result.catalog,result.revision);dirty.value=false;notice.value='語系已儲存，重新載入頁面即可取得最新詞語。'}
async function importFile(event){const file=event.target.files?.[0];event.target.value='';if(!file)return;await work(async()=>{if(file.size>2000000)throw Error(t('語系檔案不可超過 2 MB。'));const value=translationCatalog.parse(JSON.parse(await file.text()));if(dirty.value&&!confirm(t('載入檔案會取代尚未儲存的修改，是否繼續？')))return;draft.value=mergeCatalog(defaults,value);dirty.value=true;page.value=0;notice.value='檔案已載入草稿，按儲存後才會生效。'})}
function download(){const blob=new Blob([JSON.stringify(draft.value,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='mutilang.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
onBeforeRouteLeave(()=>!dirty.value||confirm(t('語系修改尚未儲存，確定離開？')))
onMounted(()=>work(load))
</script>
<template><div class="page"><p class="eyebrow">LANGUAGE SETTINGS</p><h1>{{t('語系管理')}}</h1><p class="muted">{{t('載入 mutilang.json 或直接修改中英文詞語。儲存後套用至所有會員與管理者介面。')}}</p>
<p v-if="error" class="alert error" role="alert">{{t(error)}}</p><p v-if="notice" class="alert success" role="status">{{t(notice)}}</p>
<div class="form-actions"><button class="button secondary" :disabled="busy" @click="work(load)">{{t('重新載入')}}</button><button class="button secondary" :disabled="busy||!loaded" @click="upload.click()">{{t('載入 JSON')}}</button><input ref="upload" style="display:none" type="file" accept=".json,application/json" hidden @change="importFile"><button class="button secondary" :disabled="busy||!loaded" @click="download">{{t('匯出 mutilang.json')}}</button><button class="button" :disabled="busy||!loaded||!dirty" @click="work(publish)">{{t('儲存語系')}}</button></div>
<section v-if="loaded" class="panel"><p>{{t('版本 {0} · {1} 項詞語',[revision,keys.length])}} <span v-if="dirty" class="badge">{{t('尚未儲存')}}</span></p><label>{{t('搜尋詞語')}}<input v-model="query" type="search" @input="page=0"></label><p class="muted">{{t('保留 {0} 等參數標記；這些位置會顯示數量或會員資料。文字以純文字呈現，不支援 HTML。')}}</p>
<div v-for="key in visible" :key="key" class="translation-row"><details><summary>{{t('詞語鍵值')}}</summary><code>{{key}}</code></details><label>中文<textarea v-model="draft.locales['zh-TW'][key]" :aria-label="'中文 — '+key" rows="2" @input="dirty=true"/></label><label>English<textarea v-model="draft.locales.en[key]" :aria-label="'English — '+key" rows="2" @input="dirty=true"/></label></div>
<p v-if="!keys.length">{{t('沒有符合的詞語。')}}</p><div class="form-actions"><button class="link" :disabled="page===0" @click="page--">{{t('上一頁')}}</button><span>{{page+1}} / {{Math.max(1,Math.ceil(keys.length/30))}}</span><button class="link" :disabled="(page+1)*30>=keys.length" @click="page++">{{t('下一頁')}}</button></div></section></div></template>
