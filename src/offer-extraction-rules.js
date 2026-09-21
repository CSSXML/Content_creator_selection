import {platformMentions,exclusivityConfidence} from './offer-term-confidence.js'
// Conservative English invitation rules. Never infer a currency from a bare dollar sign.
const durationPattern=String.raw`(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(?:days?|months?|years?)`
export const durationIn=text=>text?.match(new RegExp(durationPattern,'i'))?.[0]
const usageDuration=text=>durationIn(text)||text?.match(/in perpetuity|perpetual|forever|without time limitation|永久/i)?.[0]
const flat=text=>text.replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim()
const monthPattern='January|February|March|April|May|June|July|August|September|October|November|December'
const datePattern=new RegExp(`\\b(${monthPattern})\\s+(\\d{1,2})(?:\\s*[–—-]\\s*(\\d{1,2}))?(?:,?\\s+(20\\d{2}))?`,'i')
function dateFrom(sentence,year){
 // Expand ranges with repeated month names before parsing the legacy compact form.
 const range=sentence?.match(new RegExp(`(${monthPattern})\\s+(\\d{1,2})(?:,?\\s+(20\\d{2}))?\\s*(?:and|to|[–—-])\\s*(${monthPattern})\\s+(\\d{1,2})(?:,?\\s+(20\\d{2}))?`,'i'))
 if(range){
  const y1=range[3]||range[6]||year,y2=range[6]||range[3]||year
  if(range[1].toLowerCase()===range[4].toLowerCase()&&y1===y2)return dateFrom(`${range[1]} ${range[2]}–${range[5]}${y1?', '+y1:''}`)
  const start=dateFrom(`${range[1]} ${range[2]}${y1?', '+y1:''}`),end=dateFrom(`${range[4]} ${range[5]}${y2?', '+y2:''}`)
  return start&&end?{label:`${start.label} – ${end.label}`}:null
 }

 const m=sentence?.match(datePattern);if(!m)return null
 const y=m[4]||year,month=monthPattern.split('|').findIndex(x=>x.toLowerCase()===m[1].toLowerCase())+1
 const day=Number(m[2]),iso=y&&!m[3]?`${y}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`:undefined
 if(day>31||day<1||m[3]&&(+m[3]>31||+m[3]<day))return null
 return {label:`${m[1]} ${m[2]}${m[3]?'–'+m[3]:''}${y?', '+y:''}`,iso}
}
// Existing content referenced for reuse is not another production obligation.
function isUsageReference(text,match){
 const index=match.index,prior=text.slice(0,index),start=Math.max(prior.lastIndexOf('.'),prior.lastIndexOf('!'),prior.lastIndexOf('?'),prior.lastIndexOf(';'))+1
 const prefix=text.slice(start,index)
 const usage=[...prefix.matchAll(/\b(?:repost|reuse|repurpose|license|feature|share|use)\b/gi)].at(-1)?.index??-1
 const production=[...prefix.matchAll(/\b(?:create|produce|deliver|film|request|requesting|deliverables)\b/gi)].at(-1)?.index??-1
 const suffix=text.slice(index+match[0].length).split(/[.!?;]/)[0]
 if(usage>production&&(/\b(?:repost|reuse|repurpose|license)\b/i.test(prefix.slice(usage))||/website|owned.{0,30}channels|our channels|paid advertising|paid social|digital marketing|usage rights/i.test(prefix+match[0]+suffix)))return true
 // “short” is an adjective here, whereas “YouTube Short” is a content format.
 if(/^shorts?$/i.test(match[2])&&/^\s+(?:clip|snippet|segment)\b/i.test(suffix))return true
 return production<0&&/^\s+(?:from|of)\s+(?:your|the|existing)\b.*\b(?:website|channels?|advertising|marketing)\b/i.test(suffix)
}
export function parseEnglishInvitation(raw){
 const text=flat(raw),sentences=text.split(/(?<=[.!?])\s+(?=[A-Z])/),values={},rows=[]
 const add=(label,value,status='explicit')=>{if(value)rows.push({label,value,status})}
 // Brand anchors: collaboration phrase, subject and signature corroboration.
 const anchor=text.match(/(?:collaborat(?:e|ion) with)\s+([A-Z][\w&-]*(?:\s+[A-Z][\w&-]*){0,3})/)?.[1]||text.match(/participate in\s+([A-Z][\w&-]*)'s/)?.[1]||text.match(/(?:Opportunity\s*[–—-]\s*)([A-Z][\w&-]*(?:\s+[A-Z][\w&-]*)*?)(?=\s+Campaign)/)?.[1]
 const ownerBrand=text.match(/\b([A-Z][\w&-]*(?:\s+[A-Z][\w&-]*){0,2})-owned\s+(?:Instagram|TikTok|social)/)?.[1]
 const representedBrand=text.match(/(?:on behalf of|brand is|brand named)\s+([A-Z][\w&-]*(?:\s+[A-Z][\w&-]*){0,2})/)?.[1]
 const signature=raw.trim().split(/\r?\n/).filter(l=>l.trim()).at(-1)?.trim()
 const identity=anchor||ownerBrand||representedBrand
 const brand=identity&&signature?.startsWith(identity)&&signature.length<100?signature:identity
 add('合作品牌',brand)
 const product=text.match(/(?:highlight our|launch of our new|introduc(?:e|ing) our(?: new)?)\s+(.+?)(?=\s+and\s|[.!?])/i)?.[1]
 if(product){values.product_name=product;add('產品名稱',product)}
 const platforms=platformMentions(text),confirmedPlatforms=platforms.filter(p=>p.status==='explicit'),possiblePlatforms=platforms.filter(p=>p.status==='partial')
 if(confirmedPlatforms.length)values.platform=confirmedPlatforms.map(p=>p.name).join(', ')
 if(possiblePlatforms.length){for(const p of platforms)add(p.name,p.status==='partial'?p.evidence:'Confirmed',p.status);values.other_requirements='Possible platforms: '+possiblePlatforms.map(p=>p.evidence).join(' / ')}
 else if(platforms.length)add('平台',values.platform)
 const numbers={one:1,two:2,three:3,four:4,five:5,a:1,an:1}
 const items=[...text.matchAll(/\b(\d+|one|two|three|four|five|a|an)\s+((?:(?:TikTok|Instagram|YouTube|Facebook|Threads)\s*)?(?:short-form videos?|Story frames?|Stories|Story|Reels?|posts?|videos?|Shorts?)(?!-)|TikTok)\b(?:\s*\(([^)]*(?:seconds|秒)[^)]*)\))?(?:\s+on\s+(Instagram|TikTok|YouTube|Facebook|Threads))?/gi)].filter(m=>!isUsageReference(text,m)).map(m=>({quantity:numbers[m[1].toLowerCase()]??Number(m[1]),format:/^TikTok$/i.test(m[2])?'TikTok video':m[4]?`${m[4]} ${m[2]}`:m[2],length:m[3]})).filter(m=>m.quantity<=100000)
 if(items.length){values.quantity=items.reduce((sum,m)=>sum+m.quantity,0);values.content_format=items.map(m=>`${m.quantity} ${m.format}${m.length?' ('+m.length+')':''}`).join(' + ');add('交付內容',values.content_format.replaceAll(' + ','\n'))}
 if(!items.length){const format=text.match(/(?:some\s+)?short-form content/i)?.[0];if(format){values.content_format=format;add('內容形式',format+'；exact format not finalized','partial')}}
 const feeSentence=sentences.find(s=>/creator fee|compensation|proposed (?:creator )?fee|flat fee|budget|offer/i.test(s))?.split(/creator fee|compensation|proposed (?:creator )?fee|flat fee|budget|offer/i).slice(1).join(' ')
 const money=feeSentence?.match(/(?:(USD|TWD|EUR|GBP|CAD|AUD)\s*)?([$€£])?\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(USD|TWD|EUR|GBP|CAD|AUD)?/i)
 if(money){values.proposed_amount=Number(money[3].replaceAll(',',''));const currency=money[1]||money[4]||({'€':'EUR','£':'GBP'}[money[2]]);if(currency)values.proposed_currency=currency.toUpperCase();add('報酬',`${values.proposed_currency||'幣別待確認'} ${money[2]||''}${money[3]}`,currency?'explicit':'partial')}
 const benefit=sentences.find(s=>/complimentary products|free products|retail value|at no cost/i.test(s));if(benefit){const amount=benefit.match(/(?:approximately|retail value:?)[^$\d]*\$?([\d,]+)/i)?.[1];values.expected_benefit=amount?`${product&&benefit.includes(product)?product:'Complimentary products'} (approximate value $${amount})`:benefit;add('額外效益',values.expected_benefit)}
 // Anchor each date to its own clause, not the first date anywhere in a mixed sentence.
 const launchSentence=sentences.find(s=>/week of.+launch|launch.+week of/i.test(s))
 const launch=dateFrom(launchSentence),launchYear=launch?.label.match(/20\d{2}/)?.[0]
 const postingCue=/published (?:by|between|from)|go live(?: sometime)? (?:by|between|from)|live by|post by|publish(?:ing)? deadline|(?:posting|publishing) window/i
 const postingSentences=sentences.filter(s=>postingCue.test(s))
 const publishSentence=postingSentences.find(s=>/live by|post by|published by/i.test(s))||postingSentences[0]
 const postingClause=publishSentence?.slice(publishSentence.search(postingCue)).split(/,?\s+and\s+(?:we|you|I)\b/i)[0]
 const publish=dateFrom(postingClause,launchYear||postingSentences.map(s=>s.match(/20\d{2}/)?.[0]).find(Boolean))
 const draftCue=/\b(?:drafts?|first cut|initial version|preview|submit by)\b/i
 const draftSentence=sentences.find(s=>draftCue.test(s))
 const draftClause=draftSentence?.slice(draftSentence.search(draftCue)).split(/,?\s+and\s+(?:we|you|I)\b/i)[0]
 const draft=dateFrom(draftClause,publish?.label.match(/20\d{2}/)?.[0]||launchYear)
 const relative=draftClause?.match(/(?:(?:at least|approximately|about)\s+)?(?:\d+|one|two|three|a)\s+(?:days?|weeks?)\s+(?:beforehand|before\s+(?:posting|publication))/i)?.[0]?.replace(/beforehand/i,'before posting')
 if(publish?.iso)values.publish_date=publish.iso
 if(draft?.iso)values.delivery_date=draft.iso
 const timing=[]
 if(launch){add('Launch window','Week of '+launch.label);timing.push('Launch window: Week of '+launch.label)}
 if(publish){add('發布日期',publish.label);timing.push('Posting window: '+publish.label)}
 if(draft||relative){const approximate=relative&&/approximately|about/i.test(relative);add(approximate?'Draft timing':'Draft deadline',draft?.label||relative,approximate?'partial':'explicit');timing.push((approximate?'Draft timing: ':'Draft deadline: ')+(draft?.label||relative))}
 if(!publish){const vague=sentences.find(s=>/(?:posting|publish|go live|post|content|launch)/i.test(s)&&/(?:around|approximately|sometime|could).*(?:mid-|October|November|December|January|February|March|April|May|June|July|August|September)/i.test(s));if(vague){add('發布時間',vague,'partial');timing.push('Posting timing: '+vague)}}
 if(timing.length)values.other_requirements=[values.other_requirements,...timing].filter(Boolean).join('\n')
 const payment=sentences.find(s=>/\bpayment\b|\bnet\s*(?:30|45|60|90)\b/i.test(s));if(payment){values.payment_terms=payment; if(/\d+\s+days|net\s*\d+/i.test(payment))add('付款條件',payment)}
 const organic=sentences.find(s=>/repost|organic/i.test(s)),paid=sentences.find(s=>/paid social|paid advertising|paid ads|paid usage|paid media|digital marketing/i.test(s))
 // Keep scopes separate in persisted text; a duration on organic never covers paid use.
 const organicDuration=organic&&usageDuration(organic.split(/(?:and|but)\s+(?:use|paid|we would)/i)[0]),paidIndex=sentences.indexOf(paid),paidFollow=sentences[paidIndex+1]
 const paidText=paid?(paid+(paidFollow&&/paid usage|usage period|usage duration|additional.*fee|duration.*fee|reach out separately|contact you separately/i.test(paidFollow)?' '+paidFollow:'')):null
 const paidExcluded=Boolean(paidText&&/paid (?:media|usage|advertising)(?: usage)?\s+is not included/i.test(paidText))
 const paidDeferred=paidExcluded||Boolean(paidText&&/(?:not currently planning|not (?:currently )?authorized|no paid (?:ads|usage))/i.test(paidText)&&/(?:later|separately|before using|if (?:that|we))/i.test(paidText))
 const paidDuration=!paidDeferred&&paidText&&usageDuration(paid===organic?paidText.slice(paidText.search(/paid social|paid advertising|digital marketing/i)):paidText)
 const paidFeePending=Boolean(!paidDeferred&&paidText&&/(?:fee|pricing|cost)/i.test(paidText)&&/(?:not (?:yet )?(?:finalized|agreed|determined)|to be (?:finalized|agreed|determined|discussed)|tbd|pending|not yet been finalized)/i.test(paidText))
 if(organic||paid){values.license_media=[...(organic?['Organic reposting']:[]),...(paid?[paidDeferred?'Paid: not authorized':'Paid / digital marketing']:[])];values.license_duration=[...(organicDuration?['Organic: '+organicDuration]:[]),...(paidDuration?['Paid: '+paidDuration]:[]),...(paidDeferred?['Paid: not currently authorized']:paid&&organicDuration&&!paidDuration?['Paid: unknown']:[]),...(paidFeePending?['Paid fee: unknown']:[])].join('\n')||undefined;if(paidDeferred)values.ad_usage=false;else if(paid&&/paid social|paid advertising/i.test(paid)&&!/option|would like/i.test(paid))values.ad_usage=true}
 const genericUsage=sentences.find(s=>/usage rights/i.test(s)),genericDuration=usageDuration(genericUsage)
 if(!organic&&!paid&&genericUsage){values.license_media=['Usage rights'];if(genericDuration)values.license_duration=genericDuration;add('授權條件',genericUsage,genericDuration?'explicit':'partial')}
 if(organicDuration)add('Organic usage',organic)
 if(paidDeferred)add(paidExcluded?'Paid media':'Paid advertising','目前未授權；若品牌未來需要，將另行協商期限與費用。')
 else if(paid&&organicDuration)add('Paid advertising',[paidDuration||'使用範圍已提出，期限未定',...(paidFeePending?['額外授權費用未定']:[])].join('；'),paidDuration&&!paidFeePending?'explicit':'partial')
 const sharing=sentences.find(s=>/share (?:your |the )?content on (?:our|brand-owned|owned) channels/i.test(s))
 if(sharing&&!organic){
  values.license_media=[...(values.license_media||[]),'Brand-owned sharing']
  const possibleMarketing=/potentially|possibly|maybe|may|could/i.test(sharing)&&/marketing/i.test(sharing)
  if(possibleMarketing)values.license_media.push('Possible marketing')
  values.license_duration=[values.license_duration,'Organic: unknown',...(possibleMarketing?['Marketing: possible; scope/duration/fee unknown']:[])].filter(Boolean).join('\n')
  add('內容授權',sharing,'partial')
 }
 const website=sentences.find(s=>/\bwebsite\b/i.test(s)&&/feature|use|clip|content/i.test(s))
 if(website){
  const period=durationIn(website)||website.match(/during the campaign/i)?.[0]
  values.license_media=[...(values.license_media||[]),'Website: content clip']
  values.license_duration=[values.license_duration,...(period?['Website: '+period]:[])].filter(Boolean).join('\n')||undefined
  add('Website usage',website,durationIn(website)?'explicit':'partial')
 }
 const exclusivity=sentences.find(s=>/competing\s+(?:[\w/-]+\s+){0,8}brands|competitor|other\s+(?:[\w/-]+\s+){0,8}brands/i.test(s));if(exclusivity){values.competitor_restriction=exclusivity;add('競品限制',exclusivity,exclusivityConfidence(exclusivity).partial?'partial':'explicit')}
 const revision=text.match(/(?:up to|maximum of|at most|no more than)\s+(\d+|one|two|three)\s+(?:rounds? of\s+)?(?:reasonable\s+)?(?:revisions?|edits?|revision rounds?)/i)||text.match(/(\d+|one|two|three)\s+(?:revision rounds?|rounds? of revisions?)\s+(?:maximum|max|included)/i)||text.match(/(?:include|includes)\s+(\d+|one|two|three)\s+rounds? of revisions?/i)||text.match(/(\d+|one|two|three)\s+rounds? of revisions?,?\s+with additional/i)
 if(revision){
  values.revision_limit=Number(revision[1])||({one:1,two:2,three:3}[revision[1].toLowerCase()])||0
  const policy=sentences.find(s=>/revisions?/i.test(s)&&/additional.*(?:factual|corrections|changes)/i.test(s))
  if(policy){values.other_requirements=[values.other_requirements,'Revision policy: '+policy].filter(Boolean).join('\n');add('修改條件',policy,'partial')}
  else add('修改次數',String(values.revision_limit))
 }
 if(!revision){const unlimited=sentences.find(s=>/\bunlimited revisions?|no limit on revisions?\b/i.test(s));if(unlimited){values.other_requirements=[values.other_requirements,'Revision policy: '+unlimited].filter(Boolean).join('\n');add('修改條件',unlimited)}}
 return {values,brand,rows}
}
// Recomputed from editable saved fields, rather than stale extraction metadata.
export function scopedTerms(model){
 const duration=model.license_duration||'',media=(model.license_media||[]).join(' ')
 const paidDeferred=model.ad_usage===false&&/Paid\s*:\s*not currently authorized/i.test(duration)
 const paid=!paidDeferred&&/paid|digital marketing/i.test(media+' '+duration)
 const scoped=/organic\s*:|paid\s*:/i.test(duration)
 const paidLine=duration.split(/\n|;/).find(l=>/^\s*Paid\s*:/i.test(l))
 const paidDurationUnknown=paid&&scoped&&!durationIn(paidLine)&&!/permanent|perpetual|永久/i.test(paidLine||'')
 const paidFeeUnknown=paid&&/^\s*Paid fee\s*:\s*(?:未定|unknown|tbd|pending)/im.test(duration)
 const paidUnknown=paidDurationUnknown||paidFeeUnknown
 const websiteLine=duration.split(/\n/).find(l=>/^Website:/i.test(l))
 const websiteUnknown=/website/i.test(media)&&!durationIn(websiteLine)
 const revisionPartial=model.revision_limit!=null&&/^Revision policy:.*additional.*(?:factual|corrections|changes)/im.test(model.other_requirements||'')
 const draftApproximate=/^Draft timing:.*(?:approximately|about)/im.test(model.other_requirements||'')&&!model.delivery_date
 const platformPartial=/^Possible platforms:/im.test(model.other_requirements||'')
 const formatPartial=/short-form content/i.test(model.content_format||'')
 const postingPartial=/^Posting timing:/im.test(model.other_requirements||'')&&!model.publish_date
 const sharingPartial=/Brand-owned sharing/i.test(media)&&!durationIn(duration.split('\n').find(l=>/^Organic:/i.test(l)))
 const restriction=model.competitor_restriction||''
 const exclusivityUnknown=exclusivityConfidence(restriction).partial
 return {paidUnknown,paidDurationUnknown,paidFeeUnknown,exclusivityUnknown,websiteUnknown,revisionPartial,draftApproximate,platformPartial,formatPartial,postingPartial,sharingPartial}
}
