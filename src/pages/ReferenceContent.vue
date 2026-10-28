<script setup>
import {ref,onMounted,onBeforeUnmount} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {store,save,refresh} from '../store.js'
import {resources} from '../../shared/validation.js'
import {mountReference} from '../reference/runtime.js'
const surface=ref(null),route=useRoute(),router=useRouter()
let dispose
const destinations={home:'/',how:'/#how',analyze:'/offers/new',sample:'/offers/new?example=1',deals:'/dashboard',community:'/community',examples:'/community/examples',library:'/library',settings:'/settings',account:store.profile?'/settings/profile':'/login',moderation:'/admin/community'}
function navigate(page){router.push(destinations[page]||'/')}
async function saveOffer(d){
 const canonical=s=>s.normalize('NFKC').trim().toLocaleLowerCase()
 const matches=store.data.sponsors.filter(s=>canonical(s.name)===canonical(d.brand))
 if(matches.length>1)throw Error('Multiple brands share this name. Choose the intended brand in Brand contacts first.')
 let sponsor=matches[0]
 const conditions=d.conditions,known=s=>s&&s!=='To confirm'?s:undefined
 const payload={sponsor_id:sponsor?.id||'00000000-0000-4000-8000-000000000001',product_name:d.brand,platform:d.platform,offer_raw_text:d.text,status:'negotiating',content_format:known(conditions.deliver),delivery_date:/^\d{4}-\d{2}-\d{2}$/.test(conditions.due)?conditions.due:null,proposed_amount:conditions.budget,proposed_currency:conditions.currency||d.currency,payment_terms:known(conditions.payment),license_duration:known(conditions.rights),ad_usage:conditions.ads,competitor_restriction:conditions.exclusive?'Exclusivity mentioned; confirm scope and duration.':'',revision_limit:known(conditions.revisions)?Number(conditions.revisions.match(/\d+/)?.[0])||null:null,notes:['Estimate: '+d.currency+' '+d.amount,'Next: '+d.next,'Deadline: '+d.date,'Reply draft:\n'+d.reply].join('\n\n'),category_tags:[],license_media:[],risk_flags:[]}
 const checked=resources.deals.parse(payload)
 if(!sponsor)sponsor=await save('/data/sponsors',{name:d.brand,tags:[]})
 checked.sponsor_id=sponsor.id
 await save('/data/deals',checked)
 await refresh()
 await router.push('/dashboard')
}
onMounted(()=>{dispose=mountReference(surface.value,{page:route.meta.referencePage,example:route.query.example==='1',owner:store.profile?.id||'visitor',navigate,saveOffer})})
onBeforeUnmount(()=>dispose?.())
</script>
<template><div ref="surface" class="reference-content"></div></template>

