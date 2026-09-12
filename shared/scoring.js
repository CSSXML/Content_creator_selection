import { reviewGaps } from './review.js'
export const dimensions = ['value', 'fit', 'stage', 'risk', 'history']
export const labels = { value: '報價合理性', fit: '品牌契合度', stage: '階段效益', risk: '合作條件風險', history: '歷史評分參考' }
export const defaultBands = [{ ratio: 0, score: 0 }, { ratio: .5, score: 30 }, { ratio: .8, score: 60 }, { ratio: 1, score: 80 }, { ratio: 1.2, score: 100 }]
export const defaultWeights = { value_weight: 30, fit_weight: 20, stage_weight: 20, risk_weight: 15, history_weight: 15 }
const unique = a => [...new Set(a || [])]
const number = n => n == null || n === '' ? null : Number(n)
export function weighted(scores, weights, keys = dimensions) {
  const available = keys.filter(k => Number.isFinite(scores[k]) && Number(weights[k + '_weight']) > 0)
  const sum = available.reduce((s, k) => s + Number(weights[k + '_weight']), 0)
  return sum ? Math.round(available.reduce((s, k) => s + scores[k] * Number(weights[k + '_weight']), 0) / sum * 100) / 100 : null
}
export function grade(total) {
  return total == null ? '尚無足夠資料' : total >= 85 ? '強烈建議接' : total >= 65 ? '建議接，可協商' : total >= 40 ? '需審慎評估' : '不建議接'
}
function baseScore(deal, context) {
  const { preferences = {}, rules = [], sponsors = [], systemRules = {} } = context
  const tags = unique([...(deal.category_tags || []), ...(sponsors.find(s => s.id === deal.sponsor_id)?.tags || [])])
  const blocked = tags.filter(t => (preferences.blacklist_category_tags || []).includes(t))
  const preferred = preferences.preferred_category_tags || []
  const hits = tags.filter(t => preferred.includes(t))
  const amount = number(deal.final_amount ?? deal.proposed_amount)
  const currency = deal.final_amount != null ? deal.final_currency : deal.proposed_currency
  const rule = rules.find(r => r.content_format === deal.content_format && r.currency === currency)
  let value = null, valueReason = '尚未設定此內容形式／幣別的基準價'
  if (rule && Number(rule.target_price) > 0 && amount != null) {
    const ratio = amount / Number(rule.target_price)
    const bands = [...(rule.score_bands || systemRules.value_bands || defaultBands)].sort((a, b) => a.ratio - b.ratio)
    value = [...bands].reverse().find(b => ratio >= b.ratio)?.score ?? 0
    valueReason = `${amount} ${currency} ÷ 個人基準 ${rule.target_price} = ${ratio.toFixed(2)} 倍；依級距 ${value} 分`
  } else if (amount == null) valueReason = '報酬待確認'
  const riskItems = preferences.risk_check_items ?? systemRules.risk_check_items ?? []
  const enabled = riskItems.filter(r=>r.enabled)
  const unconfirmed = enabled.filter(r=>!['clear','issue'].includes(deal.risk_checks?.[r.key]))
  const applied = enabled.filter(r => deal.risk_checks?.[r.key]==='issue' || (!deal.risk_checks?.[r.key] && (deal.risk_flags || []).includes(r.key)))
  const risk = unconfirmed.length ? null : Math.max(0, 100 - applied.reduce((sum, r) => sum + Number(r.deduction), 0))
  return { tags, excluded: blocked.length > 0 || deal.status === 'declined', exclusion: blocked.length ? `命中雷區：${blocked.join('、')}` : deal.status === 'declined' ? '已婉拒，不納入評分' : null,
    scores: { value, fit: hits.length ? Math.round(hits.length / Math.max(tags.length, 1) * 100) : 50, stage: deal.stage_value_score == null ? null : deal.stage_value_score * 10, risk },
    reasons: { value: valueReason, fit: hits.length ? `案件與廠商 ${tags.length} 個不重複標籤，命中 ${hits.length} 個偏好` : '無偏好標籤命中，採中性 50 分', stage: deal.stage_value_score == null ? '非金錢價值待評估' : `人工 ${deal.stage_value_score} / 10 × 10`, risk: unconfirmed.length ? `${unconfirmed.length} 項風險待確認，暫不給分` : applied.length ? applied.map(r => `${r.label} −${r.deduction}`).join('；') : '已確認項目暫無扣分；仍須檢視合作條件' } }
}
export function scoreDeals(deals, context) {
  const weights = context.weights || defaultWeights
  const bases = deals.map(d => baseScore(d, context))
  const sponsorGroups = new Map(), tagGroups = new Map(), categoryCache = new Map(), pastScores = new Map()
  const add = (map, key, i) => { if (!map.has(key)) map.set(key, new Set()); map.get(key).add(i) }
  deals.forEach((d, i) => {
    const score = weighted(bases[i].scores, weights, dimensions.slice(0, 4))
    if (d.status !== 'collaborated' || bases[i].excluded || score == null) return
    pastScores.set(i, score)
    add(sponsorGroups, d.sponsor_id, i)
    bases[i].tags.forEach(t => add(tagGroups, t, i))
  })
  const aggregate = ids => ({ ids, sum: [...ids].reduce((s, i) => s + pastScores.get(i), 0) })
  const sponsors = new Map([...sponsorGroups].map(([k, ids]) => [k, aggregate(ids)]))
  const withoutSelf = (group, i) => ({ count: (group?.ids.size || 0) - (group?.ids.has(i) ? 1 : 0), sum: (group?.sum || 0) - (group?.ids.has(i) ? pastScores.get(i) : 0) })
  return deals.map((deal, i) => {
    const b = bases[i]
    let peers = withoutSelf(sponsors.get(deal.sponsor_id), i), source = '同廠商'
    if (!peers.count) {
      const key = JSON.stringify([...b.tags].sort())
      if (!categoryCache.has(key)) categoryCache.set(key, aggregate(new Set(b.tags.flatMap(t => [...(tagGroups.get(t) || [])]))))
      peers = withoutSelf(categoryCache.get(key), i); source = '同品類'
    }
    const history = peers.count ? peers.sum / peers.count : 50
    const scores = { ...b.scores, history }
    const total = b.excluded ? null : weighted(scores, weights)
    const review_gaps=reviewGaps(deal,context.preferences?.risk_check_items ?? context.systemRules?.risk_check_items ?? [])
    return { ...deal, score: { ...b, scores, reasons: { ...b.reasons, history: peers.count ? `${source} ${peers.count} 筆已合作案件的前四維平均（依目前規則重算，非實際成效）` : '尚無可比較歷史；50 為中性預設，非歷史證據' }, total, grade: b.excluded ? '已排除' : review_gaps.length ? '條件待確認，暫不提供接受建議' : grade(total), review_gaps, calculation_version:'review-v2', weights, missing: dimensions.filter(k => scores[k] == null) } }
  })
}
