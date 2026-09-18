// Explicit projection only: never spread an offer, contact, evaluation or normalized offer.
export const shareFields=[['platform','平台'],['content_format','內容形式'],['quantity','交付數量'],['proposed_amount','提案金額'],['proposed_currency','幣別'],['license_media','授權媒體'],['license_region','授權地區'],['license_duration','授權期限'],['payment_terms','付款條件'],['revision_limit','修改次數'],['competitor_restriction','競品限制']]
const sensitive= /[\w.+-]+@[\w.-]+\.[a-z]{2,}|https?:\/\/|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22,}\b|(?:\+?\d[\s().-]*){8,}/i
function safeText(value,contact={},max=1000){
 if(value===null||value===undefined)return ''
 const text=(Array.isArray(value)?value.join(' · '):String(value)).trim()
 const privateValues=['email','phone','contact_name','contact_person'].map(k=>contact[k]).filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim().toLowerCase())
 return !text||text.length>max||sensitive.test(text)||privateValues.some(v=>text.toLowerCase().includes(v))?'':text
}
export function shareableBrand(contact){return safeText(contact?.name,contact,160)}
export function offerShareCopy(model={},contact={}){
 return {brand_name:shareableBrand(contact),fields:shareFields.flatMap(([key,label])=>{
  const value=safeText(model[key],contact)
  return value?[{key,label,value,selected:false}]:[]
 })}
}
export function sharedPostContent(body,fields=[],translate=k=>k){
 const allowed=new Map(shareFields)
 return [body.trim(),...fields.filter(f=>f.selected&&allowed.has(f.key)&&f.value.trim()).map(f=>`${translate(allowed.get(f.key))}: ${f.value.trim()}`)].filter(Boolean).join('\n\n')
}
// Single-use, owner-bound memory handoff. No offer IDs, URL terms, local/session storage.
let pending=null
export function stageCommunityShare(owner,copy){pending={owner,copy:structuredClone(copy)}}
export function takeCommunityShare(owner){const draft=pending;pending=null;return draft?.owner===owner?draft.copy:null}
