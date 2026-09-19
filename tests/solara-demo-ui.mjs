// Fresh-member offer workflow using intercepted API fixtures; never writes to production.
import {readFileSync} from 'node:fs'
import {chromium} from '@playwright/test'
import {resources} from '../shared/validation.js'
import {scoreDeals,defaultWeights,defaultBands} from '../shared/scoring.js'
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||'msedge'}),page=await browser.newPage(),errors=[]
page.on('pageerror',e=>errors.push(e.message))
const owner='10000000-0000-4000-8000-000000000001'
const data={profile:{id:owner,role:'member',nickname:'新會員',is_active:true},sponsors:[],deals:[],deal_outcomes:[],deal_decisions:[],base_price_rules:[],decision_references:[],offer_versions:[],deal_status_history:[],preferences:null,context:null,personal_weights:null,system_weights:defaultWeights,system_rules:{value_bands:defaultBands,risk_check_items:[]}}
let stateFailures=0,failWrite=false,postAttempts=0,updates=0
await page.route('**/api/**',async route=>{
 const req=route.request(),path=new URL(req.url()).pathname,method=req.method();let result={ok:true}
 try{
  if(path==='/api/me')result=data.profile
  else if(path==='/api/state'){if(stateFailures){stateFailures--;return route.fulfill({status:503,json:{error:'fixture reload failure'}})}result={...data,deals:scoreDeals(data.deals,{weights:defaultWeights,sponsors:data.sponsors,rules:data.base_price_rules,systemRules:data.system_rules})}}
  else if(path==='/api/data/sponsors'){result={...resources.sponsors.parse(req.postDataJSON()),id:crypto.randomUUID(),owner_id:owner};data.sponsors.push(result);stateFailures=0}
  else if(path==='/api/data/base_price_rules'){result={...req.postDataJSON(),id:crypto.randomUUID()};data.base_price_rules.push(result)}
  else if(path.startsWith('/api/data/deals')){
   const body=resources.deals.parse(req.postDataJSON());if(method==='POST'){postAttempts++;if(failWrite){failWrite=false;return route.fulfill({status:503,json:{error:'fixture write failure'}})}}else updates++
   const id=method==='POST'?crypto.randomUUID():path.split('/').at(-1);result={...body,id,owner_id:owner,created_at:new Date().toISOString()};data.deals=[...data.deals.filter(d=>d.id!==id),result];if(method==='POST')stateFailures=0
  }else if(path.endsWith('/photos'))result=[]
  await route.fulfill({json:result})
 }catch(e){await route.fulfill({status:400,json:{error:e.message}})}
})

try{
 await page.goto('http://127.0.0.1:5173/offers/new')
 await page.getByRole('button',{name:'開始 Solara Skin 示範'}).click()
 await page.getByLabel('貼上的邀約內容').waitFor()
 if(!(await page.getByLabel('貼上的邀約內容').inputValue()).includes('USD $750'))throw Error('Demo not filled')
 if(data.sponsors.length!==1||data.sponsors[0].name!=='Solara Skin'||data.deals.length)throw Error('Unexpected demo writes')
 await page.getByRole('button',{name:'整理合作條件',exact:true}).click()
 if(await page.locator('.offer-brand-mismatch').count())throw Error('Demo brand mismatch')
 await page.getByRole('button',{name:'確認並套用'}).click()
 for(const key of ['counter_revision','counter_usage','counter_payment'])await page.locator(`[data-risk=${key}]`).getByRole('button',{name:'確認未知',exact:true}).click()
 await page.getByRole('button',{name:'評估這份邀約'}).click()
 await page.getByRole('heading',{name:'建議：談判',exact:false}).waitFor()
 await page.getByRole('button',{name:'儲存並重新評分'}).click()
 await page.waitForURL(/\/offers\/[0-9a-f-]+$/)
 if(data.deals[0].proposed_amount!==750||data.deals[0].sponsor_id!==data.sponsors[0].id)throw Error('Saved demo mismatch')
 await page.reload();await page.locator('.offer-brand-step').getByText('✓ Solara Skin',{exact:true}).waitFor()
 await page.goto('http://127.0.0.1:5173/offers/new');await page.getByRole('button',{name:'開始 Solara Skin 示範'}).click()
 await page.getByLabel('貼上的邀約內容').waitFor()
 if(data.sponsors.length!==1||data.deals.length!==1)throw Error('Demo created duplicate records')
 if(errors.length)throw Error(errors.join(' / '))
 console.log('PASS: one-click Solara demo, brand reuse, $750 extraction, unknown confirmation, evaluation, save/reload, no automatic offer save.')
}finally{await browser.close()}
