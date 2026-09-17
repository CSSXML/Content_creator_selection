import assert from 'node:assert/strict'
import {chromium} from '@playwright/test'
import {mkdir} from 'node:fs/promises'
import {forumSchemas} from '../server/forum.js'
const actor={id:'10000000-0000-4000-8000-000000000001',nickname:'創作者 Alpha',role:'member'},posts=[],comments=[]
const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage(),errors=[]
let fail=true,reported=[{post_id:'20000000-0000-4000-8000-000000000001',reporter_id:actor.id,title:'待查核活動',content:'活動資訊',reason:'請確認活動'}]
page.on('pageerror',e=>errors.push(e.message))
await page.route('**/api/**',async route=>{
 const path=new URL(route.request().url()).pathname
 let data={}
 if(path==='/api/me')data=actor
 else if(path==='/api/state')data={profile:actor}
 else if(path.startsWith('/api/forum/')||path.startsWith('/api/admin/forum/')){
  const action=path.split('/').pop(),input=forumSchemas[action].parse(route.request().postDataJSON())
  if(action==='reports')data=reported
  if(action==='attendees')data={interested_count:0,going_count:0,my_status:null,my_roles:[],members:[]}
  if(action==='moderate')reported=[]
  if(action==='list')data=posts.filter(p=>(!input.category||p.category===input.category)&&(!input.creator_role||p.creator_roles?.includes(input.creator_role))&&(!input.brand||p.brand_name?.toLowerCase().includes(input.brand.toLowerCase()))&&(!input.event_name||p.event_name?.toLowerCase().includes(input.event_name.toLowerCase()))&&(!input.event_mode||p.event_mode===input.event_mode))
  if(action==='create'){if(fail){fail=false;return route.fulfill({status:503,json:{error:'暫時失敗，請重試'}})}posts.push({...input,author_id:actor.id,nickname:actor.nickname,created_at:new Date().toISOString(),interest_count:0,interested:false})}
  if(action==='edit')Object.assign(posts.find(p=>p.id===input.id),input)
  if(action==='remove')posts.splice(posts.findIndex(p=>p.id===input.id),1)
  if(action==='interest'){const p=posts.find(p=>p.id===input.post_id);p.interested=input.interested;p.interest_count=input.interested?1:0}
  if(action==='comments')data=comments.filter(c=>!input.creator_role||c.creator_roles?.includes(input.creator_role))
  if(action==='comment')comments.push({...input,author_id:actor.id,nickname:actor.nickname,created_at:new Date().toISOString()})
  if(action==='remove-comment')comments.splice(comments.findIndex(c=>c.id===input.id),1)
 }
 await route.fulfill({json:data})
})
try{
 await page.goto('http://127.0.0.1:5173/community/discussions')
 await page.getByRole('button',{name:'發布貼文',exact:true}).click()
 await page.locator('form').filter({has:page.getByLabel('貼文標題')}).getByText('交流角色（輔助資訊）',{exact:true}).click()
 await page.getByRole('checkbox',{name:/UGC/}).check();await page.getByRole('checkbox',{name:/KOC/}).check()
 await page.getByLabel('品牌名稱（選填）').fill('Brand A');await page.getByLabel('活動名稱（選填）').fill('秋季體驗會');await page.getByLabel('活動形式',{exact:true}).selectOption('offline')
 await page.getByLabel('貼文標題').fill('週末台北品牌活動，有人一起去嗎？')
 await page.getByLabel('分享內容').fill('分享活動資訊與參加心得。<script>alert(1)</script>')
 await page.getByLabel('活動日期（選填）').fill('2026-10-01')
 await page.getByLabel('城市／線上（選填）').fill('台北')
 await page.getByLabel('活動連結（選填）').fill('https://example.test/event')
 await page.getByRole('button',{name:'保存貼文'}).click()
 await page.getByRole('alert').filter({hasText:'暫時失敗'}).waitFor()
 assert.equal(await page.getByLabel('貼文標題').inputValue(),'週末台北品牌活動，有人一起去嗎？')
 await page.getByRole('button',{name:'保存貼文'}).click()
 await page.getByRole('heading',{name:'週末台北品牌活動，有人一起去嗎？'}).waitFor()
 assert.deepEqual(posts[0].creator_roles,['UGC','KOC']);assert.equal(posts[0].brand_name,'Brand A')
 await page.getByLabel('搜尋品牌').fill('Brand A');await page.getByLabel('搜尋活動').fill('秋季');await page.getByText('角色篩選（選用）',{exact:true}).click();await page.getByLabel('發文者角色').selectOption('KOL');await page.getByLabel('篩選活動形式').selectOption('offline');await page.getByRole('button',{name:'套用篩選'}).click();await page.getByText('沒有符合條件的貼文，試試清除篩選。').waitFor()
 await page.getByLabel('發文者角色').selectOption('UGC');await page.getByRole('button',{name:'套用篩選'}).click();await page.getByRole('heading',{name:'週末台北品牌活動，有人一起去嗎？'}).waitFor();await page.getByRole('button',{name:'清除篩選'}).click()
 assert.equal(await page.getByRole('button',{name:/有興趣/}).count(),0)
 await page.getByRole('button',{name:'查看討論'}).click()
 await page.locator('.forum-discussion form').getByText('交流角色（輔助資訊）',{exact:true}).click();await page.getByRole('checkbox',{name:/KOL/}).check()
 await page.getByLabel('公開留言').fill('我也想參加！')
 await page.getByRole('button',{name:'送出留言',exact:true}).click()
 await page.getByText('我也想參加！',{exact:true}).waitFor()
 assert.deepEqual(comments[0].creator_roles,['KOL']);await page.getByLabel('留言者角色').selectOption('UGC');await page.getByText('此角色尚無留言，可切換全部角色。').waitFor();await page.getByLabel('留言者角色').selectOption('KOL');await page.getByText('我也想參加！',{exact:true}).waitFor()
 await page.getByRole('button',{name:'檢舉',exact:true}).click()
 await page.getByLabel('檢舉原因').fill('活動資訊需要確認')
 await page.getByRole('button',{name:'送出檢舉'}).click()
 await page.getByRole('status').filter({hasText:'檢舉已送交管理員'}).waitFor()
 await mkdir('z/forum-ui',{recursive:true})
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);if(width===390||width===1440)await page.screenshot({path:`z/forum-ui/forum-${width}.png`,fullPage:true})}
 await page.getByRole('button',{name:'編輯',exact:true}).click();await page.locator('form').filter({has:page.getByLabel('貼文標題')}).getByText('交流角色（輔助資訊）',{exact:true}).click();assert.equal(await page.getByRole('checkbox',{name:/UGC/}).first().isChecked(),true);assert.equal(await page.getByLabel('品牌名稱（選填）').inputValue(),'Brand A');assert.equal(await page.getByLabel('貼文分類').isDisabled(),true);await page.getByLabel('貼文標題').fill('參加後心得');await page.getByRole('button',{name:'保存貼文'}).click();await page.getByRole('heading',{name:'參加後心得'}).waitFor()
 page.on('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'刪除',exact:true}).click();await page.getByText('還沒有貼文，分享第一則合作經驗或活動資訊吧。').waitFor()
 actor.role='admin';actor.env_admin=true;await page.goto('http://127.0.0.1:5173/admin/community');await page.getByText('待查核活動',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'發布貼文',exact:true}).count(),0);await page.getByRole('button',{name:'隱藏貼文並結案'}).click();await page.getByText('目前沒有待處理檢舉。').waitFor()
 assert.equal(errors.length,0,errors.join('\n'));console.log('PASS: forum create/retry, self-declared roles, brand/event/role filters, independent comment roles, attendance loaded on discussion, report, edit persistence, deletion, moderation and responsive layout. Mock API only.')
}finally{await browser.close()}
