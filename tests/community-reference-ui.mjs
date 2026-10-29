// Visual/interaction regression: all API requests are intercepted; never uses a database.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from '@playwright/test'
import {forumSchemas} from '../server/forum.js'
import catalog from '../mutilang.json' with {type:'json'}
const base=process.env.UI_BASE_URL||'http://127.0.0.1:5173'
const profile={id:'10000000-0000-4000-8000-000000000001',nickname:'Maya',role:'member'}
const posts=[
 {id:'20000000-0000-4000-8000-000000000001',author_id:profile.id,nickname:'Maya',category:'pricing',title:'One Reel. Five deliverables?',content:'A brand offered one Reel, three story frames, and raw clips.\n\nI am listing production and usage separately before sending a quote. How do you keep a simple brief from becoming a much bigger project?',created_at:'2026-10-01T12:00:00Z',creator_roles:[]},
 {id:'20000000-0000-4000-8000-000000000002',author_id:'10000000-0000-4000-8000-000000000002',nickname:'Jules',category:'event',title:'A little room to create together.',content:'What would make a useful creator gathering? Share your ideas for a welcoming space and a thoughtful conversation.',created_at:'2026-10-02T12:00:00Z',creator_roles:[],event_mode:'unspecified'}
]
const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage(),errors=[],requests=[],notes=[]
page.on('pageerror',e=>errors.push(e.message))
await page.route('**/api/**',async route=>{
 const req=route.request(),path=new URL(req.url()).pathname
 let result={}
 if(path==='/api/me')result=profile
 else if(path.endsWith('/translations'))result={catalog,revision:1}
 else if(path.startsWith('/api/forum/')){
  const action=path.split('/').pop(),input=forumSchemas[action].parse(req.postDataJSON());requests.push({action,input})
  if(action==='list')result=posts.filter(p=>!input.category||p.category===input.category)
  else if(action==='comments')result=notes.filter(n=>n.post_id===input.post_id)
  else if(action==='comment'){notes.push({...input,nickname:'Maya',author_id:profile.id,created_at:'2026-10-03T12:00:00Z'});result={ok:true}}
  else if(action==='create'){posts.push({...input,nickname:'Maya',author_id:profile.id,created_at:'2026-10-03T12:00:00Z'});result={ok:true}}
  else if(action==='remove'){const index=posts.findIndex(p=>p.id===input.id);posts.splice(index,1);result={ok:true}}
  else result=[]
 }
 await route.fulfill({json:result})
})
await mkdir('tmp/community-review',{recursive:true})
async function settled(){await page.evaluate(()=>document.fonts.ready);await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))))}
async function capture(name){await settled();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'Horizontal overflow: '+name);await page.screenshot({path:'tmp/community-review/'+name+'.png',fullPage:true})}
try{
 for(const width of [1440,768,390]){
  await page.setViewportSize({width,height:1000})
  await page.goto(base+'/community')
  await page.locator('.discussion').first().waitFor()
  assert.equal(requests.filter(r=>r.action==='list').at(-1).input.category,undefined)
  assert.equal(await page.locator('.discussion').count(),posts.length)
  assert.equal(await page.locator('.discussion .panel,.discussion .forum-discussion').count(),0)
  await capture('community-'+width)
  const before=await page.locator('.community-layout').boundingBox()
  await page.locator('.discussion .post-title').first().click()
  const dialog=page.getByRole('dialog',{name:'Discussion',exact:true})
  await dialog.waitFor({state:'visible'})
  await capture('discussion-'+width)
  const after=await page.locator('.community-layout').boundingBox()
  assert.equal(Math.round(before.height),Math.round(after.height),'Opening a thread changed feed height')
  await dialog.getByRole('button',{name:'Close',exact:true}).click()
  await page.getByRole('button',{name:'Start a conversation ↗',exact:true}).first().click()
  const composer=page.getByRole('dialog',{name:'Write a discussion',exact:true})
  await composer.waitFor({state:'visible'})
  await capture('composer-'+width)
  await composer.getByRole('button',{name:'Close',exact:true}).click()
  await page.getByRole('button',{name:'Events & opportunities',exact:true}).click()
  await page.waitForFunction(()=>document.querySelectorAll('.discussion').length===1)
  assert.equal(requests.filter(r=>r.action==='list').at(-1).input.category,'event')
  await page.getByRole('button',{name:'All topics',exact:true}).click()
  await page.waitForFunction(()=>document.querySelectorAll('.discussion').length===2)
  await page.getByLabel('Filter discussions',{exact:true}).selectOption('filters')
  await page.locator('.reference-extra-filters').waitFor({state:'visible'})
 }
 await page.locator('.discussion .post-title').first().click()
 const dialog=page.getByRole('dialog',{name:'Discussion',exact:true})
 await dialog.getByLabel('公開留言',{exact:true}).fill('A fixture reply to verify the existing endpoint.')
 await dialog.getByRole('button',{name:'送出留言',exact:true}).click()
 await dialog.getByText('A fixture reply to verify the existing endpoint.',{exact:true}).waitFor()
 await dialog.getByRole('button',{name:'Close',exact:true}).click()
 await page.getByRole('button',{name:'Start a conversation ↗',exact:true}).first().click()
 const composer=page.getByRole('dialog',{name:'Write a discussion',exact:true})
 await composer.getByLabel('貼文標題',{exact:true}).fill('New fixture conversation')
 await composer.getByLabel('分享內容',{exact:true}).fill('This post only exists in the intercepted test response.')
 await composer.getByRole('button',{name:'保存貼文',exact:true}).click()
 await composer.waitFor({state:'hidden'})
 await page.getByRole('button',{name:'New fixture conversation',exact:true}).waitFor()
 assert.equal(requests.findLast(r=>r.action==='create').input.category,'pricing')
 await page.getByRole('button',{name:'New fixture conversation',exact:true}).click()
 page.once('dialog',d=>d.accept())
 await page.getByRole('dialog',{name:'Discussion',exact:true}).getByRole('button',{name:'Delete',exact:true}).click()
 await page.getByRole('dialog',{name:'Discussion',exact:true}).waitFor({state:'hidden'})
 assert.equal(posts.length,2)
 assert.deepEqual(errors,[])
 console.log('Passed at 1440/768/390 px: original card structure, no overflow, dialogs preserve feed layout, categories, reply, publish, delete. All API payloads validated; no database connection.')
}finally{await browser.close()}
