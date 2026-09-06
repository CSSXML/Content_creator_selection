// Browser checks use intercepted synthetic API fixtures, never the .env database.
import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { scoreDeals,defaultWeights,defaultBands } from '../shared/scoring.js'
const owner='00000000-0000-4000-8000-000000000001', sponsor='10000000-0000-4000-8000-000000000001', deal='20000000-0000-4000-8000-000000000001'
const fixture={profile:{id:owner,nickname:'測試創作者',role:'admin',is_active:true,professional_tags:['生活風格']},sponsors:[{id:sponsor,owner_id:owner,name:'日常選物（測試）',email:'brand@example.test',phone:'',tags:['生活']}],deals:[{id:deal,owner_id:owner,sponsor_id:sponsor,product_name:'夏日生活提案',platform:'Instagram',status:'negotiating',category_tags:['生活'],license_media:[],risk_flags:[],proposed_amount:12000,proposed_currency:'TWD',stage_value_score:8,content_format:'短影音',created_at:'2026-09-05T10:00:00Z'}],note_categories:[],sponsor_notes:[],base_price_rules:[],deal_decisions:[],deal_outcomes:[],offer_versions:[],deal_status_history:[],context:null,preferences:null,personal_weights:null,system_weights:{...defaultWeights,id:1},system_rules:{id:1,value_bands:defaultBands,risk_check_items:[]}}
function state(){return {...fixture,deals:scoreDeals(fixture.deals,{weights:defaultWeights,sponsors:fixture.sponsors})}}
const browser=await chromium.launch({channel:'msedge',headless:true})
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[]
page.on('pageerror',e=>errors.push(e.message))
await page.route('**/api/**',async route=>{
 const path=new URL(route.request().url()).pathname, method=route.request().method()
 let data={ok:true}
 if(path==='/api/auth/challenge')data={id:crypto.randomUUID(),image:'data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="70"><text x="10" y="40">012345</text></svg>').toString('base64')}
 else if(path==='/api/state')data=state()
 else if(path==='/api/me/avatar' || path.includes('/photos'))data=[]
 else if(path==='/api/admin/members')data={members:[fixture.profile],jobs:[],requests:[]}
 else if(path.startsWith('/api/data/')) {
  const [, , , table,id]=path.split('/')
  if(method==='POST'||method==='PUT'){const record={...route.request().postDataJSON(),id:id||crypto.randomUUID(),owner_id:owner,created_at:new Date().toISOString()};if(id){const at=fixture[table].findIndex(x=>x.id===id);fixture[table][at]=record}else fixture[table].push(record);data=record}
 }
 await route.fulfill({json:data})
})
await mkdir('z/ui-check',{recursive:true})
await page.goto('http://127.0.0.1:5173/login')
await page.getByLabel('帳號或 Email').fill('test_creator')
await page.getByLabel('密碼',{exact:true}).fill('test-only-password')
await page.getByLabel('圖片中的六位數字').fill('012345')
await page.getByRole('button',{name:'登入工作空間'}).click()
await page.waitForURL('**/dashboard')
await page.getByText('夏日生活提案',{exact:false}).waitFor()
await page.screenshot({path:'z/ui-check/dashboard-desktop.png',fullPage:true})
for(const path of ['/sponsors','/sponsors/'+sponsor,'/offers/'+deal,'/settings/profile','/settings/preferences','/settings/base-price','/settings/weights','/settings/note-categories','/admin/members','/admin/score-weights','/reports']) {
 await page.goto('http://127.0.0.1:5173'+path);await page.waitForSelector('h1')
 if(await page.locator('.alert.error').count())throw new Error('UI error on '+path+': '+await page.locator('.alert.error').textContent())
}
await page.goto('http://127.0.0.1:5173/sponsors/'+sponsor)
await page.getByRole('button',{name:'編輯廠商'}).click()
await page.getByLabel('廠商名稱').fill('測試更新廠商')
await page.getByRole('button',{name:'儲存廠商'}).click()
await page.getByRole('heading',{name:'測試更新廠商'}).waitFor()
await page.goto('http://127.0.0.1:5173/offers/'+deal)
await page.getByRole('button',{name:'判斷與結果'}).click()
await page.getByRole('heading',{name:'這次，你的判斷是？'}).waitFor()
await page.getByRole('button',{name:'合作條件'}).click()
await page.getByLabel('階段效益（0–10 分）').selectOption({label:'10'})
await page.getByRole('button',{name:'儲存並重新評分'}).click()
await page.getByRole('status').filter({hasText:'案件已儲存'}).waitFor()
await page.screenshot({path:'z/ui-check/case-desktop.png',fullPage:true})
for(const width of [320,390,768,1024,1440]) {
 await page.setViewportSize({width,height:900})
 for(const path of ['/dashboard','/reports','/sponsors','/offers/'+deal,'/settings/profile','/settings/preferences','/settings/base-price','/settings/weights','/settings/note-categories','/admin/members','/admin/score-weights','/login']) {
  await page.goto('http://127.0.0.1:5173'+path);await page.waitForSelector(path==='/login'?'h2':'h1')
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)
  if(overflow)throw new Error('Viewport overflow at '+width+': '+path)
 }
 await page.goto('http://127.0.0.1:5173/sponsors');await page.getByRole('heading',{name:'廠商通訊錄'}).waitFor()
 if(width<=800){
  const menu=page.getByRole('button',{name:'選單'});await menu.click()
  await page.getByRole('link',{name:'系統評分設定'}).waitFor({state:'visible'})
  await page.getByRole('link',{name:'個人基準價',exact:true}).click()
  await page.waitForURL('**/settings/base-price')
  if(await page.locator('#workspace-navigation').isVisible())throw new Error('Menu did not collapse on navigation')
  await page.goto('http://127.0.0.1:5173/sponsors')
 }
 await page.getByRole('button',{name:'新增廠商'}).first().click()
 const box=await page.getByRole('dialog').boundingBox()
 if(box.x<0||box.x+box.width>width||box.y<0||box.y+box.height>900)throw new Error('Dialog outside viewport '+width)
 await page.getByRole('button',{name:'關閉',exact:true}).click()
 await page.goto('http://127.0.0.1:5173/dashboard');await page.getByRole('heading',{name:'每一份邀約，都值得想清楚。'}).waitFor()
 await page.screenshot({path:`z/ui-check/dashboard-${width}.png`,fullPage:true})
}
await page.setViewportSize({width:390,height:844});await page.goto('http://127.0.0.1:5173/login')
await page.screenshot({path:'z/ui-check/login-mobile.png',fullPage:true})
await page.setViewportSize({width:1440,height:1000});await page.goto('http://127.0.0.1:5173/login');await page.screenshot({path:'z/ui-check/login-desktop.png',fullPage:true})
await browser.close()
if(errors.length)throw new Error(errors.join('\n'))
console.log('Browser checks passed: login, all routes, edit sponsor, save case, RWD at 320/390/768/1024/1440px, responsive menu and dialogs, no uncaught errors. Mock API only.')
