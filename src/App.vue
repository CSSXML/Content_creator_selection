<script setup>
import {computed} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {store,api,run} from './store.js'
import LanguageSwitch from './components/LanguageSwitch.vue'
import {endPitchDemo} from './pitch-demo.js'
const route=useRoute(),router=useRouter()
const page=computed(()=>route.meta.referencePage||(/^\/login|^\/forgot-password|^\/set-password|^\/auth\//.test(route.path)?'account':route.path.startsWith('/community')?'community':route.path.startsWith('/settings')?'settings':route.path.startsWith('/offers')||route.path.startsWith('/deals/')?'analyze':route.path==='/dashboard'?'deals':route.path.startsWith('/admin')?'moderation':'workspace'))
const nav=[['/offers/new','Offer studio','analyze'],['/dashboard','My collaborations','deals'],['/community','Community','community'],['/library','The reading room','library']]
async function logout(){await run(async()=>{await api('/auth/logout',{method:'POST',body:'{}'});endPitchDemo();store.data=null;store.profile=null;await router.push('/login')})}
</script>
<template>
 <div :class="['zip-ui',{'home-mode':page==='home'}]" :data-page="page">
  <div class="main">
   <header class="studio-header">
    <RouterLink class="logo" to="/">counter<span>↗</span></RouterLink>
    <nav aria-label="Main navigation"><RouterLink v-for="[url,label,key] in nav" :key="url" :to="url" :class="{active:page===key}">{{label}}</RouterLink></nav>
    <div class="header-account-actions"><RouterLink to="/settings" :class="['preferences-link',{active:page==='settings'}]">My terms ↗</RouterLink><RouterLink :to="store.profile?'/settings/profile':'/login'" class="account-link">{{store.profile?.nickname||'Sign in ↗'}}</RouterLink></div>
   </header>
   <main class="studio-content">
    <p v-if="store.error" class="live-error" role="alert">{{store.error}} <button class="textbtn" @click="store.error=''">Dismiss</button></p>
    <p v-if="store.notice" class="auth-message" role="status">{{store.notice}}</p>
    <RouterView :key="route.fullPath"/>
   </main>
   <footer><span>counter © 2026</span><span>Keep your energy for creating. Keep your deals clear.</span><span>MADE FOR CREATORS ↗</span></footer>
   <details v-if="store.profile" class="workspace-tools"><summary>Workspace &amp; account</summary><nav aria-label="Workspace tools"><RouterLink to="/offer-details/new">Advanced offer editor</RouterLink><RouterLink to="/sponsors">Brand contacts</RouterLink><RouterLink to="/reports">Reports</RouterLink><RouterLink to="/settings/profile">Profile</RouterLink><RouterLink to="/settings/preferences">Preferences</RouterLink><RouterLink to="/settings/base-price">Base prices</RouterLink><RouterLink to="/settings/weights">Scoring weights</RouterLink><RouterLink to="/settings/note-categories">Note categories</RouterLink><RouterLink to="/community/members">Members &amp; friends</RouterLink><template v-if="store.profile.role==='admin'"><RouterLink to="/admin/database">Database status</RouterLink><RouterLink to="/admin/members">Members administration</RouterLink><RouterLink to="/admin/community">Moderation</RouterLink><RouterLink to="/admin/translations">Translations</RouterLink><RouterLink to="/admin/score-weights">System scoring</RouterLink></template><button class="textbtn" :disabled="store.loading" @click="logout">Sign out</button></nav><LanguageSwitch/></details>
  </div>
 </div>
</template>
