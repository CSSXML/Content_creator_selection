import {caseFields} from './fields.js'
import {scopedTerms,durationIn} from './offer-extraction-rules.js'

export const hasValue=v=>v!==undefined&&v!==null&&(typeof v!=='string'||v.trim()!=='')&&(!Array.isArray(v)||v.length>0)
export const finiteNumber=v=>hasValue(v)&&Number.isFinite(Number(v))?Number(v):null
export const explicitPerpetual=text=>/\b(?:in perpetuity|perpetual|forever|without time limitation)\b|永久|無期限|不限期/i.test(text||'')&&!/not perpetual|非永久|不是永久/i.test(text||'')
const lifecycle={decision:['final_amount','final_currency','decline_reason'],history:['collab_date','account_boost_permission']}
export const decisionFieldKeys=lifecycle.decision
export const historyFieldKeys=lifecycle.history
const excluded=new Set(['offer_raw_text','stage_value_score',...lifecycle.decision,...lifecycle.history])
const text=v=>hasValue(v)?String(v).trim():null
const state=(value,partial=false)=>!hasValue(value)?'MISSING':partial?'PARTIALLY_SPECIFIED':'CONFIRMED'
function usageTerm(label,scope,duration,extra={}){
 const exists=hasValue(scope)||hasValue(duration)
 const finite=Boolean(durationIn(duration)||/\d+\s*(天|日|個?月|年)|\d{4}-\d{2}-\d{2}.+\d{4}-\d{2}-\d{2}/i.test(duration||''))
 const perpetual=explicitPerpetual(duration)
 const authorized=extra.authorized??(exists?'requested':'unknown')
 const partial=exists&&!finite&&!perpetual||extra.feePending
 return {label,scope,duration,exists,finite,perpetual,authorized,status:authorized==='not_authorized'?'CONFIRMED':state(exists?scope||duration:null,partial),...extra}
}
// Boundary adapter for editable/saved legacy fields. Raw invitation text never enters this projection.
// All downstream decision code consumes this object. Rebuilding it on edits invalidates stale assessments.
export function normalizeOffer(model={},sponsors=[]){
 if(model.kind==='normalized-offer')return model
 const terms=Object.fromEntries(caseFields.filter(f=>!excluded.has(f.key)).map(f=>[f.key,Array.isArray(model[f.key])?[...model[f.key]]:model[f.key]??null]))
 for(const key of ['quantity','proposed_amount','revision_limit']){terms[key]=finiteNumber(terms[key]);if(terms[key]!==null&&(terms[key]<0||(key!=='proposed_amount'&&!Number.isInteger(terms[key]))))terms[key]=null}
 if(terms.proposed_currency)terms.proposed_currency=terms.proposed_currency.trim().toUpperCase()
 const knownBrand=sponsors.find(s=>s.id===model.sponsor_id)
 const duration=text(terms.license_duration),media=(terms.license_media||[]).join(' · ')
 const line=prefix=>duration?.split(/\n|;/).find(l=>new RegExp('^\\s*'+prefix+':','i').test(l))?.replace(/^[^:]+:\s*/,'')||null
 const scoped=/^\s*(?:Organic|Paid|Website|Marketing):/im.test(duration||'')
 const signals=scopedTerms(terms)
 const genericDuration=!scoped?duration:null
 const paidMention=/paid|digital marketing/i.test(media)||hasValue(line('Paid'))
 const paid=usageTerm('Paid advertising',paidMention?'付費廣告／行銷':null,paidMention?line('Paid')||genericDuration:null,{fee:line('Paid fee'),feePending:signals.paidFeeUnknown,authorized:terms.ad_usage===false?'not_authorized':paidMention?'requested':'unknown'})
 const website=usageTerm('Website clip',/website/i.test(media)?'品牌網站內容片段':null,line('Website')||(/website/i.test(media)?genericDuration:null))
 const organic=usageTerm('Organic reposting',/organic|brand-owned|社群|轉發|分享/i.test(media)?media.split(' · ').filter(v=>!/paid|website|marketing/i.test(v)).join(' · '):genericDuration?'內容授權':null,line('Organic')||genericDuration)
 const policy=terms.other_requirements?.split('\n').find(l=>/^Revision policy:/i.test(l))?.replace(/^Revision policy:\s*/i,'')||null
 const explicitUnlimited=terms.revision_limit===null&&/\b(?:unlimited revisions?|no limit on revisions?)\b|修改.*無上限|無限修改/i.test(policy||'')
 const timing=terms.other_requirements?.split('\n').filter(l=>/發布|posting|launch|draft/i.test(l)).filter(l=>!(terms.delivery_date&&/^Draft (?:deadline|timing)/i.test(l))).filter(l=>!(terms.publish_date&&/^(?:發布期間|Posting timing)/i.test(l))).join('\n')||null
 const paymentKnown=/\bnet\s*\d+\b|within\s+\d+\s+days|\d+\s*(天|日)|\d+\s+days|預付|月結/i.test(terms.payment_terms||'')
 const checks={...(model.risk_checks||{})}
 return {
  kind:'normalized-offer',version:1,id:model.id||null,
  brand:{id:model.sponsor_id||null,name:knownBrand?.name||text(model.brand_name),status:knownBrand?'associated':hasValue(model.brand_name)?'detected':'missing'},
  status:model.status||'negotiating',terms,
  deliverables:{format:text(terms.content_format),quantity:terms.quantity,platform:text(terms.platform),status:state(terms.content_format,signals.formatPartial||signals.platformPartial)},
  compensation:{amount:terms.proposed_amount,currency:text(terms.proposed_currency),status:state(terms.proposed_amount,!hasValue(terms.proposed_currency)),benefit:text(terms.expected_benefit)},
  timing:{postingDate:text(terms.publish_date),draftDate:text(terms.delivery_date),description:timing,status:state(timing||terms.publish_date||terms.delivery_date,signals.draftApproximate||signals.postingPartial)},
  payment:{text:text(terms.payment_terms),status:state(terms.payment_terms,!paymentKnown)},
  revisions:{limit:terms.revision_limit,exception:policy,status:state(terms.revision_limit,signals.revisionPartial),unlimited:explicitUnlimited},
  usage:{organic,paid,website},
  exclusivity:{text:text(terms.competitor_restriction),status:state(terms.competitor_restriction,signals.exclusivityUnknown)},
  confirmations:{...model.condition_checks},riskResponses:checks,riskFlags:[...(model.risk_flags||[])],signals,
  // Outcomes are retained for editing/history, but excluded from current offer evaluation.
  decision:Object.fromEntries(lifecycle.decision.map(k=>[k,model[k]??null])),
  history:Object.fromEntries(lifecycle.history.map(k=>[k,model[k]??null]))
 }
}
// Localize only system-generated labels, preserving creator/brand text.
export function offerSummary(offer,translate=v=>v){
 const timing=offer.timing.description?.split('\n').map(line=>line.replace(/^發布期間[：:]\s*/,translate('發布期間')+': ')).join('\n')
 const duration=value=>value?.split('\n').map(line=>translate(line)).join('\n')

 return [
  ['合作廠商',offer.brand.name||translate('待選擇品牌')],['產品名稱',offer.terms.product_name],['交付內容',offer.deliverables.format],
  ['報酬',offer.compensation.amount===null?null:`${offer.compensation.currency||translate('幣別待確認')} ${offer.compensation.amount}`],
  ['Deadline / 時程',[timing,offer.timing.draftDate,offer.timing.postingDate].filter(Boolean).join('\n')],
  ...Object.values(offer.usage).filter(u=>u.exists||u.authorized==='not_authorized').map(u=>[
   `${u.status==='CONFIRMED'?'✓':'◐'} ${u.label}`,
   u.authorized==='not_authorized'?translate('目前未授權'):`${duration(u.duration)||translate('期限未確認')}${u.feePending?' · '+translate('授權費用未定'):''}`
  ])
 ].filter(([,v])=>hasValue(v))
}
