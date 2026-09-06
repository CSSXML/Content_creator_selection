import { reactive } from 'vue'
export const store=reactive({data:null,profile:null,error:'',notice:'',loading:false})
let refreshing
export async function api(path,options={},retry=true) {
  const headers={...(options.body instanceof Blob?{}:{'Content-Type':'application/json'}),...options.headers}
  const response=await fetch('/api'+path,{...options,headers,credentials:'same-origin'})
  if(response.status===401 && retry && !path.startsWith('/auth/')) {
    refreshing ||= api('/auth/refresh',{method:'POST',body:'{}'},false).finally(()=>{refreshing=null})
    await refreshing; return api(path,options,false)
  }
  let data
  try {data=await response.json()} catch {throw new Error(`服務回應不是 JSON（HTTP ${response.status}），請確認 Cloudflare Worker 的 /api 路由已部署。`)}
  if(!response.ok) { const e=new Error(data.error || '操作失敗');e.status=response.status;throw e }
  return data
}
export async function loadProfile() { store.profile=await api('/me'); return store.profile }
export async function refresh() { store.data=await api('/state'); store.profile=store.data.profile; return store.data }
export async function run(fn) {
  store.error='';store.notice='';store.loading=true
  try { return await fn() } catch(e) { store.error=e.message;return null } finally { store.loading=false }
}
export const save=(path,data,method='POST')=>api(path,{method,body:JSON.stringify(data)})
export const statusLabels={negotiating:'洽談中',collaborated:'已合作',declined:'已婉拒'}
