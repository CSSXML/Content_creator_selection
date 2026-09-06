import { createApp } from 'vue'
import { createRouter,createWebHistory } from 'vue-router'
import App from './App.vue'
import Auth from './pages/Auth.vue'
import Dashboard from './pages/Dashboard.vue'
import Records from './pages/Records.vue'
import Case from './pages/Case.vue'
import Settings from './pages/Settings.vue'
import Admin from './pages/Admin.vue'
import {store,refresh} from './store.js'
import './style.css'
const router=createRouter({history:createWebHistory(),routes:[
 {path:'/',redirect:'/dashboard'},
 ...['/login','/forgot-password','/auth/callback','/set-password'].map(path=>({path,component:Auth,meta:{public:true}})),
 {path:'/dashboard',component:Dashboard},{path:'/reports',component:Dashboard},
 {path:'/sponsors/:id?',component:Records},
 {path:'/offers/new',component:Case},{path:'/deals/new',component:Case},
 {path:'/offers/:id/:mode?',component:Case},{path:'/deals/:id/edit',component:Case},
 {path:'/settings/:section',component:Settings},{path:'/admin/:section/:action?',component:Admin},
 {path:'/:pathMatch(.*)*',redirect:'/dashboard'}
]})
router.beforeEach(async to=>{
 if(to.meta.public) return
 if(!store.data) { try { await refresh() } catch(e) { store.error=e.message;return '/login' } }
 if(to.path.startsWith('/admin') && store.data?.profile.role!=='admin') return '/dashboard'
})
createApp(App).use(router).mount('#app')
import './responsive.css'
