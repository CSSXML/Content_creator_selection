// Browser integration with intercepted API responses; no production writes.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chromium} from '@playwright/test'
import {defaultWeights,defaultBands} from '../shared/scoring.js'
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||'msedge'})
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[]
page.on('pageerror',e=>errors.push(e.message))
const profile={id:'10000000-0000-4000-8000-000000000001',role:'member',nickname:'Creator',is_active:true}
const data={profile,sponsors:[{id:'10000000-0000-4000-8000-000000000002',name:'Solara'}],deals:[],deal_outcomes:[],deal_decisions:[],base_price_rules:[],decision_references:[],offer_versions:[],deal_status_history:[],preferences:null,context:null,personal_weights:null,system_weights:defaultWeights,system_rules:{value_bands:defaultBands,risk_check_items:[{key:'revision',label:'修改次數無上限',enabled:true},{key:'license',label:'永久授權',enabled:true},{key:'payment',label:'付款條件不明',enabled:true}]}}
await page.route('**/api/**',route=>route.fulfill({json:new URL(route.request().url()).pathname==='/api/me'?profile:data}))
try{
 await page.goto('http://127.0.0.1:5173/offers/new')
 await page.getByRole('button',{name:'Solara',exact:true}).click();await page.getByRole('button',{name:'繼續填寫邀約'}).click()
 await page.getByRole('button',{name:'貼上邀約內容',exact:true}).click()
 await page.getByLabel('貼上的邀約內容').fill(readFileSync(new URL('./fixtures/solara-review-invitation.txt',import.meta.url),'utf8'))
 await page.getByRole('button',{name:'整理合作條件',exact:true}).click()
 await page.getByRole('button',{name:'確認並套用'}).click()
 const summary=page.locator('.offer-applied-summary')
 await summary.getByText('Solara',{exact:true}).waitFor()
 await page.locator('.offer-brand-step').getByText('✓ Solara',{exact:true}).waitFor()
 assert.deepEqual((await page.locator('[data-risk]').evaluateAll(nodes=>nodes.map(n=>n.dataset.risk))).sort(),['counter_paid_usage','counter_revision_policy','counter_website'])
 for(const key of ['final_amount','final_currency','collab_date','account_boost_permission','decline_reason'])assert.equal(await page.locator(`[data-offer-field="${key}"]`).count(),0)
 await summary.screenshot({path:'z/solara-normalized-summary.png'})
 for(const key of ['counter_paid_usage','counter_website'])await page.locator(`[data-risk=${key}]`).getByRole('button',{name:'確認未知',exact:true}).click()
 await page.getByRole('button',{name:'評估這份邀約'}).click()
 await page.getByRole('heading',{name:'建議：談判',exact:true}).waitFor()
 await page.getByRole('heading',{name:'建議優先談這 3 件事'}).waitFor()
 await page.locator('.offer-evaluation').screenshot({path:'z/solara-evaluation.png'})
 await page.locator('[data-offer-field=license_duration]').locator('input,textarea').fill('Organic: 90 days\nPaid: 30 days\nPaid fee: USD 250\nWebsite: 30 days')
 assert.equal(await page.locator('.offer-recommendation').count(),0,'Editing must invalidate evaluation')
 assert.deepEqual(await page.locator('[data-risk]').evaluateAll(nodes=>nodes.map(n=>n.dataset.risk)),['counter_revision_policy'])
 await page.getByRole('button',{name:'評估這份邀約'}).click()
 await page.getByRole('heading',{name:'建議：接受',exact:true}).waitFor()
 assert.deepEqual(errors,[])
 console.log('PASS: Solara apply → normalized summary → risks → negotiate → user edit → accept; lifecycle fields separated.')
}finally{await browser.close()}
