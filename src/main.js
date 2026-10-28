import { createApp } from 'vue'
import { createRouter,createWebHistory } from 'vue-router'
import App from './App.vue'
import Auth from './pages/Auth.vue'
import Home from './pages/Home.vue'
import Dashboard from './pages/Dashboard.vue'
import Records from './pages/Records.vue'
import Case from './pages/Case.vue'
import Settings from './pages/Settings.vue'
import EventWorkspace from './pages/EventWorkspace.vue'
import Forum from './pages/Forum.vue'
import Community from './pages/Community.vue'
import Translations from './pages/Translations.vue'
import {refreshTranslations} from './localization.js'
import Admin from './pages/Admin.vue'
import Database from './pages/Database.vue'
import Unavailable from './pages/Unavailable.vue'
import {store,refresh,loadProfile} from './store.js'
import './style.css'
const router=createRouter({history:createWebHistory(),routes:[
 {path:'/',alias:'/index.html',component:Home,meta:{public:true,landing:true}},
 ...['/login','/login2','/forgot-password','/auth/callback','/set-password'].map(path=>({path,component:Auth,meta:{public:true}})),
 {path:'/dashboard',component:Dashboard},{path:'/reports',component:Dashboard},
 {path:'/community',alias:'/community/discussions',component:Forum,meta:{profileOnly:true}},{path:'/community/members',component:Community,meta:{profileOnly:true}},{path:'/community/events/:eventId',component:EventWorkspace},{path:'/admin/community',component:Forum},
 {path:'/sponsors/:id?',component:Records},
 {path:'/offers/new',component:Case},{path:'/deals/new',component:Case},
 {path:'/offers/:id/:mode?',component:Case},{path:'/deals/:id/edit',component:Case},
 {path:'/admin/database',component:Database},{path:'/unavailable',component:Unavailable},
 {path:'/admin/translations',component:Translations},
 {path:'/settings/:section',component:Settings},{path:'/admin/:section/:action?',component:Admin},
 {path:'/:pathMatch(.*)*',redirect:'/dashboard'}
]})
router.beforeEach(async to=>{
 if(to.meta.public) return
 if(!store.profile) { try { await loadProfile() } catch(e) { store.error=e.message;return '/login' } }
 if(store.profile.env_admin && !to.path.startsWith('/admin/'))return '/admin/database'
 if(to.path.startsWith('/admin') && store.profile.role!=='admin') return '/dashboard'
 if(to.path.startsWith('/admin/') || to.path==='/unavailable' || to.meta.profileOnly) return
 if(!store.data) {
  try {await refresh()}
  catch(e) {store.error=e.message;return store.profile.role==='admin'?'/admin/database':'/unavailable'}
 }
})
router.afterEach(()=>refreshTranslations())
createApp(App).use(router).mount('#app')
import './responsive.css'

import './review.css'

import './studio-reference.css'
