import {ref,computed,watch} from 'vue'
import defaults from '../mutilang.json'
import {translationCatalog,mergeCatalog,createTranslator} from '../shared/translations.js'
function savedLocale(){try{return localStorage.getItem('counter.locale')==='en'?'en':'zh-TW'}catch{return 'zh-TW'}}
export const locale=ref(savedLocale()),catalog=ref(defaults)
const translate=computed(()=>createTranslator(catalog.value,locale.value))
export const t=(value,params)=>{const result=translate.value(value);return params?String(result).replace(/\{(\d+)\}/g,(token,index)=>params[index]??token):result}
export function formatSystemMessage(message){if(message.parts)return message.parts.map(formatSystemMessage).join(message.join);return t(message.key,message.args?.map(arg=>arg&&typeof arg==='object'?formatSystemMessage(arg):arg))}
export function setLocale(value){locale.value=value==='en'?'en':'zh-TW'}
watch(locale,value=>{try{localStorage.setItem('counter.locale',value)}catch{}if(typeof document!=='undefined')document.documentElement.lang=value},{immediate:true})
let currentRevision=0
export function applyTranslations(value,revision){if(Number.isInteger(revision)&&revision<currentRevision)return;catalog.value=mergeCatalog(defaults,translationCatalog.parse(value));if(Number.isInteger(revision))currentRevision=revision}
let loading
export function refreshTranslations(){
 if(loading)return loading
 loading=(async()=>{try{const response=await fetch('/api/translations',{signal:AbortSignal.timeout(5000),cache:'no-store'});if(response.ok){const data=await response.json();applyTranslations(data.catalog,data.revision)}}catch{/* Static dictionary remains available when the API is offline. */}})().finally(()=>{loading=null})
 return loading
}
