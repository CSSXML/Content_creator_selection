// Comparisons describe recorded facts, never infer a market price or missing rights.
const present=v=>v!==undefined&&v!==null&&v!==''&&(!Array.isArray(v)||v.length>0)
const display=v=>!present(v)?'未記錄':typeof v==='boolean'?(v?'允許':'不允許'):Array.isArray(v)?v.join('、'):String(v)
const canonical=v=>JSON.stringify(Array.isArray(v)?[...v].sort():v)
const terms=[['platform','平台'],['content_format','內容形式'],['quantity','交付數量'],['license_duration','授權期限'],['license_region','授權地區'],['license_media','授權媒體'],['ad_usage','廣告使用'],['account_boost_permission','帳號投放'],['revision_limit','修改上限'],['payment_terms','付款條件'],['competitor_restriction','競品限制']]
export function compareOffer(current,previous,outcome){
 const differences=terms.filter(([key])=>!present(current[key])||!present(previous[key])||canonical(current[key])!==canonical(previous[key])).map(([key,label])=>({key,label,before:display(previous[key]),after:display(current[key]),missing:!present(current[key]),question:!present(current[key])?`請確認本次的${label}。`:present(previous[key])?`請確認${label}「${display(current[key])}」的適用範圍，以及是否影響報價。`:null}))
 const oldAmount=previous.final_amount??previous.proposed_amount,oldCurrency=previous.final_amount!=null?previous.final_currency:previous.proposed_currency
 const newAmount=current.proposed_amount,newCurrency=current.proposed_currency
 const comparable=previous.status==='collaborated'&&['platform','content_format','quantity'].every(k=>present(current[k])&&present(previous[k])&&current[k]===previous[k])&&current.quantity>0
 const price=oldAmount!=null&&newAmount!=null&&oldCurrency&&oldCurrency===newCurrency&&comparable?`本次提案較歷史${previous.final_amount!=null?'成交':'提案'}金額${newAmount>=oldAmount?'增加':'減少'} ${Math.abs(newAmount-oldAmount).toLocaleString()} ${newCurrency}；授權與其他條件仍需分別確認。`:'幣別、交付範圍或金額資料不足以直接比較報酬。'
 const learning=previous.status==='collaborated'?[outcome?.next_adjustment?.trim(),outcome?.creative_review?.lesson?.trim()].filter(Boolean).join('；'):''
 return {differences,price,learning,questions:[...new Set(differences.map(d=>d.question).filter(Boolean))]}
}
export function comparisonDraft(current,references,outcomes=[]){
 const comparisons=references.map(d=>({deal:d,...compareOffer(current,d,outcomes.find(o=>o.deal_id===d.id))}))
 return {reasoning:comparisons.map(c=>`參考「${c.deal.product_name||'未命名合作'}」：${c.price}\n${c.differences.map(d=>`${d.label}：過去 ${d.before} → 本次 ${d.after}`).join('\n')}${c.learning?`\n過去回顧提醒：${c.learning}`:''}`).join('\n\n'),reply_draft:['謝謝邀約！在確認合作前，想先釐清以下條件：',...[...new Set(comparisons.flatMap(c=>c.questions))].map((q,i)=>`${i+1}. ${q}`),'確認後，我們再一起確認合作範圍與報價。'].join('\n')}
}
