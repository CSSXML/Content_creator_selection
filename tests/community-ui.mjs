import assert from 'node:assert/strict'
import {chromium} from '@playwright/test'
import {settings} from '../shared/validation.js'
import {audienceText} from '../shared/audience.js'
import {defaultWeights,defaultBands} from '../shared/scoring.js'
const browser=await chromium.launch({headless:true,channel:'msedge'}),errors=[]
const a={id:'10000000-0000-4000-8000-000000000001',nickname:'Alpha',username:'alpha',role:'member',is_active:true},b={id:'10000000-0000-4000-8000-000000000002',nickname:'Beta',username:'beta',role:'member',is_active:true,follower_count:12000}
const contexts=new Map([[a.id,{current_audience:'原有粉絲描述'}],[b.id,{platform:'Instagram'}]])
let friendship=null,messages=[],failSend=true
async function pageFor(actor){const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.route('**/api/**',async route=>{
 const path=new URL(route.request().url()).pathname,body=route.request().postDataJSON(),peer=actor.id===a.id?b:a
 const relation=()=>({...peer,platform:contexts.get(peer.id)?.platform,friendship_id:friendship.id,status:friendship.status,requester_id:friendship.requester_id})
 let result={ok:true}
 if(path==='/api/me/activity')result={username:actor.username,login_count:3,friend_count:1,message_count:2,sponsor_count:1,score:15}
 else if(path==='/api/me')result=actor
 else if(path==='/api/state')result={profile:actor,context:contexts.get(actor.id),sponsors:[],deals:[],deal_outcomes:[],deal_decisions:[],base_price_rules:[],decision_references:[],offer_versions:[],deal_status_history:[],note_categories:[],preferences:null,personal_weights:null,system_weights:defaultWeights,system_rules:{value_bands:defaultBands,risk_check_items:[]}}
 else if(path==='/api/me/avatar')result=[]
 else if(path==='/api/settings/profile')Object.assign(actor,settings.profile.parse(body))
 else if(path==='/api/settings/context'){const parsed=settings.context.parse(body);if(parsed.fan_demographics)parsed.current_audience=audienceText(parsed.fan_demographics);contexts.set(actor.id,{...contexts.get(actor.id),...parsed})}
 else if(path==='/api/community/search')result=[friendship?relation():{...peer,platform:contexts.get(peer.id)?.platform}]
 else if(path==='/api/community/list')result=friendship?[relation()]:[]
 else if(path==='/api/community/request'){friendship={id:crypto.randomUUID(),requester_id:actor.id,status:'pending'}}
 else if(path==='/api/community/respond'){assert.notEqual(actor.id,friendship.requester_id);friendship.status=body.accept?'accepted':'declined'}
 else if(path==='/api/community/messages'){assert.equal(friendship.status,'accepted');result=[...messages].reverse().filter(m=>!body.before||BigInt(m.id)<BigInt(body.before)).slice(0,21)}
 else if(path==='/api/community/send'){if(failSend){failSend=false;return route.fulfill({status:503,json:{error:'測試暫時無法送出'}})}assert.equal(friendship.status,'accepted');messages.push({id:String(messages.length+1),sender_id:actor.id,content:body.content,created_at:new Date().toISOString()})}
 await route.fulfill({json:result})
 });return page}
try{
 const one=await pageFor(a),two=await pageFor(b)
 await one.goto('http://127.0.0.1:5173/settings/profile')
 await one.locator('.profile-username').filter({hasText:'alpha'}).waitFor();await one.locator('.activity-score').filter({hasText:'15'}).waitFor()
 assert.equal(await one.getByLabel('專業標籤',{exact:true}).count(),0);assert.equal(await one.getByLabel('帳號識別',{exact:true}).count(),0)
 await one.getByLabel('粉絲量',{exact:true}).fill('45678');await one.getByRole('button',{name:'儲存基本資料'}).click();await one.getByRole('status').filter({hasText:'設定已儲存'}).waitFor()
 await one.locator('[data-offer-field=platform] input').fill('TikTok')
 const male=one.getByRole('group',{name:'男性（可複選）',exact:true}),female=one.getByRole('group',{name:'女性（可複選）',exact:true})
 await male.getByLabel('26-35 歲',{exact:true}).check();await female.getByLabel('15-25 歲',{exact:true}).check();await female.getByLabel('76-85 歲',{exact:true}).check()
 await one.getByLabel('希望吸引的粉絲群',{exact:true}).fill('喜歡旅行的粉絲');await one.locator('[data-offer-field=production_cost] input').fill('每週 5 小時，交通費 500 元')
 await one.getByRole('button',{name:'儲存情境',exact:true}).click();await one.getByRole('status').filter({hasText:'設定已儲存'}).waitFor();await one.reload()
 assert.equal(await one.getByLabel('粉絲量',{exact:true}).inputValue(),'45678');assert.equal(await one.locator('[data-offer-field=production_cost] input').inputValue(),'每週 5 小時，交通費 500 元');assert.equal(await one.getByRole('group',{name:'女性（可複選）',exact:true}).getByLabel('76-85 歲',{exact:true}).isChecked(),true)
 await one.screenshot({path:'z/member-profile.png',fullPage:true})
 await one.goto('http://127.0.0.1:5173/community/members');await one.getByLabel('現有會員').selectOption(b.id);await one.locator('article').getByText('@beta · 粉絲 12,000 · Instagram',{exact:true}).waitFor();await one.getByRole('button',{name:'加入朋友'}).click();await one.getByRole('status').filter({hasText:'好友邀請已送出'}).waitFor();assert.equal(await one.getByRole('button',{name:'顯示留言',exact:true}).count(),0)
 await two.goto('http://127.0.0.1:5173/community/members');await two.getByRole('button',{name:'同意',exact:true}).click();await two.getByRole('status').filter({hasText:'已成為好友'}).waitFor()
 await one.getByRole('button',{name:'重新整理好友'}).click();await one.getByRole('button',{name:'顯示留言',exact:true}).click();await one.getByLabel('留言內容').fill('你好 <script>window.bad=true</script>')
 await one.getByRole('button',{name:'送出留言'}).click();await one.getByRole('alert').filter({hasText:'測試暫時無法送出'}).waitFor();assert.match(await one.getByLabel('留言內容').inputValue(),/你好/)
 await one.getByRole('button',{name:'送出留言'}).click();await one.getByRole('status').filter({hasText:'留言已送出'}).waitFor()
 await two.getByRole('button',{name:'顯示留言',exact:true}).click();await two.locator('.community-message').filter({hasText:'你好 <script>'}).waitFor();assert.equal(await two.evaluate(()=>window.bad),undefined)
 await two.getByLabel('留言內容').fill('很高興認識你');await two.getByRole('button',{name:'送出留言'}).click();await two.getByRole('status').filter({hasText:'留言已送出'}).waitFor();await one.getByRole('button',{name:'重新整理留言'}).click();await one.getByText('很高興認識你',{exact:true}).waitFor()
 messages=Array.from({length:45},(_,i)=>({id:String(i+1),sender_id:a.id,content:'Page message '+(i+1),created_at:new Date().toISOString()}))
 await one.getByRole('button',{name:'重新整理留言'}).click();await one.getByText('Page message 45',{exact:true}).waitFor();assert.equal(await one.locator('.community-message').count(),20)
 await one.getByRole('button',{name:'下一頁留言',exact:true}).click();await one.getByText('Page message 25',{exact:true}).waitFor();assert.equal(await one.locator('.community-message').count(),20);assert.equal(await one.getByText('Page message 45',{exact:true}).count(),0)
 await one.getByRole('button',{name:'下一頁留言',exact:true}).click();await one.getByText('Page message 5',{exact:true}).waitFor();assert.equal(await one.locator('.community-message').count(),5);assert.equal(await one.getByRole('button',{name:'下一頁留言',exact:true}).isDisabled(),true)
 await one.getByRole('button',{name:'上一頁留言',exact:true}).click();await one.getByText('Page message 25',{exact:true}).waitFor();assert.equal(await one.locator('.community-message').count(),20)
 await one.setViewportSize({width:390,height:844});assert.equal(await one.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await one.screenshot({path:'z/community-mobile.png',fullPage:true})
 assert.deepEqual(errors,[]);console.log('PASS: profile save/reload, demographics, search, invitation, consent, two-way comments, failed-send draft, escaped content and mobile layout.')
}finally{await browser.close()}
