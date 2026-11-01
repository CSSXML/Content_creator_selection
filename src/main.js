import { createApp } from 'vue'
import { createRouter,createWebHistory } from 'vue-router'
import App from './App.vue'
import Auth from './pages/Auth.vue'
import ProductDemo from './pages/ProductDemo.vue'
import ReferenceContent from './pages/ReferenceContent.vue'
import ReferenceDeals from './pages/ReferenceDeals.vue'
import ReferenceAccount from './pages/ReferenceAccount.vue'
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
const router=createRouter({history:createWebHistory(),scrollBehavior(to){return to.hash?{el:to.hash,behavior:'smooth'}:{top:0}},routes:[
 {path:'/',alias:'/index.html',component:ReferenceContent,meta:{public:true,landing:true,referencePage:'home'}},
 {path:'/demo/:section?',component:ProductDemo,meta:{public:true,referencePage:'demo'}},
 {path:'/library',component:ReferenceContent,meta:{public:true,referencePage:'library'}},
 {path:'/community/examples',component:ReferenceContent,meta:{public:true,referencePage:'examples'}},
 {path:'/settings',component:ReferenceContent,meta:{referencePage:'settings'}},
 ...['/login','/login2','/forgot-password','/auth/callback','/set-password'].map(path=>({path,component:Auth,meta:{public:true}})),
 {path:'/dashboard',component:ReferenceDeals},{path:'/reports',component:Dashboard},
 {path:'/community',alias:'/community/discussions',component:Forum,meta:{profileOnly:true}},{path:'/community/members',component:Community,meta:{profileOnly:true}},{path:'/community/events/:eventId',component:EventWorkspace},{path:'/admin/community',component:Forum},
 {path:'/sponsors/:id?',component:Records},
 {path:'/offers/new',component:ReferenceContent,meta:{referencePage:'analyze'}},{path:'/deals/new',component:ReferenceContent,meta:{referencePage:'analyze'}},
 {path:'/offer-details/new',component:Case},{path:'/offers/:id/:mode?',component:Case},{path:'/deals/:id/edit',component:Case},
 {path:'/admin/database',component:Database},{path:'/unavailable',component:Unavailable},
 {path:'/admin/translations',component:Translations},
 {path:'/settings/profile',component:ReferenceAccount,meta:{referencePage:'account'}},{path:'/settings/creator',component:Settings},{path:'/settings/:section',component:Settings},{path:'/admin/:section/:action?',component:Admin},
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
router.afterEach(to=>{if(to.meta.referencePage!=='demo')refreshTranslations()})
createApp(App).use(router).mount('#app')
import './responsive.css'

import './review.css'

import './reference/original.css'
import './reference/integration.css'
