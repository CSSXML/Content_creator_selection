import {z} from 'zod'
import {communityCategories} from '../shared/community-categories.js'
import {collaborationNeeds,contributionKinds} from '../shared/opportunities.js'
import {creatorRoles,eventModes} from '../shared/creator-roles.js'
import {body,check,HttpError,rate,adminOnly} from './core.js'
const offset=z.number().int().min(0).max(10000).default(0)
const category=z.enum(Object.keys(communityCategories))
const eventDate=z.union([z.literal(''),z.iso.date()]).default('')
const link=z.union([z.literal(''),z.url().max(1000).refine(v=>['https:','http:'].includes(new URL(v).protocol))]).default('')
const creatorRole=z.enum(creatorRoles.map(r=>r.key))
const roleTags=z.array(creatorRole).max(3).refine(v=>new Set(v).size===v.length,'角色不可重複').default([])
const eventMode=z.enum(Object.keys(eventModes))
const linkedEvent=z.uuid().nullable().default(null)
const post=z.object({id:z.uuid(),category,creator_roles:roleTags,brand_name:z.string().trim().max(160).default(''),event_name:z.string().trim().max(160).default(''),event_mode:eventMode.default('unspecified'),title:z.string().trim().min(1).max(160),content:z.string().trim().min(1).max(6000),event_date:eventDate,location:z.string().trim().max(200).default(''),organizer:z.string().trim().max(200).default(''),event_url:link,event_post_id:linkedEvent,availability:z.string().trim().max(200).default(''),content_type:z.string().trim().max(160).default('')}).strict().refine(v=>!v.event_post_id||(['create_together','experience'].includes(v.category)&&v.event_post_id!==v.id),'活動連結僅供共創與活動經驗貼文使用。')
const kind=z.enum(Object.keys(contributionKinds)),need=z.enum(Object.keys(collaborationNeeds))
export const forumSchemas={'brand-context':z.object({brand:z.string().trim().min(1).max(160)}).strict(),attendance:z.object({post_id:z.uuid(),status:z.enum(['interested','going']).nullable(),creator_roles:roleTags}).strict(),attendees:z.object({post_id:z.uuid(),status:z.enum(['interested','going']),offset}).strict(),get:z.object({post_id:z.uuid()}).strict(),list:z.object({brand_exact:z.boolean().optional(),event_post_id:z.uuid().optional(),category:category.optional(),creator_role:creatorRole.optional(),brand:z.string().trim().max(160).optional(),event_name:z.string().trim().max(160).optional(),event_mode:eventMode.optional(),offset}).strict().refine(v=>!v.brand_exact||(v.category==='pricing'&&!!v.brand?.trim()),'品牌精確篩選需要品牌與合作報價分類。'),create:post,edit:post,remove:z.object({id:z.uuid()}).strict(),comments:z.object({post_id:z.uuid(),kind:kind.optional(),need:need.optional(),creator_role:creatorRole.optional(),offset}).strict(),comment:z.object({id:z.uuid(),post_id:z.uuid(),kind:kind.default('discussion'),needs:z.array(need).max(4).refine(v=>new Set(v).size===v.length).default([]),can_offer:z.string().trim().max(1000).default(''),availability:z.string().trim().max(200).default(''),work_url:link,creator_roles:roleTags,content:z.string().trim().min(1).max(2000)}).strict(),'remove-comment':z.object({id:z.uuid()}).strict(),interest:z.object({post_id:z.uuid(),interested:z.boolean()}).strict(),report:z.object({post_id:z.uuid(),reason:z.string().trim().min(1).max(1000)}).strict(),reports:z.object({offset}).strict(),moderate:z.object({post_id:z.uuid(),hide:z.boolean()}).strict()}
export async function forumRoute(req,env,db,profile,path){
 const action=path.split('/').pop()
 if(req.method!=='POST'||!forumSchemas[action])throw new HttpError(404,'找不到此功能。')
 if(profile.env_admin&&!['reports','moderate'].includes(action))throw new HttpError(403,'僅可管理檢舉。')
 if(['reports','moderate'].includes(action))adminOnly(profile)
 const input=forumSchemas[action].parse(await body(req))
 await rate(req,env,db.admin,'forum-'+action,['create','comment','report'].includes(action)?30:120)
 return check(await db.admin.rpc('creator_forum',{p_owner:profile.id,p_action:action,p_input:input,p_environment:!!profile.env_admin}))
}
