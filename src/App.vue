<script setup>
import {t as _t} from './localization.js'
import {computed,ref,watch} from 'vue'
import PitchDemoGuide from './components/PitchDemoGuide.vue'
import {endPitchDemo} from './pitch-demo.js'
import LanguageSwitch from './components/LanguageSwitch.vue'
import {useRoute,useRouter} from 'vue-router'
import {store,api,run} from './store.js'
const route=useRoute(),router=useRouter()
const menuOpen=ref(false)
const area=computed(()=>route.path.startsWith('/admin')?'admin':route.path.startsWith('/community')?'community':'deals')
const showNewOffer=computed(()=>area.value==='deals'&&!store.profile?.env_admin&&!/^\/(?:(?:offers|deals)\/new\/?|sponsors(?:\/.*)?|reports\/?|settings\/(?:base-price|weights?|note-categories)\/?)$/.test(route.path))
watch(()=>route.fullPath,()=>{menuOpen.value=false})
const links=[['/dashboard','邀約清單','◫'],['/offers/new','新增邀約','＋'],['/sponsors','廠商通訊錄','◎'],['/reports','合作報表','▥']]
async function logout(){await run(async()=>{await api('/auth/logout',{method:'POST',body:'{}'});const destination=store.profile?.env_admin?'/login2':'/login';endPitchDemo();store.data=null;store.profile=null;store.notice='';await router.replace(destination)})}
</script>
<template>
 <div :class="['shell',{auth:route.meta.public,landing:route.meta.landing}]" :data-section="route.path.split('/')[1] || 'home'">
  <aside v-if="!route.meta.public" :class="['sidebar',{'menu-open':menuOpen}]" @keydown.esc="menuOpen=false">
   <RouterLink class="brand" to="/dashboard"><span class="brand-icon">c.</span> counter<span class="brand-dot">®</span></RouterLink>
   <button class="menu-toggle button secondary" :aria-expanded="menuOpen" aria-controls="workspace-navigation" @click="menuOpen=!menuOpen">{{menuOpen?_t("關閉選單"):_t("☰ 選單")}}</button>
   <div id="workspace-navigation" class="navigation-content">
   <nav v-if="!store.profile?.env_admin" class="product-areas" :aria-label="_t('主要區域')"><RouterLink to="/dashboard" :class="{'area-active':area==='deals'}" :aria-current="area==='deals'?'page':undefined"><strong>MY DEALS</strong><small>{{_t('我的私人工作空間')}}</small></RouterLink><RouterLink to="/community" :class="{'area-active':area==='community'}" :aria-current="area==='community'?'page':undefined"><strong>COMMUNITY</strong><small>{{_t('共享創作者網絡')}}</small></RouterLink></nav>
   <div v-if="area==='deals'&&!store.profile?.env_admin" class="nav-label">{{_t('我的合作案件')}}</div>
   <nav v-if="area==='deals'&&!store.profile?.env_admin" :aria-label="_t('私人案件導覽')"><RouterLink v-for="[to,label,icon] in links" :key="to" :to="to"><span>{{icon}}</span>{{_t(label)}}</RouterLink></nav>
   <div v-if="area==='deals'&&!store.profile?.env_admin" class="nav-label spaced">{{_t("你的工作方式")}}</div>
   <nav v-if="area==='deals'&&!store.profile?.env_admin" class="secondary"><RouterLink to="/settings/preferences">{{_t("偏好與合作底線")}}</RouterLink><RouterLink to="/settings/base-price">{{_t("個人基準價")}}</RouterLink><RouterLink to="/settings/weights">{{_t("評分權重")}}</RouterLink></nav>
   <nav v-if="!store.profile?.env_admin" class="secondary account-navigation"><RouterLink to="/settings/profile">{{_t('個人設定')}}</RouterLink></nav>
   <template v-if="store.profile?.role==='admin'"><div class="nav-label spaced">ADMINISTRATION</div><nav class="secondary"><RouterLink to="/admin/community">{{_t("管理檢舉")}}</RouterLink><RouterLink to="/admin/translations">{{_t("語系管理")}}</RouterLink><RouterLink to="/admin/database">{{_t("Supabase 狀態")}}</RouterLink><RouterLink to="/admin/members">{{_t("會員管理")}}</RouterLink><RouterLink to="/admin/score-weights">{{_t("系統評分設定")}}</RouterLink></nav></template>
   <div class="sidebar-bottom"><div class="avatar-letter">{{store.profile?.nickname?.[0] || 'C'}}</div><div><strong>{{store.profile?.nickname || _t("創作者")}}</strong><small>{{store.profile?.role==='admin'?_t("管理者"):_t("個人工作空間")}}</small></div></div>
   </div>
  </aside>
  <main><div class="language-toolbar"><LanguageSwitch/><button v-if="store.profile" type="button" class="button secondary logout-button" :disabled="store.loading" @click="logout">{{_t("登出")}}</button></div>
   <header v-if="!route.meta.public" class="topbar"><nav v-if="!store.profile?.env_admin" class="area-switch" :aria-label="_t('切換產品區域')"><RouterLink to="/dashboard" :class="{selected:area==='deals'}" :aria-current="area==='deals'?'page':undefined">MY DEALS</RouterLink><RouterLink to="/community" :class="{selected:area==='community'}" :aria-current="area==='community'?'page':undefined">COMMUNITY</RouterLink></nav><span v-else>ADMINISTRATION</span><RouterLink v-if="showNewOffer" class="button small" to="/offers/new">{{_t("＋ 新增邀約")}}</RouterLink></header>
   <div v-if="store.error" class="alert error" role="alert">{{_t(store.error)}}<button @click="store.error=''" :aria-label="_t(&quot;關閉錯誤&quot;)">×</button></div>
   <div v-if="store.notice" class="alert success" role="status">{{_t(store.notice)}}</div>
   <div v-if="!route.meta.public&&area==='deals'" class="area-intro"><span class="area-privacy">{{_t('私人工作空間')}}</span><p>{{_t('評估品牌邀約、追蹤合作條件，做出有依據的決策。')}}</p></div>
   <PitchDemoGuide/><RouterView :key="route.fullPath" />
   <div v-if="store.loading" class="loading-bar" :aria-label="_t(&quot;處理中&quot;)"></div>
  </main>
 </div>
</template>

<style scoped>
.logout-button{min-height:40px;padding:8px 14px}.language-toolbar{flex-wrap:wrap;gap:8px}.product-areas{display:grid;gap:8px;margin:20px 0}.product-areas a{display:flex;flex-direction:column;align-items:flex-start;gap:3px;border:1px solid var(--line);border-radius:9px;padding:12px!important}.product-areas small{font-size:11px;color:var(--muted)}.product-areas a.area-active{background:#eaf1df;border-color:#a9bc92;color:var(--green)}.product-areas a:not(.area-active){background:transparent}.area-switch{display:flex;gap:5px;flex-wrap:wrap}.area-switch a{font-size:12px;letter-spacing:.04em;padding:9px 12px;border-radius:7px;color:var(--muted)}.area-switch a.selected{background:#eaf1df;color:var(--green);font-weight:700}.area-intro{padding:18px 48px 0}.area-intro p{font-size:13px;color:var(--muted);margin:5px 0 0}.area-privacy{font-size:11px;color:var(--green)}.account-navigation{margin-top:20px}@media(max-width:640px){.area-intro{padding:16px 20px 0}.area-switch a{padding:8px 7px;font-size:11px}.topbar{gap:8px;flex-wrap:wrap}}
</style>
