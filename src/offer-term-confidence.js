// Confidence is local to the platform mention; modal language must not become a confirmed platform.
export function platformMentions(text){
 const names={instagram:'Instagram',tiktok:'TikTok',youtube:'YouTube',facebook:'Facebook',threads:'Threads'},found=new Map()
 for(const clause of text.split(/[.!?;]|,|\bbut\b/i)){
  for(const m of clause.matchAll(/\b(Instagram|TikTok|YouTube|Facebook|Threads)\b/gi)){
   const prefix=clause.slice(0,m.index),name=names[m[1].toLowerCase()]
   const uncertain=/(?:maybe|potentially|possibly|considering|could(?: also)? (?:use|publish on)|may(?: also)? (?:use|publish on))\b[^.!?;]{0,90}$/i.test(prefix)
   const previous=found.get(name)
   found.set(name,{name,status:uncertain||previous?.status==='partial'?'partial':'explicit',evidence:uncertain?clause.trim():previous?.evidence||clause.trim()})
  }
 }
 return [...found.values()]
}
export function exclusivityConfidence(text){
 const scopeVague=/\bdirect competitors?\b/i.test(text)
 const periodVague=/\b(?:during|around)\s+(?:the\s+)?campaign(?: period| duration)?\b/i.test(text)&&!/(?:from|between)\s+.+\s+(?:to|and|through|until)\s+/i.test(text)
 return {partial:scopeVague||periodVague,scopeVague,periodVague}
}
