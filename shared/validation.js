import { z } from 'zod'
import {participationGoals,achievementOptions,returnOptions} from './opportunities.js'
import {ageBands} from './audience.js'
const demographics=z.object({male:z.array(z.enum(ageBands)).max(7),female:z.array(z.enum(ageBands)).max(7)}).strict()
const text = z.string().max(10000).nullable().optional()
const short = z.string().max(200).nullable().optional()
const money = z.number().finite().min(0).max(1e12).nullable().optional()
const tags = z.array(z.string().trim().min(1).max(30)).max(20).transform(a => [...new Set(a)])
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional()
const currency = z.string().regex(/^[A-Z]{3}$/).nullable().optional()
export const riskItem = z.object({ key: z.string().regex(/^[a-z0-9_]{1,60}$/), label: z.string().min(1).max(100), enabled: z.boolean(), deduction: z.number().int().min(0).max(100) }).strict()
export const bands = z.array(z.object({ ratio: z.number().min(0).max(10000), score: z.number().min(0).max(100) }).strict()).min(1).max(30).refine(a => a[0].ratio === 0 && a.every((x, i) => !i || x.ratio > a[i-1].ratio), '級距需從 0 起，比例不可重複且需遞增')
export const weightsSchema = z.object(Object.fromEntries(['value','fit','stage','risk','history'].map(k => [k+'_weight', z.number().finite().min(0).max(10000)]))).strict().refine(o => Object.values(o).some(n => n > 0), '至少一項權重大於 0')
const reviewState=z.enum(['unknown','clear','issue'])
const riskChecks=z.record(z.string().regex(/^[a-z0-9_]{1,60}$/),reviewState).refine(v=>Object.keys(v).length<=40)
const conditionChecks=z.object({deliverables:z.enum(['unknown','confirmed']).optional(),payment:z.enum(['unknown','confirmed']).optional(),rights:z.enum(['unknown','confirmed']).optional()}).strict()
const metric=z.object({name:z.string().trim().min(1).max(100),value:z.number().finite().min(0).max(1e15),unit:z.string().max(30),scope:z.enum(['post','account']),period_start:date,period_end:date,source:z.string().trim().min(1).max(500)}).strict().refine(m=>m.period_start&&m.period_end&&m.period_start<=m.period_end,'數據需填寫有效觀察期間')
export const decisionInput=z.object({id:z.uuid(),deal_id:z.uuid(),direction:z.enum(['accept','negotiate','decline']),reasoning:text,reply_draft:text,references:z.array(z.object({deal_id:z.uuid(),reason:z.string().trim().min(1).max(1000)}).strict()).max(20)}).strict().refine(v=>new Set(v.references.map(r=>r.deal_id)).size===v.references.length,'參考案不可重複')
const workUrl=z.union([z.literal(''),z.url().max(1000).refine(v=>['http:','https:'].includes(new URL(v).protocol))])
const creativeReview=z.object({completed_work:z.enum(Object.keys(achievementOptions)),found_partner:z.enum(Object.keys(achievementOptions)),creative_space:z.enum(Object.keys(achievementOptions)),would_return:z.enum(Object.keys(returnOptions)),work_url:workUrl,lesson:z.string().max(3000)}).strict()
export const resources = {
  sponsors: z.object({ name: z.string().trim().min(1).max(200), phone: short, email: z.union([z.email(), z.literal('')]).nullable().optional(), tags: tags.default([]) }),
  deals: z.object({ event_post_id:z.uuid().nullable().optional(),participation_goals:z.array(z.enum(Object.keys(participationGoals))).max(4).refine(v=>new Set(v).size===v.length).optional(),creative_plan:z.string().max(3000).optional(),planned_hours:z.number().finite().min(0).max(100000).nullable().optional(),sponsor_id: z.uuid(), product_name: short, product_type: short, category_tags: tags.default([]), offer_raw_text: text, platform: short, content_format: short, quantity: z.number().int().min(0).max(100000).nullable().optional(), delivery_date: date, publish_date: date, license_media: tags.default([]), license_region: short, license_duration: short, ad_usage: z.boolean().nullable().optional(), account_boost_permission: z.boolean().nullable().optional(), revision_limit: z.number().int().min(0).nullable().optional(), competitor_restriction: text, cancellation_terms: text, other_requirements: text, proposed_amount: money, proposed_currency: currency, final_amount: money, final_currency: currency, payment_terms: text, status: z.enum(['negotiating','collaborated','declined']), collab_date: date, decline_reason: text, stage_value_score: z.number().int().min(0).max(10).nullable().optional(), risk_flags: z.array(z.string().max(60)).max(40).default([]), notes: text,expected_benefit:text,condition_checks:conditionChecks.optional(),risk_checks:riskChecks.optional() }).refine(d => d.status !== 'collaborated' || d.collab_date, '已合作案件需填合作日期').refine(d => d.proposed_amount == null || d.proposed_currency, '提案金額需指定幣別').refine(d => d.final_amount == null || d.final_currency, '成交金額需指定幣別'),
  note_categories: z.object({ name: z.string().trim().min(1).max(100) }),
  sponsor_notes: z.object({ sponsor_id: z.uuid(), category_id: z.uuid().nullable().optional(), content: z.string().min(1).max(10000) }),
  base_price_rules: z.object({ content_format: z.string().min(1).max(100), currency: z.string().regex(/^[A-Z]{3}$/), min_acceptable: z.number().min(0), target_price: z.number().positive(), ideal_price: z.number().min(0), score_bands: bands.nullable().optional() }).refine(d => d.min_acceptable <= d.target_price && d.target_price <= d.ideal_price, '價格需為最低 ≤ 基準 ≤ 理想'),
  deal_decisions: z.object({ deal_id: z.uuid(), direction: z.enum(['accept','negotiate','decline']), reasoning: text, reply_draft: text }),
  deal_outcomes: z.object({ creative_review:creativeReview.optional(),deal_id: z.uuid(), final_conditions: z.object({ summary: text }), actual_hours: money, publish_result: text,benefit_status:z.enum(['achieved','partial','not_achieved','unknown']).optional(),reflection:text,next_adjustment:text,review_completed:z.boolean().optional(),performance_metrics:z.array(metric).max(20).optional() }),
}
export const settings = {
  profile: z.object({ nickname: short, follower_count:z.number().int().min(0).max(1e12).nullable().optional() }),
  context: z.object({ platform: short, content_type: short, audience_region: short, audience_language: short,current_audience:text,fan_demographics:demographics.optional(),target_audience:text, account_stage: z.enum(['cold_start','growth','mature']).nullable().optional(), goals: text, time_budget: short, production_cost: z.union([text,money]).transform(v=>v==null?v:String(v)) }),
  preferences: z.object({ preferred_category_tags: tags, blacklist_category_tags: tags, risk_check_items: z.array(riskItem).max(40) }),
  weights: weightsSchema,
  rules: z.object({ value_bands: bands, risk_check_items: z.array(riskItem).max(40) }),
}
export const memberSchema = z.object({ request_id: z.uuid(), username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,32}$/), email: z.email().toLowerCase(), nickname: z.string().min(1).max(100), role: z.enum(['member','admin']).default('member') })
