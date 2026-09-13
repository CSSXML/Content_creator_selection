<script setup>
import {t as _t} from '../localization.js'
import {ref,onMounted} from 'vue'
import {api,store} from '../store.js'
const query=ref(''),results=ref([]),relations=ref([]),searched=ref(false),busy=ref(false),error=ref(''),notice=ref('')
const searchOffset=ref(0),listOffset=ref(0),searchMore=ref(false),listMore=ref(false)
const selected=ref(null),messages=ref([]),older=ref(false),draft=ref('')
const drafts=new Map(),sendIds=new Map()
const call=(action,input={})=>api('/community/'+action,{method:'POST',body:JSON.stringify(input)})
async function run(fn){if(busy.value)return;busy.value=true;error.value='';notice.value='';try{await fn()}catch(e){error.value=e.message}finally{busy.value=false}}
async function loadList(offset=listOffset.value){const rows=await call('list',{offset});relations.value=rows.slice(0,20);listMore.value=rows.length>20;listOffset.value=offset}
async function search(offset=0){const rows=await call('search',{query:query.value,offset});results.value=rows.slice(0,20);searchMore.value=rows.length>20;searchOffset.value=offset;searched.value=true}
async function refresh(){await loadList();if(searched.value&&query.value.trim())await search(searchOffset.value)}
async function request(member){await call('request',{member_id:member.id});notice.value='好友邀請已送出。';await refresh()}
async function respond(member,accept){await call('respond',{friendship_id:member.friendship_id,accept});notice.value=accept?'已成為好友，可以互相留言。':'已婉拒邀請。';await refresh()}
async function readMessages(before){const rows=await call('messages',{friendship_id:selected.value.friendship_id,...(before?{before}:{})});older.value=rows.length>50;const batch=rows.slice(0,50).reverse();messages.value=before?[...batch,...messages.value]:batch}
async function open(member){if(selected.value)drafts.set(selected.value.friendship_id,draft.value);selected.value=member;draft.value=drafts.get(member.friendship_id)||'';messages.value=[];await readMessages()}
async function send(){const id=selected.value.friendship_id,content=draft.value.trim();if(!content)return;const previous=sendIds.get(id);const client_id=previous?.content===content?previous.client_id:crypto.randomUUID();sendIds.set(id,{content,client_id});await call('send',{friendship_id:id,content,client_id});draft.value='';drafts.delete(id);sendIds.delete(id);notice.value='留言已送出。';await readMessages()}
const label=m=>m.status==='accepted'?'已是好友':m.status==='declined'?'邀請未獲同意':m.requester_id===store.profile.id?'等待對方同意':'邀請你成為好友'
onMounted(()=>run(()=>loadList()))
</script>
<template><div class="page narrow"><p class="eyebrow">CREATOR COMMUNITY</p><h1>{{_t("會員與好友")}}</h1><p class="muted">{{_t("搜尋創作者，對方同意好友邀請後，即可互相留言。")}}</p>
<p v-if="error" class="alert error" role="alert">{{_t(error)}}</p><p v-if="notice" class="alert success" role="status">{{_t(notice)}}</p>
<section class="panel"><h2>{{_t("搜尋會員")}}</h2><form @submit.prevent="run(()=>search())"><label>{{_t("帳號名稱或暱稱")}}<input v-model="query" required maxlength="100" :placeholder="_t(&quot;輸入帳號名稱或暱稱&quot;)"></label><button class="button" :disabled="busy||!query.trim()">{{_t("搜尋")}}</button></form>
<p v-if="searched&&!results.length" class="muted">{{_t("找不到符合的會員。")}}</p>
<article v-for="member in results" :key="member.id" class="record-row community-member"><div><strong>{{member.nickname||member.username}}</strong><small>{{_t("@{0} · 粉絲 {1} · {2}", [member.username, member.follower_count==null?_t("未設定"):member.follower_count.toLocaleString(), member.platform||_t("主要平台未設定")])}}</small></div><button v-if="!member.status" class="button secondary" :disabled="busy" @click="run(()=>request(member))">{{_t("加入朋友")}}</button><span v-else class="badge">{{_t(label(member))}}</span></article>
<div v-if="searched" class="form-actions"><button class="link" :disabled="busy||!searchOffset" @click="run(()=>search(searchOffset-20))">{{_t("上一頁搜尋結果")}}</button><button class="link" :disabled="busy||!searchMore" @click="run(()=>search(searchOffset+20))">{{_t("下一頁搜尋結果")}}</button></div></section>
<section class="panel"><div class="section-heading"><h2>{{_t("好友與邀請")}}</h2><button class="link" :disabled="busy" @click="run(refresh)">{{_t("重新整理好友")}}</button></div><p v-if="!relations.length" class="muted">{{_t("目前沒有好友或待處理邀請。")}}</p>
<article v-for="member in relations" :key="member.friendship_id" class="record-row community-member"><div><strong>{{member.nickname||member.username}} <small>@{{member.username}}</small></strong><small>{{_t("{0} · 粉絲 {1} · {2}", [_t(label(member)), member.follower_count==null?_t("未設定"):member.follower_count.toLocaleString(), member.platform||_t("主要平台未設定")])}}</small></div><button v-if="member.status==='accepted'" class="button secondary" :disabled="busy" @click="run(()=>open(member))">{{_t("留言")}}</button><div v-else-if="member.requester_id!==store.profile.id" class="form-actions"><button class="button" :disabled="busy" @click="run(()=>respond(member,true))">{{_t("同意")}}</button><button class="button secondary" :disabled="busy" @click="run(()=>respond(member,false))">{{_t("婉拒")}}</button></div></article>
<div class="form-actions"><button class="link" :disabled="busy||!listOffset" @click="run(()=>loadList(listOffset-20))">{{_t("上一頁好友")}}</button><button class="link" :disabled="busy||!listMore" @click="run(()=>loadList(listOffset+20))">{{_t("下一頁好友")}}</button></div></section>
<section v-if="selected" class="panel" :aria-label="_t(&quot;好友留言&quot;)"><div class="section-heading"><h2>{{_t("與 {0} 的留言", [selected.nickname||selected.username])}}</h2><button class="link" :disabled="busy" @click="run(()=>readMessages())">{{_t("重新整理留言")}}</button></div><button v-if="older" class="link" :disabled="busy" @click="run(()=>readMessages(messages[0].id))">{{_t("載入更早留言")}}</button><p v-if="!messages.length" class="muted">{{_t("還沒有留言，打聲招呼吧。")}}</p><article v-for="message in messages" :key="message.id" class="note"><small>{{message.sender_id===store.profile.id?_t("你"):selected.nickname||selected.username}} · {{new Date(message.created_at).toLocaleString()}}</small><p class="community-message">{{message.content}}</p></article><form @submit.prevent="run(send)"><label>{{_t("留言內容")}}<textarea v-model="draft" required maxlength="2000" rows="3" :placeholder="_t(&quot;寫下想對朋友說的話&quot;)"></textarea></label><button class="button" :disabled="busy||!draft.trim()">{{_t("送出留言")}}</button></form></section>
</div></template>
