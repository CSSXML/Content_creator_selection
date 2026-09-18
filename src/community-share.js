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
// Presentation uses only the selected public copy, never the private source model.
export function sharedPostContent(body,fields=[],translate=k=>k){
 const allowed=new Map(shareFields)
 const chosen=fields.filter(f=>f.selected&&allowed.has(f.key)&&f.value.trim())
 const values=new Map(chosen.map(f=>[f.key,f.value.trim()]))
 const rows=[]
 for(const field of chosen){
  const value=field.value.trim()
  if(field.key==='proposed_currency'&&values.has('proposed_amount'))continue
  if(field.key==='proposed_amount'&&values.has('proposed_currency')){
   const currency=values.get('proposed_currency')
   const number=Number(value)
   const amount=/^\d+(?:\.\d+)?$/.test(value)&&Number.isFinite(number)?number.toLocaleString('en-US',{maximumFractionDigits:20}):value
   rows.push([translate('報酬'),(currency==='USD'?'$':'')+amount+' '+currency]);continue
  }
  if(field.key==='license_duration'){
   const lines=value.split(/\n/),authorization=[],duration=[]
   for(const line of lines){
    if(/^\s*(?:Paid|Paid advertising|廣告使用)\s*[:：]\s*(?:not (?:currently )?authorized|not permitted|未授權|不允許)\s*[.!。]?\s*$/i.test(line))authorization.push(line.replace(/^[^:：]+[:：]\s*/,''))
    else if(line.trim())duration.push(line.trim())
   }
   if(authorization.length)rows.push([translate('付費廣告授權'),authorization.join(' · ')])
   rows.push([translate(allowed.get(field.key)),duration.join('\n')||translate('未註明')]);continue
  }
  rows.push([translate(allowed.get(field.key)),value])
 }
 return [body.trim(),...rows.map(([label,value])=>label+': '+value)].filter(Boolean).join('\n\n')
}
// Single-use, owner-bound memory handoff. No offer IDs, URL terms, local/session storage.
let pending=null
export function stageCommunityShare(owner,copy){pending={owner,copy:structuredClone(copy)}}
export function takeCommunityShare(owner){const draft=pending;pending=null;return draft?.owner===owner?draft.copy:null}
