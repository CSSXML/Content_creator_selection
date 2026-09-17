<script setup>
import {t as _t} from './localization.js'
import {computed,ref,watch} from 'vue'
import LanguageSwitch from './components/LanguageSwitch.vue'
import {useRoute,useRouter} from 'vue-router'
import {store,api,run} from './store.js'
const route=useRoute(),router=useRouter()
const menuOpen=ref(false)
const showNewOffer=computed(()=>!store.profile?.env_admin&&!/^\/(?:sponsors(?:\/.*)?|reports\/?|settings\/(?:base-price|weights?|note-categories)\/?)$/.test(route.path))
watch(()=>route.fullPath,()=>{menuOpen.value=false})
const links=[['/dashboard','總覽','◫'],['/offers/new','新增邀約','＋'],['/sponsors','廠商通訊錄','◎'],['/reports','合作報表','▥'],['/community/discussions','創作者交流','♧'],['/community','會員與好友','♧'],['/settings/profile','個人設定','⚙']]
async function logout(){await run(async()=>{await api('/auth/logout',{method:'POST',body:'{}'});store.data=null;store.profile=null;router.push('/login')})}
</script>
<template>
 <div :class="['shell',{auth:route.meta.public,landing:route.meta.landing}]">
  <aside v-if="!route.meta.public" :class="['sidebar',{'menu-open':menuOpen}]" @keydown.esc="menuOpen=false">
   <RouterLink class="brand" to="/dashboard"><span class="brand-icon">c.</span> counter<span class="brand-dot">®</span></RouterLink>
   <button class="menu-toggle button secondary" :aria-expanded="menuOpen" aria-controls="workspace-navigation" @click="menuOpen=!menuOpen">{{menuOpen?_t("關閉選單"):_t("☰ 選單")}}</button>
   <div id="workspace-navigation" class="navigation-content">
   <div class="nav-label">CREATOR WORKSPACE</div>
   <nav v-if="!store.profile?.env_admin"><RouterLink v-for="[to,label,icon] in links" :key="to" :to="to"><span>{{icon}}</span>{{_t(label)}}</RouterLink></nav>
   <div v-if="!store.profile?.env_admin" class="nav-label spaced">{{_t("你的工作方式")}}</div>
   <nav v-if="!store.profile?.env_admin" class="secondary"><RouterLink to="/settings/preferences">{{_t("偏好與合作底線")}}</RouterLink><RouterLink to="/settings/base-price">{{_t("個人基準價")}}</RouterLink><RouterLink to="/settings/weights">{{_t("評分權重")}}</RouterLink></nav>
   <template v-if="store.profile?.role==='admin'"><div class="nav-label spaced">ADMINISTRATION</div><nav class="secondary"><RouterLink to="/admin/community">{{_t("管理檢舉")}}</RouterLink><RouterLink to="/admin/translations">{{_t("語系管理")}}</RouterLink><RouterLink to="/admin/database">{{_t("Supabase 狀態")}}</RouterLink><RouterLink to="/admin/members">{{_t("會員管理")}}</RouterLink><RouterLink to="/admin/score-weights">{{_t("系統評分設定")}}</RouterLink></nav></template>
   <div class="sidebar-bottom"><div class="avatar-letter">{{store.profile?.nickname?.[0] || 'C'}}</div><div><strong>{{store.profile?.nickname || _t("創作者")}}</strong><small>{{store.profile?.role==='admin'?_t("管理者"):_t("個人工作空間")}}</small></div><button class="icon-button" @click="logout" :title="_t(&quot;登出&quot;)" :aria-label="_t(&quot;登出&quot;)">↗</button></div>
   </div>
  </aside>
  <main><div class="language-toolbar"><LanguageSwitch/></div>
   <header v-if="!route.meta.public" class="topbar"><span>{{_t("工作空間")}} <span class="muted">{{_t("／ 品牌合作管理")}}</span></span><RouterLink v-if="showNewOffer" class="button small" to="/offers/new">{{_t("＋ 新增邀約")}}</RouterLink></header>
   <div v-if="store.error" class="alert error" role="alert">{{_t(store.error)}}<button @click="store.error=''" :aria-label="_t(&quot;關閉錯誤&quot;)">×</button></div>
   <div v-if="store.notice" class="alert success" role="status">{{_t(store.notice)}}</div>
   <RouterView :key="route.fullPath" />
   <div v-if="store.loading" class="loading-bar" :aria-label="_t(&quot;處理中&quot;)"></div>
  </main>
 </div>
</template>
