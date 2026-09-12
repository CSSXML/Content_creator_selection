<script setup>
import {ref,watch} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {store,api,run} from './store.js'
const route=useRoute(),router=useRouter()
const menuOpen=ref(false)
watch(()=>route.fullPath,()=>{menuOpen.value=false})
const links=[['/dashboard','總覽','◫'],['/sponsors','廠商通訊錄','◎'],['/reports','合作報表','▥'],['/settings/profile','個人設定','⚙']]
async function logout(){await run(async()=>{await api('/auth/logout',{method:'POST',body:'{}'});store.data=null;store.profile=null;router.push('/login')})}
</script>
<template>
 <div :class="['shell',{auth:route.meta.public,landing:route.meta.landing}]">
  <aside v-if="!route.meta.public" :class="['sidebar',{'menu-open':menuOpen}]" @keydown.esc="menuOpen=false">
   <RouterLink class="brand" to="/dashboard"><span class="brand-icon">c.</span> counter<span class="brand-dot">®</span></RouterLink>
   <button class="menu-toggle button secondary" :aria-expanded="menuOpen" aria-controls="workspace-navigation" @click="menuOpen=!menuOpen">{{menuOpen?'關閉選單':'☰ 選單'}}</button>
   <div id="workspace-navigation" class="navigation-content">
   <div class="nav-label">CREATOR WORKSPACE</div>
   <nav v-if="!store.profile?.env_admin"><RouterLink v-for="[to,label,icon] in links" :key="to" :to="to"><span>{{icon}}</span>{{label}}</RouterLink></nav>
   <div v-if="!store.profile?.env_admin" class="nav-label spaced">你的工作方式</div>
   <nav v-if="!store.profile?.env_admin" class="secondary"><RouterLink to="/settings/preferences">偏好與合作底線</RouterLink><RouterLink to="/settings/base-price">個人基準價</RouterLink><RouterLink to="/settings/weights">評分權重</RouterLink><RouterLink to="/settings/note-categories">備註分類</RouterLink></nav>
   <template v-if="store.profile?.role==='admin'"><div class="nav-label spaced">ADMINISTRATION</div><nav class="secondary"><RouterLink to="/admin/database">Supabase 狀態</RouterLink><RouterLink to="/admin/members">會員管理</RouterLink><RouterLink to="/admin/score-weights">系統評分設定</RouterLink></nav></template>
   <div class="sidebar-bottom"><div class="avatar-letter">{{store.profile?.nickname?.[0] || 'C'}}</div><div><strong>{{store.profile?.nickname || '創作者'}}</strong><small>{{store.profile?.role==='admin'?'管理者':'個人工作空間'}}</small></div><button class="icon-button" @click="logout" title="登出" aria-label="登出">↗</button></div>
   </div>
  </aside>
  <main>
   <header v-if="!route.meta.public" class="topbar"><span>工作空間 <span class="muted">／ 品牌合作管理</span></span><RouterLink v-if="!store.profile?.env_admin" class="button small" to="/offers/new">＋ 新增邀約</RouterLink></header>
   <div v-if="store.error" class="alert error" role="alert">{{store.error}}<button @click="store.error=''" aria-label="關閉錯誤">×</button></div>
   <div v-if="store.notice" class="alert success" role="status">{{store.notice}}</div>
   <RouterView :key="route.fullPath" />
   <div v-if="store.loading" class="loading-bar" aria-label="處理中"></div>
  </main>
 </div>
</template>
