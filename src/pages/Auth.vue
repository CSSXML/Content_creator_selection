<script setup>
import {ref,onMounted} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {store,api,save,run,refresh} from '../store.js'
const route=useRoute(),router=useRouter(),identifier=ref(''),password=ref(''),code=ref(''),email=ref(''),challenge=ref(null),confirm=ref('')
const mode=route.path
async function newChallenge(){challenge.value=await api('/auth/challenge');code.value=''}
onMounted(()=>run(async()=>{
 if(mode==='/login') await newChallenge()
 if(mode==='/auth/callback') {
  const p=new URLSearchParams(location.hash.slice(1));history.replaceState(null,'','/auth/callback')
  await save('/auth/verify',{token_hash:p.get('token_hash'),type:p.get('type')});await router.replace('/set-password')
 }
}))
async function submit(){await run(async()=>{
 if(mode==='/login') {
  if(!challenge.value) throw new Error('請先取得驗證數字。')
  try {await save('/auth/login',{identifier:identifier.value,password:password.value,challenge_id:challenge.value.id,code:code.value});await refresh();router.push('/dashboard')}
  catch(e) {await newChallenge();throw e}
 } else if(mode==='/forgot-password') {const r=await save('/auth/password-reset',{email:email.value});store.notice=r.message}
 else {if(password.value!==confirm.value) throw new Error('兩次密碼不一致。');await save('/auth/password',{password:password.value});store.notice='密碼已更新。';await refresh();router.push('/dashboard')}
})}
</script>
<template><div class="auth-layout"><section class="auth-story"><RouterLink class="brand" to="/login"><span class="brand-icon">c.</span> counter</RouterLink><div><p class="eyebrow light">MADE FOR INDEPENDENT CREATORS</p><h1>好合作，<br>從清楚的<br><i>判斷開始。</i></h1><p>把邀約、條件與你的標準放在一起。<br>下一個決定，由你掌握。</p></div><small>YOUR WORK. YOUR WORTH. YOUR CALL.</small></section>
<section class="auth-form"><div class="auth-box"><p class="eyebrow">WELCOME TO YOUR WORKSPACE</p><h2>{{mode==='/login'?'歡迎回來':mode==='/forgot-password'?'忘記密碼':mode==='/auth/callback'?'正在驗證連結':'設定你的密碼'}}</h2><p class="muted">{{mode==='/login'?'登入，繼續整理你的品牌合作。':'使用你綁定的 Email 完成帳號驗證。'}}</p>
<form v-if="mode!=='/auth/callback'" @submit.prevent="submit">
 <label v-if="mode==='/login'">帳號或 Email<input v-model="identifier" required autocomplete="username" placeholder="輸入帳號或 Email"></label>
 <label v-if="mode==='/forgot-password'">Email<input v-model="email" type="email" autocomplete="email" required></label>
 <template v-else><label>密碼<input v-model="password" type="password" :autocomplete="mode==='/login'?'current-password':'new-password'" :minlength="mode==='/login'?1:12" required></label><label v-if="mode==='/set-password'">再次輸入密碼<input v-model="confirm" type="password" autocomplete="new-password" minlength="12" required></label></template>
 <template v-if="mode==='/login'"><div class="captcha"><img v-if="challenge" :src="challenge.image" alt="登入驗證數字，請輸入圖片中六位數字"><button type="button" class="link" @click="run(newChallenge)">換一組</button></div><label>圖片中的六位數字<input v-model="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" required placeholder="包含開頭的 0"></label></template>
 <button class="button full" :disabled="store.loading">{{mode==='/login'?'登入工作空間 →':mode==='/forgot-password'?'寄送重設信':'儲存密碼'}}</button>
</form><RouterLink v-if="mode==='/login'" class="auth-link" to="/forgot-password">忘記密碼？</RouterLink><RouterLink v-else class="auth-link" to="/login">返回登入</RouterLink><div class="auth-foot">採邀請制 · 請聯絡管理者建立帳號</div></div></section></div></template>
