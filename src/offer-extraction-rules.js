// Conservative English invitation rules. Never infer a currency from a bare dollar sign.
const durationPattern=String.raw`(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(?:days?|months?|years?)`
export const durationIn=text=>text?.match(new RegExp(durationPattern,'i'))?.[0]
const flat=text=>text.replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim()
const monthPattern='January|February|March|April|May|June|July|August|September|October|November|December'
const datePattern=new RegExp(`\\b(${monthPattern})\\s+(\\d{1,2})(?:\\s*[–—-]\\s*(\\d{1,2}))?(?:,?\\s+(20\\d{2}))?`,'i')
function dateFrom(sentence,year){
 const m=sentence?.match(datePattern);if(!m)return null
 const y=m[4]||year,month=monthPattern.split('|').findIndex(x=>x.toLowerCase()===m[1].toLowerCase())+1
 const day=Number(m[2]),iso=y&&!m[3]?`${y}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`:undefined
 if(day>31||day<1||m[3]&&(+m[3]>31||+m[3]<day))return null
 return {label:`${m[1]} ${m[2]}${m[3]?'–'+m[3]:''}${y?', '+y:''}`,iso}
}
export function parseEnglishInvitation(raw){
 const text=flat(raw),sentences=text.split(/(?<=[.!?])\s+(?=[A-Z])/),values={},rows=[]
 const add=(label,value,status='explicit')=>{if(value)rows.push({label,value,status})}
 // Brand anchors: collaboration phrase, subject and signature corroboration.
 const anchor=text.match(/(?:collaborat(?:e|ion) with)\s+([A-Z][\w&-]*(?:\s+[A-Z][\w&-]*){0,3})/)?.[1]||text.match(/participate in\s+([A-Z][\w&-]*)'s/)?.[1]||text.match(/(?:Opportunity\s*[–—-]\s*)([A-Z][\w&-]*(?:\s+[A-Z][\w&-]*)*?)(?=\s+Campaign)/)?.[1]
 const signature=raw.trim().split(/\r?\n/).filter(l=>l.trim()).at(-1)?.trim()
 const brand=anchor&&signature?.startsWith(anchor)&&signature.length<100?signature:anchor
 add('合作品牌',brand)
 const product=text.match(/(?:highlight our|launch of our new|introduc(?:e|ing) our(?: new)?)\s+(.+?)(?=\s+and\s|[.!?])/i)?.[1]
 if(product){values.product_name=product;add('產品名稱',product)}
 const platforms=[...new Set([...text.matchAll(/\b(TikTok|Instagram|YouTube|Facebook|Threads)\b/gi)].map(m=>({tiktok:'TikTok',instagram:'Instagram',youtube:'YouTube',facebook:'Facebook',threads:'Threads'}[m[1].toLowerCase()])))];if(platforms.length){values.platform=platforms.join(', ');add('平台',values.platform)}
 const items=[...text.matchAll(/\b(\d+)\s+((?:(?:TikTok|Instagram|YouTube|Facebook|Threads)\s*)?(?:Story frames?|Stories|Reels?|posts?|videos?|Shorts?)|TikTok)(?:\s*\(([^)]*(?:seconds|秒)[^)]*)\))?/gi)].filter(m=>+m[1]<=100000)
 if(items.length){values.quantity=items.reduce((sum,m)=>sum+Number(m[1]),0);values.content_format=items.map(m=>`${m[1]} ${m[2]}${m[3]?' ('+m[3]+')':''}`).join(' + ');add('交付內容',values.content_format.replaceAll(' + ','\n'))}
 const feeSentence=sentences.find(s=>/creator fee|compensation|proposed (?:creator )?fee|flat fee/i.test(s))?.split(/creator fee|compensation|proposed (?:creator )?fee|flat fee/i).slice(1).join(' ')
 const money=feeSentence?.match(/(?:(USD|TWD|EUR|GBP|CAD|AUD)\s*)?([$€£])?\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(USD|TWD|EUR|GBP|CAD|AUD)?/i)
 if(money){values.proposed_amount=Number(money[3].replaceAll(',',''));const currency=money[1]||money[4]||({'€':'EUR','£':'GBP'}[money[2]]);if(currency)values.proposed_currency=currency.toUpperCase();add('報酬',`${values.proposed_currency||'幣別待確認'} ${money[2]||''}${money[3]}`,currency?'explicit':'partial')}
 const benefit=sentences.find(s=>/complimentary products|retail value|at no cost/i.test(s));if(benefit){const amount=benefit.match(/(?:approximately|retail value:?)[^$\d]*\$?([\d,]+)/i)?.[1];values.expected_benefit=amount?`免費產品（價值約 $${amount}）`:benefit;add('額外效益',values.expected_benefit)}
 const publishSentence=sentences.find(s=>/published by|go live (?:by|between)|publish(?:ing)? deadline|(?:posting|publishing) window/i.test(s))
 const publish=dateFrom(publishSentence),draftSentence=sentences.find(s=>/(?:draft|submit by)/i.test(s)&&(/no later than|due|submit|before posting|drafts? by/i.test(s)))
 const draft=dateFrom(draftSentence,publish?.label.match(/20\d{2}/)?.[0]);const relative=draftSentence?.match(/(?:at least\s+)?\d+\s+days?\s+before\s+(?:posting|publication)/i)?.[0]
 if(publish?.iso)values.publish_date=publish.iso
 if(draft?.iso)values.delivery_date=draft.iso
 const timing=[];if(publish){add('發布日期',publish.label);timing.push('發布期間：'+publish.label)}if(draft||relative){add('Draft deadline',draft?.label||relative);timing.push('Draft deadline：'+(draft?.label||relative))}if(timing.length)values.other_requirements=timing.join('\n')
 const payment=sentences.find(s=>/\bpayment\b|\bnet\s*(?:30|45|60|90)\b/i.test(s));if(payment){values.payment_terms=payment; if(/\d+\s+days|net\s*\d+/i.test(payment))add('付款條件',payment)}
 const organic=sentences.find(s=>/repost|organic/i.test(s)),paid=sentences.find(s=>/paid social|paid advertising|digital marketing/i.test(s))
 // Keep scopes separate in persisted text; a duration on organic never covers paid use.
 const organicDuration=organic&&durationIn(organic.split(/(?:and|but)\s+(?:use|paid|we would)/i)[0]),paidIndex=sentences.indexOf(paid),paidFollow=sentences[paidIndex+1]
 const paidText=paid?(paid+(paidFollow&&/paid usage|usage period|usage duration|additional.*fee|duration.*fee/i.test(paidFollow)?' '+paidFollow:'')):null
 const paidDuration=paidText&&durationIn(paid===organic?paidText.slice(paidText.search(/paid social|paid advertising|digital marketing/i)):paidText)
 const paidFeePending=Boolean(paidText&&/(?:fee|pricing|cost)/i.test(paidText)&&/(?:not (?:yet )?(?:finalized|agreed|determined)|to be (?:finalized|agreed|determined|discussed)|tbd|pending|not yet been finalized)/i.test(paidText))
 if(organic||paid){values.license_media=[...(organic?['Organic reposting']:[]),...(paid?['Paid / digital marketing']:[])];values.license_duration=[...(organicDuration?['Organic: '+organicDuration]:[]),...(paidDuration?['Paid: '+paidDuration]:[]),...(paid&&organicDuration&&!paidDuration?['Paid: 未定']:[]),...(paidFeePending?['Paid fee: 未定']:[])].join('\n')||undefined;if(paid&&/paid social|paid advertising/i.test(paid)&&!/option|would like/i.test(paid))values.ad_usage=true}
 const genericUsage=sentences.find(s=>/usage rights/i.test(s)),genericDuration=durationIn(genericUsage)
 if(!organic&&!paid&&genericUsage){values.license_media=['Usage rights'];if(genericDuration)values.license_duration=genericDuration;add('授權條件',genericUsage,genericDuration?'explicit':'partial')}
 if(organicDuration)add('Organic usage',organic)
 if(paid&&organicDuration)add('Paid advertising',[paidDuration||'使用範圍已提出，期限未定',...(paidFeePending?['額外授權費用未定']:[])].join('；'),paidDuration&&!paidFeePending?'explicit':'partial')
 const exclusivity=sentences.find(s=>/competing\s+(?:[\w-]+\s+){0,8}brands|competitor|other\s+(?:[\w-]+\s+){0,8}brands/i.test(s));if(exclusivity){values.competitor_restriction=exclusivity;add('競品限制',exclusivity,/during the campaign period/i.test(exclusivity)?'partial':'explicit')}
 const revision=text.match(/(?:up to|maximum of|at most|no more than)\s+(\d+|one|two|three)\s+(?:rounds? of\s+)?(?:reasonable\s+)?(?:revisions?|edits?|revision rounds?)/i)||text.match(/(\d+)\s+(?:revision rounds?|rounds? of revisions?)\s+(?:maximum|max|included)/i)
 if(revision){values.revision_limit=Number(revision[1])||({one:1,two:2,three:3}[revision[1].toLowerCase()])||0;add('修改次數',String(values.revision_limit))}
 return {values,brand,rows}
}
// Recomputed from editable saved fields, rather than stale extraction metadata.
export function scopedTerms(model){
 const duration=model.license_duration||'',media=(model.license_media||[]).join(' ')
 const paid=/paid|digital marketing/i.test(media+' '+duration)
 const scoped=/organic\s*:|paid\s*:/i.test(duration)
 const paidLine=duration.split(/\n|;/).find(l=>/^\s*Paid\s*:/i.test(l))
 const paidDurationUnknown=paid&&scoped&&!durationIn(paidLine)&&!/permanent|perpetual|永久/i.test(paidLine||'')
 const paidFeeUnknown=paid&&/^\s*Paid fee\s*:\s*(?:未定|unknown|tbd|pending)/im.test(duration)
 const paidUnknown=paidDurationUnknown||paidFeeUnknown
 const restriction=model.competitor_restriction||''
 const exclusivityUnknown=/during the campaign period/i.test(restriction)&&!/(?:from|between)\s+.+\s+(?:to|and|through|until)\s+/i.test(restriction)
 return {paidUnknown,paidDurationUnknown,paidFeeUnknown,exclusivityUnknown}
}
