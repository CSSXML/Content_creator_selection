import assert from 'node:assert/strict'
import {chromium} from '@playwright/test'
import {readFile,mkdir} from 'node:fs/promises'
import {forumSchemas} from '../server/forum.js'
const catalog=JSON.parse(await readFile('mutilang.json','utf8')),t=k=>catalog.locales.en[k]||k
const base=process.env.UI_BASE_URL||'http://127.0.0.1:5173'
const event={id:'10000000-0000-4000-8000-000000000001',category:'event',event_name:'Austin Pop-Up',title:'Austin Pop-Up',content:'Browser fixture only',event_date:'2026-10-01',location:'Austin',event_mode:'offline',event_url:'',creator_roles:[],created_at:new Date().toISOString()}
const a={id:'20000000-0000-4000-8000-000000000001',nickname:'Alpha',role:'member'},b={id:'20000000-0000-4000-8000-000000000002',nickname:'Beta',role:'member'},posts=[{...event,author_id:a.id}],comments=[],intents=new Map(),errors=[]
const browser=await chromium.launch({channel:'msedge',headless:true})
let failAttendance=false
async function memberPage(actor){const page=await browser.newPage({viewport:{width:1440,height:1000}});await page.addInitScript(()=>localStorage.setItem('counter.locale','en'));page.on('pageerror',e=>errors.push(e.message));await page.route('**/api/**',async route=>{
 const path=new URL(route.request().url()).pathname;let data={}
 if(path==='/api/me')data=actor
 else if(path==='/api/state')data={profile:actor,deals:[],sponsors:[],deal_outcomes:[],deal_decisions:[]}
 else if(path.startsWith('/api/forum/')){
  const action=path.split('/').pop(),input=forumSchemas[action].parse(route.request().postDataJSON())
  if(action==='get')data=posts.find(p=>p.id===input.post_id)
  if(action==='list')data=posts.filter(p=>(!input.category||p.category===input.category)&&(!input.event_post_id||p.event_post_id===input.event_post_id)&&(!input.event_name||(p.event_name||'').includes(input.event_name)))
  if(action==='attendance'){if(failAttendance){failAttendance=false;return route.fulfill({status:503,json:{error:'Try again'}})}if(input.status)intents.set(actor.id,{...input,actor});else intents.delete(actor.id)}
  if(action==='attendees'){const rows=[...intents.values()].filter(i=>i.post_id===input.post_id);data={my_status:intents.get(actor.id)?.status||null,my_roles:intents.get(actor.id)?.creator_roles||[],interested_count:rows.filter(i=>i.status==='interested').length,going_count:rows.filter(i=>i.status==='going').length,members:rows.filter(i=>i.status===input.status).map(i=>({id:i.actor.id,nickname:i.actor.nickname,creator_roles:i.creator_roles})).slice(input.offset,input.offset+21)}}
  if(action==='create')posts.push({...input,author_id:actor.id,nickname:actor.nickname,created_at:new Date().toISOString()})
  if(action==='edit')Object.assign(posts.find(p=>p.id===input.id),input)
  if(action==='comments')data=comments.filter(c=>c.post_id===input.post_id)
  if(action==='comment')comments.push({...input,author_id:actor.id,nickname:actor.nickname,created_at:new Date().toISOString()})
 }
 await route.fulfill({json:data})
});return page}
const page=await memberPage(a),other=await memberPage(b)
const button=(p,key)=>p.getByRole('button',{name:t(key),exact:true})
try{
 await page.goto(base+'/community/events/'+event.id);await page.getByText(t('還沒有人分享參與意願。'),{exact:true}).waitFor()
 failAttendance=true;await button(page,'有興趣').click();await page.getByRole('alert').filter({hasText:'Try again'}).waitFor();assert.equal(intents.size,0)
 await page.getByText(t('本次參與角色（選填）'),{exact:true}).click();await page.locator('.event-participation').getByRole('checkbox',{name:/UGC/}).check()
 await button(page,'有興趣').click();await page.locator('.attendee-list').getByText('Alpha',{exact:true}).waitFor();await page.reload();await page.locator('.event-participation [role="status"]').filter({hasText:'Interested'}).waitFor();assert.equal(intents.get(a.id).status,'interested')
 await button(page,'將參加').click();await page.locator('.attendance-counts').filter({hasText:'0 interested · 1 going'}).waitFor();await page.reload();await page.locator('.event-participation [role="status"]').filter({hasText:'Going'}).waitFor();await button(page,'將參加的創作者').click();await page.locator('.attendee-list').getByText('Alpha',{exact:true}).waitFor()
 await other.goto(base+'/community/events/'+event.id);await button(other,'將參加的創作者').click();await other.locator('.attendee-list').getByText('Alpha',{exact:true}).waitFor()
 await button(page,'移除參與狀態').click();await page.getByText(t('還沒有人分享參與意願。'),{exact:true}).waitFor();await other.reload();await button(other,'將參加的創作者').click();assert.equal(await other.locator('.attendee-list li').count(),0)
 await page.getByRole('link',{name:t('尋找一起創作的夥伴'),exact:true}).click();await page.waitForURL('**/community?category=create_together&event=*');await page.getByText(t('目前僅顯示此活動的貼文。'),{exact:true}).waitFor();assert.equal(await page.locator('.forum-post').count(),0)
 await page.goto(base+'/community/events/'+event.id);await page.getByRole('link',{name:t('建立共創貼文'),exact:true}).click();await page.getByLabel(t('貼文標題'),{exact:true}).fill('Saturday short-form shoot');await page.getByLabel(t('分享內容'),{exact:true}).fill('Looking for another lifestyle creator');assert.equal(await page.getByLabel(t('城市／線上（選填）'),{exact:true}).inputValue(),'Austin');await page.getByLabel(t('時間與集合安排'),{exact:true}).fill('Saturday 2pm');await page.getByLabel(t('共創／內容類型（選填）'),{exact:true}).fill('Short-form video');await button(page,'保存貼文').click();await page.getByRole('heading',{name:'Saturday short-form shoot'}).waitFor()
 assert.equal(posts[1].event_post_id,event.id);await page.goto(base+'/community?category=create_together&event='+event.id);await page.getByRole('heading',{name:'Saturday short-form shoot'}).waitFor();await page.locator('.forum-post').getByRole('link',{name:/Linked event.*Austin Pop-Up/}).waitFor()
 await other.goto(base+'/community?category=create_together&event='+event.id);await button(other,'查看討論').click();await other.getByLabel(t('公開留言'),{exact:true}).fill('I can help shoot');await button(other,'送出留言').click();await other.getByText('I can help shoot',{exact:true}).waitFor();assert.equal(comments.at(-1).author_id,b.id)
 await page.goto(base+'/community/events/'+event.id);await page.getByRole('link',{name:t('分享活動經驗'),exact:true}).click();await page.getByLabel(t('貼文標題'),{exact:true}).fill('Pop-Up reflection');await page.getByLabel(t('分享內容'),{exact:true}).fill('We made a video together');await button(page,'保存貼文').click();await page.getByRole('heading',{name:'Pop-Up reflection'}).waitFor();assert.equal(posts[2].category,'experience');assert.equal(posts[2].event_post_id,event.id)
 // Standalone composer can discover and reference an existing event, without attendance.
 await page.goto(base+'/community?category=experience');await button(page,'分享體驗').click();await page.getByLabel(t('搜尋要關聯的活動（選填）'),{exact:true}).fill('Austin');await button(page,'搜尋可關聯活動').click();await page.getByRole('button',{name:/Austin Pop-Up · 2026-10-01/}).click();await page.getByLabel(t('貼文標題'),{exact:true}).fill('Another reflection');await page.getByLabel(t('分享內容'),{exact:true}).fill('No attendance prerequisite');await button(page,'保存貼文').click();await page.getByRole('heading',{name:'Another reflection'}).waitFor();assert.equal(posts[3].event_post_id,event.id)
 await mkdir('z/round2',{recursive:true});await page.goto(base+'/community/events/'+event.id);await button(page,'將參加').click();await page.locator('.attendee-list').getByText('Alpha',{exact:true}).waitFor()
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);if(width===390||width===1440)await page.screenshot({path:`z/round2/event-${width}.png`,fullPage:true})}
 assert.deepEqual(errors,[]);console.log('PASS A–F: intent refresh/change/remove/retry, participant visibility, event→collaboration reference, other-member reply, linked/standalone event experiences, responsive layouts. Mock API only.')
}finally{await browser.close()}
