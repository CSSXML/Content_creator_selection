// Fresh-member offer workflow using intercepted API fixtures; never writes to production.
import {chromium} from '@playwright/test'
import {resources} from '../shared/validation.js'
import {scoreDeals,defaultWeights,defaultBands} from '../shared/scoring.js'
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||'msedge'}),page=await browser.newPage(),errors=[]
page.on('pageerror',e=>errors.push(e.message))
const owner='10000000-0000-4000-8000-000000000001'
const data={profile:{id:owner,role:'member',nickname:'新會員',is_active:true},sponsors:[],deals:[],deal_outcomes:[],deal_decisions:[],base_price_rules:[],decision_references:[],offer_versions:[],deal_status_history:[],preferences:null,context:null,personal_weights:null,system_weights:defaultWeights,system_rules:{value_bands:defaultBands,risk_check_items:[]}}
let stateFailures=0,failWrite=true,postAttempts=0,updates=0
await page.route('**/api/**',async route=>{
 const req=route.request(),path=new URL(req.url()).pathname,method=req.method();let result={ok:true}
 try{
  if(path==='/api/me')result=data.profile
  else if(path==='/api/state'){if(stateFailures){stateFailures--;return route.fulfill({status:503,json:{error:'fixture reload failure'}})}result={...data,deals:scoreDeals(data.deals,{weights:defaultWeights,sponsors:data.sponsors,rules:data.base_price_rules,systemRules:data.system_rules})}}
  else if(path==='/api/data/sponsors'){result={...resources.sponsors.parse(req.postDataJSON()),id:crypto.randomUUID(),owner_id:owner};data.sponsors.push(result);stateFailures=1}
  else if(path.startsWith('/api/data/deals')){
   const body=resources.deals.parse(req.postDataJSON());if(method==='POST'){postAttempts++;if(failWrite){failWrite=false;return route.fulfill({status:503,json:{error:'fixture write failure'}})}}else updates++
   const id=method==='POST'?crypto.randomUUID():path.split('/').at(-1);result={...body,id,owner_id:owner,created_at:new Date().toISOString()};data.deals=[...data.deals.filter(d=>d.id!==id),result];if(method==='POST')stateFailures=1
  }else if(path.endsWith('/photos'))result=[]
  await route.fulfill({json:result})
 }catch(e){await route.fulfill({status:400,json:{error:e.message}})}
})
try{
 await page.goto('http://127.0.0.1:5173/offers/new');await page.getByLabel('品牌名稱',{exact:true}).waitFor();await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.getByRole('alert').filter({hasText:'請先建立品牌'}).first().waitFor();if(postAttempts)throw Error('Submitted without sponsor')
 await page.getByLabel('品牌名稱',{exact:true}).fill('新品牌');await page.getByRole('button',{name:'建立品牌',exact:true}).click();await page.getByRole('alert').filter({hasText:'品牌已建立，但清單重新載入失敗'}).waitFor()
 await page.getByLabel('產品名稱',{exact:true}).fill('新邀約');await page.getByLabel('品牌提案金額',{exact:true}).fill('12000');await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.getByRole('alert').filter({hasText:'提案金額需指定幣別'}).first().waitFor();if(postAttempts)throw Error('Invalid offer submitted')
 await page.getByLabel('提案幣別',{exact:true}).fill('twd');await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.getByRole('alert').filter({hasText:'fixture write failure'}).first().waitFor();if(await page.getByLabel('產品名稱',{exact:true}).inputValue()!=='新邀約')throw Error('Draft lost after rejected write')
 await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.waitForURL(/\/offers\/[0-9a-f-]+$/);await page.getByRole('alert').filter({hasText:'案件已寫入資料庫，不需重複新增'}).waitFor();if(data.deals.length!==1||postAttempts!==2)throw Error('Duplicate/missing offer')
 await page.getByLabel('產品名稱',{exact:true}).fill('更新邀約');await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.getByRole('heading',{name:'更新邀約',exact:true}).waitFor();if(updates!==1||data.deals.length!==1||data.deals[0].proposed_currency!=='TWD')throw Error('Followup did not update same offer')
 await page.reload();await page.getByRole('heading',{name:'更新邀約',exact:true}).waitFor();if(errors.length)throw Error(errors.join('\n'));console.log('New-member offer workflow passed: brand creation, validation, write failure draft, post-save reload failure, no duplicate insertion, persisted update.')
}catch(e){console.log(JSON.stringify({url:page.url(),errors,body:await page.locator('body').innerText()}));throw e}finally{await browser.close()}
