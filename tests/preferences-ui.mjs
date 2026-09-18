// Intercepted API fixtures only; no production data.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from '@playwright/test'
import {defaultWeights,defaultBands} from '../shared/scoring.js'
import {settings} from '../shared/validation.js'
const profile={id:'10000000-0000-4000-8000-000000000001',nickname:'Creator',role:'member',is_active:true}
const preferences={preferred_category_tags:['Beauty'],blacklist_category_tags:['Gambling'],risk_check_items:[{key:'unlimited_revision',label:'修改次數無上限',deduction:20,enabled:true},{key:'perpetual_license',label:'永久授權',deduction:25,enabled:true},{key:'late_payment',label:'付款條件不明',deduction:15,enabled:false},{key:'custom',label:'My custom condition',deduction:17,enabled:true}]}
const data={profile,preferences,context:null,sponsors:[],deals:[],deal_outcomes:[],deal_decisions:[],decision_references:[],offer_versions:[],deal_status_history:[],base_price_rules:[],note_categories:[],personal_weights:null,system_weights:defaultWeights,system_rules:{value_bands:defaultBands,risk_check_items:preferences.risk_check_items}}
const original=structuredClone(preferences),saved=[],errors=[]
const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage()
page.on('pageerror',e=>errors.push(e.message))
await page.addInitScript(()=>localStorage.setItem('counter.locale','en'))
await page.route('**/api/**',async route=>{
 const req=route.request(),path=new URL(req.url()).pathname
 let result={}
 if(path==='/api/me')result=profile
 if(path==='/api/state')result=data
 if(path==='/api/settings/preferences'){result=settings.preferences.parse(req.postDataJSON());saved.push(result);data.preferences=result}
 await route.fulfill({json:result})
})
const rules=()=>page.locator('.rule-row')
const save=async()=>{await page.getByRole('button',{name:'Save preferences',exact:true}).click();await page.getByRole('status').filter({hasText:'saved'}).waitFor()}
try{
 await page.goto('http://127.0.0.1:5173/settings/preferences')
 await page.getByRole('heading',{name:'Deal terms I want Counter to flag'}).waitFor()
 assert.equal(await page.getByLabel("Categories I'm interested in").inputValue(),'Beauty')
 assert.equal(await page.getByLabel("Categories I'm interested in").getAttribute('placeholder'),'Beauty, skincare, fashion, lifestyle')
 assert.equal(await rules().nth(0).getByLabel('Condition name').inputValue(),'Unlimited revisions')
 assert.equal(await rules().nth(1).getByLabel('Condition name').inputValue(),'Perpetual usage')
 assert.equal(await rules().nth(2).getByLabel('Condition name').inputValue(),'Unclear payment terms')
 assert.equal(await rules().nth(3).getByLabel('Condition name').inputValue(),'My custom condition')
 assert.equal(await page.locator('.advanced-evaluation').getAttribute('open'),null)
 await save();assert.deepEqual(saved.at(-1),original)
 await page.getByRole('button',{name:'中文',exact:true}).click()
 assert.equal(await rules().nth(0).getByLabel('條件名稱').inputValue(),'修改次數無上限')
 await page.getByRole('button',{name:'English',exact:true}).click()
 await page.locator('.advanced-evaluation>summary').click()
 assert.deepEqual(await page.locator('.deduction-row input').evaluateAll(nodes=>nodes.map(n=>Number(n.value))),[20,25,15,17])
 await page.locator('.deduction-row input').nth(3).fill('19')
 await rules().nth(2).getByRole('checkbox').check()
 await page.getByRole('button',{name:/Add risk condition/}).click()
 await rules().last().getByLabel('Condition name').fill('New custom condition')
 await rules().last().getByRole('button',{name:'Remove',exact:true}).click()
 await save()
 assert.equal(saved.at(-1).risk_check_items.length,4)
 assert.equal(saved.at(-1).risk_check_items[3].deduction,19)
 assert.equal(saved.at(-1).risk_check_items[2].enabled,true)
 assert.equal(saved.at(-1).risk_check_items[0].label,original.risk_check_items[0].label)
 await page.reload();await page.getByRole('heading',{name:'Deal terms I want Counter to flag'}).waitFor()
 await page.locator('.advanced-evaluation>summary').click()
 assert.equal(await page.locator('.deduction-row input').nth(3).inputValue(),'19')
 await mkdir('z/settings-polish',{recursive:true})
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:900})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Preferences overflow '+width)
  if(width===390||width===1440)await page.screenshot({path:'z/settings-polish/preferences-'+width+'.png',fullPage:true})
 }
 await page.goto('http://127.0.0.1:5173/sponsors')
 await page.locator('h1').waitFor()
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Brand Contacts overflow')}
 assert.deepEqual(errors,[])
 console.log('PASS: bilingual default labels, custom labels preserved, unchanged save payload, advanced deductions, activate/add/remove, persistence, Preferences and Brand Contacts responsive.')
}finally{await browser.close()}
