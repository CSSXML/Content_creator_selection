<script setup>
import {t as _t} from '../localization.js'
import {ref,onMounted} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {store,api,save,run,refresh,loadProfile} from '../store.js'
const route=useRoute(),router=useRouter(),identifier=ref(''),password=ref(''),code=ref(''),email=ref(''),challenge=ref(null),confirm=ref('')
const mode=route.path,isLogin=['/login','/admin-login'].includes(mode)
const challengeLoading=ref(false),challengeError=ref('')
async function newChallenge(){
 if(challengeLoading.value)return
 challenge.value=null;code.value='';challengeError.value='';challengeLoading.value=true
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000)
 try {
  const result=await api('/auth/challenge',{signal:controller.signal,cache:'no-store'})
  if(!result?.id || !result?.image?.startsWith('data:image/svg+xml;base64,'))throw new Error('驗證碼服務回應格式不正確，請確認 Worker 已部署。')
  challenge.value=result
 } catch(e) {
  challengeError.value=e.name==='AbortError'?'取得驗證碼逾時，請重試。':e.message
 } finally {clearTimeout(timer);challengeLoading.value=false}
}
function imageFailed(){challenge.value=null;challengeError.value='驗證碼圖片載入失敗，請重新取得。'}
onMounted(()=>run(async()=>{
 if(mode==='/login') await newChallenge()
 if(mode==='/auth/callback') {
  const p=new URLSearchParams(location.hash.slice(1));history.replaceState(null,'','/auth/callback')
  await save('/auth/verify',{token_hash:p.get('token_hash'),type:p.get('type')});await router.replace('/set-password')
 }
}))
async function submit(){await run(async()=>{
 if(mode==='/admin-login') {await save('/auth/admin-login',{identifier:identifier.value,password:password.value});store.data=null;await loadProfile();await router.push('/admin/database')}
 else if(mode==='/login') {
  if(!challenge.value) throw new Error('請先取得驗證數字。')
  try {await save('/auth/login',{identifier:identifier.value,password:password.value,challenge_id:challenge.value.id,code:code.value});store.data=null;await loadProfile();await router.push('/dashboard')}
  catch(e) {await newChallenge();throw e}
 } else if(mode==='/forgot-password') {const r=await save('/auth/password-reset',{email:email.value});store.notice=r.message}
 else {if(password.value!==confirm.value) throw new Error('兩次密碼不一致。');await save('/auth/password',{password:password.value});store.notice='密碼已更新。';store.data=null;await loadProfile();await router.push('/dashboard')}
})}
</script>
<template><div class="auth-layout"><section class="auth-story"><RouterLink class="brand" to="/login"><span class="brand-icon">c.</span> counter</RouterLink><div><p class="eyebrow light">MADE FOR INDEPENDENT CREATORS</p><h1>{{_t("好合作，")}}<br>{{_t("從清楚的")}}<br><i>{{_t("判斷開始。")}}</i></h1><p>{{_t("把邀約、條件與你的標準放在一起。")}}<br>{{_t("下一個決定，由你掌握。")}}</p></div><small>YOUR WORK. YOUR WORTH. YOUR CALL.</small></section>
<section class="auth-form"><div class="auth-box"><p class="eyebrow">{{mode==='/login'?'FOR CREATORS':'WELCOME TO YOUR WORKSPACE'}}</p><h2>{{isLogin?(mode==='/admin-login'?_t("管理者登入"):_t("會員登入頁標題")):mode==='/forgot-password'?_t("忘記密碼"):mode==='/auth/callback'?_t("正在驗證連結"):_t("設定你的密碼")}}</h2><p class="muted">{{mode==='/admin-login'?_t("登入管理後台，查看系統狀態與管理會員。"):mode==='/login'?_t("登入，繼續整理你的品牌合作。"):_t("使用你綁定的 Email 完成帳號驗證。")}}</p>
<form v-if="mode!=='/auth/callback'" @submit.prevent="submit">
 <label v-if="isLogin">{{mode==='/admin-login'?_t("管理者帳號"):_t("帳號或 Email")}}<input v-model="identifier" required autocomplete="username" :placeholder="_t(&quot;輸入帳號或 Email&quot;)"></label>
 <label v-if="mode==='/forgot-password'">Email<input v-model="email" type="email" autocomplete="email" required></label>
 <template v-else><label>{{_t("密碼")}}<input v-model="password" type="password" :autocomplete="isLogin?'current-password':'new-password'" :minlength="isLogin?1:12" required></label><label v-if="mode==='/set-password'">{{_t("再次輸入密碼")}}<input v-model="confirm" type="password" autocomplete="new-password" minlength="12" maxlength="72" required></label></template>
 <template v-if="mode==='/login'"><div class="captcha" :aria-busy="challengeLoading"><img v-if="challenge" :src="challenge.image" @error="imageFailed" :alt="_t(&quot;登入驗證數字，請輸入圖片中六位數字&quot;)"><span v-else role="status">{{challengeLoading?_t("六位數字驗證碼載入中…"):_t("驗證碼尚未取得")}}</span><button type="button" class="link" :disabled="challengeLoading || store.loading" @click="newChallenge">{{challengeLoading?_t("載入中…"):challenge?_t("換一組"):_t("重新取得")}}</button></div><p v-if="challengeError" class="captcha-error" role="alert">{{challengeError}}</p><label>{{_t("圖片中的六位數字")}}<input v-model="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" required :placeholder="_t(&quot;包含開頭的 0&quot;)"></label></template>
 <button class="button full" :disabled="store.loading || (mode==='/login' && (!challenge || challengeLoading))">{{isLogin?_t("登入工作空間 →"):mode==='/forgot-password'?_t("寄送重設信"):_t("儲存密碼")}}</button>
</form><RouterLink v-if="mode==='/login'" class="auth-link admin-login-link" to="/admin-login">{{_t("系統管理員登入 →")}}</RouterLink><RouterLink v-if="mode==='/login'" class="auth-link" to="/forgot-password">{{_t("忘記密碼？")}}</RouterLink><RouterLink v-else class="auth-link" to="/login">{{_t("返回登入")}}</RouterLink><RouterLink v-if="store.profile?.role==='admin'" class="auth-link" to="/admin/database">{{_t("前往 Supabase 狀態與維護")}}</RouterLink><div class="auth-foot">{{_t("採邀請制 · 請聯絡管理者建立帳號")}}</div></div></section></div></template>
<style scoped>
.admin-login-link{font-size:12px;color:var(--muted);font-weight:400}
.captcha-error{color:#9c2929;background:#fff0ef;padding:12px;border-radius:8px;font-size:14px;overflow-wrap:anywhere}
.captcha span{flex:1;min-width:0;font-size:14px;padding:16px 0}
</style>
