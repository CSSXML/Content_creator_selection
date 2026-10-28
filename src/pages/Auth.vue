<script setup>
import {t as _t} from '../localization.js'
import {ref,onMounted} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {store,api,save,run,refresh,loadProfile} from '../store.js'
const route=useRoute(),router=useRouter(),identifier=ref(''),password=ref(''),code=ref(''),email=ref(''),challenge=ref(null),confirm=ref('')
const mode=route.path,isLogin=['/login','/login2'].includes(mode)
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
 if(mode==='/login2') {await save('/auth/admin-login',{identifier:identifier.value,password:password.value});store.data=null;await loadProfile();await router.push('/admin/database')}
 else if(mode==='/login') {
  if(!challenge.value) throw new Error('請先取得驗證數字。')
  try {await save('/auth/login',{identifier:identifier.value,password:password.value,challenge_id:challenge.value.id,code:code.value});store.data=null;await loadProfile();await router.push('/dashboard')}
  catch(e) {await newChallenge();throw e}
 } else if(mode==='/forgot-password') {const r=await save('/auth/password-reset',{email:email.value});store.notice=r.message}
 else {if(password.value!==confirm.value) throw new Error('兩次密碼不一致。');await save('/auth/password',{password:password.value});store.notice='密碼已更新。';store.data=null;await loadProfile();await router.push('/dashboard')}
})}
</script>
<template>
 <div class="studio-intro"><span class="tiny-label">A LITTLE COMPANY FOR YOUR CREATOR BUSINESS</span><h1 v-if="isLogin">Welcome<br><em>back.</em></h1><h1 v-else-if="mode==='/forgot-password'">A fresh start.<br><em>Let’s help you in.</em></h1><h1 v-else>A fresh start.<br><em>A new password.</em></h1><p>{{mode==='/login2'?'Sign in to your administration workspace.':'Sign in to publish, reply, and keep your saved conversations.'}}</p></div>
 <section class="account-panel">
  <form v-if="mode!=='/auth/callback'" id="auth-form" @submit.prevent="submit">
   <template v-if="isLogin"><label class="input-label" for="auth-email">{{mode==='/login2'?'Administrator account':'Email or username'}}</label><input id="auth-email" v-model="identifier" required autocomplete="username"></template>
   <template v-if="mode==='/forgot-password'"><label class="input-label" for="reset-email">Email</label><input id="reset-email" v-model="email" type="email" autocomplete="email" required></template>
   <template v-else><label class="input-label" for="auth-password">{{isLogin?'Password':'New password'}}</label><input id="auth-password" v-model="password" type="password" :autocomplete="isLogin?'current-password':'new-password'" :minlength="isLogin?1:12" required><template v-if="mode==='/set-password'"><label class="input-label" for="auth-confirm">Confirm your password</label><input id="auth-confirm" v-model="confirm" type="password" autocomplete="new-password" minlength="12" maxlength="72" required></template></template>
   <template v-if="mode==='/login'"><label class="input-label" for="auth-code">Verification code</label><div class="reference-captcha" :aria-busy="challengeLoading"><img v-if="challenge" :src="challenge.image" @error="imageFailed" alt="Enter the six digits shown"><span v-else role="status">{{challengeLoading?'Loading verification code…':'Verification code unavailable'}}</span><button type="button" class="textbtn" :disabled="challengeLoading||store.loading" @click="newChallenge">{{challengeLoading?'Loading…':challenge?'Refresh ↻':'Try again ↻'}}</button></div><p v-if="challengeError" class="error" role="alert">{{challengeError}}</p><input id="auth-code" v-model="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" required placeholder="Six digits, including leading zeros"></template>
   <p class="error"></p><p class="auth-message" role="status"></p>
   <button class="black-pill" :disabled="store.loading||(mode==='/login'&&(!challenge||challengeLoading))">{{isLogin?'Sign in ↗':mode==='/forgot-password'?'Send reset link':'Update password'}}</button>
  </form>
  <p v-else class="auth-message">Verifying your sign-in link…</p>
  <div class="auth-options"><span v-if="isLogin" class="textbtn">New here? Ask your administrator for an invitation.</span><RouterLink v-else class="textbtn" to="/login">Already have an account? Sign in</RouterLink><RouterLink v-if="isLogin" class="textbtn" to="/forgot-password">Forgot password?</RouterLink></div>
  <p class="storage-note">Community posts are shared with other members. Share only what you intend to make public.</p>
 </section>
</template>
