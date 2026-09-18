import assert from 'node:assert/strict'
import {chromium} from '@playwright/test'
import {mkdir} from 'node:fs/promises'
import {forumSchemas} from '../server/forum.js'
const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage()
const baseURL=process.env.UI_BASE_URL||'http://127.0.0.1:5173'
const profile={id:'10000000-0000-4000-8000-000000000001',nickname:'Test creator',role:'member'},posts=[],errors=[],listInputs=[]
let signedIn=false,stateReads=0,loginCalls=0
page.on('pageerror',error=>errors.push(error.message))
await page.route('**/api/**',async route=>{
 const path=new URL(route.request().url()).pathname;let data={}
 if(path==='/api/me'){if(!signedIn)return route.fulfill({status:401,json:{error:'Sign in required'}});data=profile}
 else if(path==='/api/auth/refresh')return route.fulfill({status:401,json:{error:'Sign in required'}})
 else if(path==='/api/auth/challenge')data={id:crypto.randomUUID(),image:'data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="50"><text x="10" y="30">123456</text></svg>').toString('base64')}
 else if(path==='/api/auth/login'){const input=route.request().postDataJSON();assert.equal(input.identifier,'creator');assert.equal(input.code,'123456');signedIn=true;loginCalls++}
 else if(path==='/api/state'){stateReads++;data={profile,sponsors:[],deals:[],deal_outcomes:[],deal_decisions:[]}}
 else if(path.startsWith('/api/forum/')){const action=path.split('/').pop(),input=forumSchemas[action].parse(route.request().postDataJSON());if(action==='list'){listInputs.push(input);data=posts.filter(p=>(!input.category||p.category===input.category)&&(!input.brand||p.brand_name?.includes(input.brand))&&(!input.event_name||p.event_name?.includes(input.event_name)))};if(action==='create')posts.push({...input,author_id:profile.id,nickname:profile.nickname,created_at:new Date().toISOString()})}
 await route.fulfill({json:data})
})
try{
 await page.goto(baseURL+'/community');await page.waitForURL('**/login')
 await page.getByLabel('帳號或 Email',{exact:true}).fill('creator');await page.getByLabel('密碼',{exact:true}).fill('Fixture-only-123!');await page.getByLabel('圖片中的六位數字').fill('123456');await page.getByRole('button',{name:'登入工作空間 →',exact:true}).click();await page.waitForURL('**/dashboard');assert.equal(loginCalls,1)
 await page.getByRole('button',{name:'English',exact:true}).click()
 await page.getByRole('navigation',{name:'Switch product area',exact:true}).getByRole('link',{name:'COMMUNITY',exact:true}).click();await page.getByRole('heading',{name:'COMMUNITY',exact:true}).waitFor()
 stateReads=0;await page.reload();await page.getByRole('heading',{name:'COMMUNITY',exact:true}).waitFor();assert.equal(stateReads,0)
 assert.equal(await page.locator('a[href^="/admin/"]').count(),0);assert.equal(await page.locator('a[href="/offers/new"]').count(),0)
 const purposes=page.getByRole('navigation',{name:'Community purposes',exact:true})
 for(const [key,label] of Object.entries({pricing:'Deals & Pricing',event:'Events & Opportunities',create_together:'Create Together',experience:'Event Experiences'})){
  await purposes.getByRole('button',{name:label,exact:true}).click();assert.equal(await purposes.getByRole('button',{name:label,exact:true}).getAttribute('aria-pressed'),'true');assert.equal(await page.getByLabel('Search brands',{exact:true}).count(),key==='pricing'?1:0);assert.equal(await page.getByLabel('Search events',{exact:true}).count(),key==='pricing'?0:1);assert.equal(await page.getByLabel('Filter event format',{exact:true}).count(),['event','experience'].includes(key)?1:0);assert.equal(await page.getByLabel('Post author role',{exact:true}).count(),key==='event'?0:1);await page.locator('.workflow-intro').getByRole('button',{name:{pricing:'Create a post',event:'Share an event',create_together:'Find creators',experience:'Share experience'}[key],exact:true}).click();assert.equal(await page.locator('form select').first().inputValue(),key)
  await page.locator('form input[required]').fill(label+' fixture');await page.locator('form textarea[required]').fill('Browser test only')
  await page.getByRole('button',{name:'Save post',exact:true}).click();await page.getByRole('heading',{name:label+' fixture',exact:true}).waitFor();assert.equal(posts.at(-1).category,key);assert.deepEqual(posts.at(-1).creator_roles,[])
  const search=page.getByLabel(key==='pricing'?'Search brands':'Search events',{exact:true});await search.fill('No matching fixture');await page.getByRole('button',{name:'Apply filters',exact:true}).click();await page.locator('.empty').waitFor();assert.equal(listInputs.at(-1).category,key);assert.equal(listInputs.at(-1)[key==='pricing'?'brand':'event_name'],'No matching fixture');await page.getByRole('button',{name:'Clear filters',exact:true}).click();await page.getByRole('heading',{name:label+' fixture',exact:true}).waitFor();assert.equal(listInputs.at(-1).category,key);assert.equal(await page.getByRole('button',{name:'Clear filters',exact:true}).count(),0);await search.fill('Discard on category switch')
 }
 await page.getByRole('button',{name:'Clear filters',exact:true}).click();await page.getByRole('heading',{name:'Event Experiences fixture',exact:true}).waitFor();
 await mkdir('z/community-round1',{recursive:true})
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.equal(await page.getByRole('navigation',{name:'Switch product area',exact:true}).isVisible(),true);if(width===390||width===1440)await page.screenshot({path:`z/community-round1/community-${width}.png`,fullPage:true})}
 await page.goto(baseURL+'/community/discussions');await page.getByRole('heading',{name:'COMMUNITY',exact:true}).waitFor();assert.equal(await page.locator('.forum-post').count(),1);assert.equal(await page.getByLabel('Browse category').count(),0);assert.equal(await page.getByRole('button',{name:'Refresh',exact:true}).count(),0)
 await page.getByRole('navigation',{name:'Switch product area',exact:true}).getByRole('link',{name:'MY DEALS',exact:true}).click();await page.waitForURL('**/dashboard');assert.equal(await page.locator('.area-intro').isVisible(),true)
 await page.goto(baseURL+'/admin/community');await page.waitForURL('**/dashboard');assert.deepEqual(errors,[])
 console.log('PASS: member login, member/admin isolation, independent Community loading, four purposes/post creation, legacy URL, area switching and responsive navigation. Mock API only.')
}finally{await browser.close()}
