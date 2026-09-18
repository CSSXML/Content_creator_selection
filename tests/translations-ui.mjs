// All API requests are intercepted; no production writes.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chromium} from '@playwright/test'
import {defaultWeights,defaultBands} from '../shared/scoring.js'
import {emptyCatalog,translationUpdate} from '../shared/translations.js'
const browser=await chromium.launch({headless:true,channel:'msedge'}),errors=[]
let saved={revision:0,catalog:emptyCatalog()},forceConflict=false,offline=false
async function pageFor(profile){const context=await browser.newContext({viewport:{width:1360,height:900}}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.route('**/api/**',async route=>{
 const req=route.request(),path=new URL(req.url()).pathname;let data={ok:true}
 if(path==='/api/me')data=profile
 else if(path==='/api/state')data={profile,context:null,preferences:null,sponsors:[{id:'10000000-0000-4000-8000-000000000002',name:'Solara'}],deals:[],deal_outcomes:[],deal_decisions:[],decision_references:[],offer_versions:[],deal_status_history:[],base_price_rules:[],note_categories:[],personal_weights:null,system_weights:defaultWeights,system_rules:{value_bands:defaultBands,risk_check_items:[]}}
 else if(path==='/api/me/avatar')data=[]
 else if(path==='/api/translations'){if(offline)return route.fulfill({status:503,json:{error:'Fixture offline'}});data=saved}
 else if(path==='/api/admin/translations'){
  if(profile.role!=='admin')return route.fulfill({status:403,json:{error:'僅管理員可使用此功能。'}})
  if(req.method()==='PUT'){const input=translationUpdate.parse(req.postDataJSON());if(forceConflict){forceConflict=false;return route.fulfill({status:409,json:{error:'語系已被其他管理者修改，請重新載入後再儲存。'}})}assert.equal(input.revision,saved.revision);saved={revision:saved.revision+1,catalog:input.catalog}}
  data=saved
 }
 await route.fulfill({json:data})
 });return page}
try{
 const member=await pageFor({id:'10000000-0000-4000-8000-000000000001',nickname:'會員管理',role:'member',is_active:true})
 await member.goto('http://127.0.0.1:5173/settings/profile');await member.locator('[data-offer-field=production_cost] input').fill('交通 500 元')
 await member.getByRole('button',{name:'English',exact:true}).click();await member.getByRole('heading',{name:'Profile settings',exact:true}).waitFor()
 assert.equal(await member.locator('[data-offer-field=production_cost] input').inputValue(),'交通 500 元');assert.equal(await member.locator('.sidebar-bottom strong').textContent(),'會員管理');assert.equal(await member.locator('html').getAttribute('lang'),'en')
 await member.reload();await member.getByRole('heading',{name:'Profile settings',exact:true}).waitFor();assert.equal(await member.evaluate(()=>localStorage.getItem('counter.locale')),'en')
 await member.goto('http://127.0.0.1:5173/settings/base-price');await member.getByRole('button',{name:'＋ Add',exact:true}).click();await member.getByLabel('Currency',{exact:false}).selectOption('USD');assert.equal(await member.getByLabel('Currency',{exact:false}).inputValue(),'USD');await member.getByRole('button',{name:'Close',exact:true}).click();await member.getByRole('button',{name:'中文',exact:true}).click()
 await member.goto('http://127.0.0.1:5173/admin/translations');await member.waitForURL('**/dashboard');assert.equal(await member.getByRole('link',{name:'語系管理',exact:true}).count(),0)
 const admin=await pageFor({id:'environment-admin',nickname:'Operator',role:'admin',env_admin:true,is_active:true})
 await admin.goto('http://127.0.0.1:5173/admin/translations');await admin.getByRole('button',{name:'English',exact:true}).click();await admin.getByRole('heading',{name:'Language management',exact:true}).waitFor()
 await admin.getByLabel('Search terms',{exact:true}).fill('邀約清單');await admin.getByLabel('English — 邀約清單',{exact:true}).fill('Creator overview');forceConflict=true;await admin.getByRole('button',{name:'Save translations',exact:true}).click();await admin.getByRole('alert').filter({hasText:'Another administrator'}).waitFor();assert.equal(await admin.getByLabel('English — 邀約清單',{exact:true}).inputValue(),'Creator overview')
 await admin.getByRole('button',{name:'Save translations',exact:true}).click();await admin.getByRole('status').filter({hasText:'Language changes saved'}).waitFor()
 const imported={version:1,locales:{'zh-TW':{'邀約清單':'我的邀約清單'},en:{'邀約清單':'Creator overview'}}}
 await admin.locator('input[type=file]').setInputFiles({name:'mutilang.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(imported))});await admin.getByRole('status').filter({hasText:'File loaded'}).waitFor();assert.equal(saved.catalog.locales['zh-TW']['邀約清單'],'邀約清單')
 await admin.getByRole('button',{name:'Save translations',exact:true}).click();await admin.getByRole('status').filter({hasText:'Language changes saved'}).waitFor()
 await admin.locator('input[type=file]').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"oops":true}')});await admin.getByRole('alert').waitFor();assert.equal(saved.catalog.locales['zh-TW']['邀約清單'],'我的邀約清單')
 await member.goto('http://127.0.0.1:5173/settings/profile');await member.getByRole('link',{name:/我的邀約清單/}).waitFor();await member.getByRole('button',{name:'English',exact:true}).click();await member.getByRole('link',{name:/Creator overview/}).waitFor()
 await member.setViewportSize({width:390,height:844});assert.equal(await member.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await member.screenshot({path:'z/language-member-mobile.png',fullPage:true})
 await admin.screenshot({path:'z/language-admin.png',fullPage:true})
 await member.setViewportSize({width:1360,height:900});await member.goto('http://127.0.0.1:5173/offers/new')
 await member.getByRole('button',{name:'Solara',exact:true}).click();await member.getByRole('button',{name:'Continue to invitation',exact:true}).click();await member.getByRole('button',{name:'Paste invitation',exact:true}).click();await member.getByLabel('Invitation text',{exact:true}).fill(readFileSync(new URL('./fixtures/solara-review-invitation.txt',import.meta.url),'utf8'))
 await member.getByRole('button',{name:'Extract offer terms',exact:true}).click();await member.getByRole('button',{name:'Confirm and apply',exact:true}).click()
 await member.locator('.offer-applied-summary').getByText('Solara',{exact:true}).waitFor()
 for(const key of ['counter_paid_usage','counter_website'])await member.locator(`[data-risk=${key}]`).getByRole('button',{name:'Confirm unknown',exact:true}).click()
 await member.getByRole('button',{name:'Evaluate offer',exact:true}).click();await member.getByRole('heading',{name:'Recommendation: Negotiate',exact:true}).waitFor()
 await member.locator('.offer-evaluation').screenshot({path:'z/language-offer-evaluation.png'})
 const response=await member.request.get('http://127.0.0.1:5173/mutilang.json');assert.equal(response.status(),200);assert.equal((await response.json()).version,1)
 offline=true;await member.goto('http://127.0.0.1:5173/settings/profile');await member.getByRole('heading',{name:'Profile settings',exact:true}).waitFor();await member.getByRole('link',{name:/Offers$/}).waitFor()
 assert.deepEqual(errors,[]);console.log('PASS: member/admin language switch, stored locale, unchanged user content/form codes, admin authorization, edit/import/publish, revision conflict, invalid JSON and mobile layout.')
}catch(error){for(const context of browser.contexts())for(const page of context.pages())console.log(page.url(),await page.getByRole('alert').allTextContents(),await page.getByRole('status').allTextContents(),await page.getByRole('button').allTextContents(),saved.revision,forceConflict);throw error}finally{await browser.close()}
