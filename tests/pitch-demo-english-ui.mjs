// Fresh-member offer workflow using intercepted API fixtures; never writes to production.
import {readFileSync} from 'node:fs'
import {chromium} from '@playwright/test'
import {resources} from '../shared/validation.js'
import {scoreDeals,defaultWeights,defaultBands} from '../shared/scoring.js'
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||'msedge'}),page=await browser.newPage(),errors=[]
page.on('pageerror',e=>errors.push(e.message))
const owner='10000000-0000-4000-8000-000000000001'
const data={profile:{id:owner,role:'member',nickname:'Demo creator',is_active:true},sponsors:[],deals:[],deal_outcomes:[],deal_decisions:[],base_price_rules:[],decision_references:[],offer_versions:[],deal_status_history:[],preferences:null,context:null,personal_weights:null,system_weights:defaultWeights,system_rules:{value_bands:defaultBands,risk_check_items:[]}}
let stateFailures=0,failWrite=false,postAttempts=0,updates=0,communityWrites=0
await page.route('**/api/**',async route=>{
 const req=route.request(),path=new URL(req.url()).pathname,method=req.method();let result={ok:true}
 try{
  if(path==='/api/me')result=data.profile
  else if(path==='/api/state'){if(stateFailures){stateFailures--;return route.fulfill({status:503,json:{error:'fixture reload failure'}})}result={...data,deals:scoreDeals(data.deals,{weights:defaultWeights,sponsors:data.sponsors,rules:data.base_price_rules,systemRules:data.system_rules})}}
  else if(path==='/api/forum/brand-context')result={count:0}
  else if(['/api/forum/list','/api/community/list','/api/community/search'].includes(path))result=[]
  else if(path.startsWith('/api/forum/')||path.startsWith('/api/community/')){communityWrites++;throw Error('Unexpected community mutation')}
  else if(path==='/api/data/sponsors'){result={...resources.sponsors.parse(req.postDataJSON()),id:crypto.randomUUID(),owner_id:owner};data.sponsors.push(result);stateFailures=0}
  else if(path==='/api/data/base_price_rules'){result={...req.postDataJSON(),id:crypto.randomUUID()};data.base_price_rules.push(result)}
  else if(path.startsWith('/api/data/deals')){
   const body=resources.deals.parse(req.postDataJSON());if(method==='POST'){postAttempts++;if(failWrite){failWrite=false;return route.fulfill({status:503,json:{error:'fixture write failure'}})}}else updates++
   const id=method==='POST'?crypto.randomUUID():path.split('/').at(-1);result={...body,id,owner_id:owner,created_at:new Date().toISOString()};data.deals=[...data.deals.filter(d=>d.id!==id),result];if(method==='POST')stateFailures=0
  }else if(path.endsWith('/photos'))result=[]
  await route.fulfill({json:result})
 }catch(e){await route.fulfill({status:400,json:{error:e.message}})}
})

await page.addInitScript(()=>localStorage.setItem('counter.locale','en'))
async function englishOnly(){const text=await page.locator('body').innerText();const chinese=text.split('\n').filter(line=>/[\u4e00-\u9fff]/.test(line)&&line.trim()!=='中文');if(chinese.length)throw Error('Untranslated UI: '+chinese.join(' / '))}
try{
 await page.goto('http://127.0.0.1:5173/offers/new')
 await englishOnly();await page.getByRole('button',{name:"Start Solara Skin demo"}).click()
 await page.getByLabel("Invitation text").waitFor()
 if(!(await page.getByLabel("Invitation text").inputValue()).includes('USD $750'))throw Error('Demo not filled')
 if(data.sponsors.length!==1||data.sponsors[0].name!=='Solara Skin'||data.deals.length)throw Error('Unexpected demo writes')
 await englishOnly();await page.getByRole('button',{name:"Extract offer terms",exact:true}).click()
 if(await page.locator('.offer-brand-mismatch').count())throw Error('Demo brand mismatch')
 await englishOnly();await page.getByRole('button',{name:"Confirm and apply"}).click()
 for(const key of ['counter_revision','counter_usage','counter_payment'])await page.locator(`[data-risk=${key}]`).getByRole('button',{name:"Confirm unknown",exact:true}).click()
 await englishOnly();await page.getByRole('button',{name:"Evaluate offer"}).click()
 await page.getByRole('heading',{name:'Recommendation: Negotiate',exact:false}).waitFor()
 await englishOnly();await page.getByRole('button',{name:"Save and re-score"}).click()
 await page.waitForURL(/\/offers\/[0-9a-f-]+$/)
 if(data.deals[0].proposed_amount!==750||data.deals[0].sponsor_id!==data.sponsors[0].id)throw Error('Saved demo mismatch')
 await page.reload();await page.locator('.offer-brand-step').getByText('✓ Solara Skin',{exact:true}).waitFor()

 page.on('dialog',dialog=>dialog.accept())
 for(const category of ['pricing','event','create_together','experience']){
  await page.goto('http://127.0.0.1:5173/community?category='+category)
  await englishOnly();await page.getByRole('button',{name:"Open demo draft",exact:true}).click()
  if(category==='pricing'){if(await page.locator('.share-field').count()!==4)throw Error('Missing direct demo share terms');if(await page.locator('.share-field input[type=checkbox]:checked').count())throw Error('Demo selected private terms')}else await page.getByRole('heading',{name:"Demo draft preview",exact:true}).waitFor()
  if(!(await page.getByLabel("Post title",{exact:true}).inputValue()).trim())throw Error('Empty '+category+' draft')
  if(category!=='pricing'){
   if(await page.getByLabel("Event format",{exact:true}).inputValue()!=='offline')throw Error('Invalid event format')
   if(await page.getByLabel("Event date (optional)",{exact:true}).inputValue())throw Error('Invented date')
  }
 }
 await page.goto('http://127.0.0.1:5173/offers/'+data.deals[0].id)

 await englishOnly();await page.getByRole('button',{name:"P7 · Choose what to share"}).click()
 await englishOnly();await page.getByRole('button',{name:"Fill pitch demo draft"}).click()
 if(!(await page.getByLabel("Post title",{exact:true}).inputValue()).includes('Solara Skin'))throw Error('Missing demo question')
 if(await page.locator('.share-field input[type=checkbox]:checked').count())throw Error('Terms auto-selected')
 for(const key of ["Content format","Deliverable quantity"])await page.getByLabel('Share '+key,{exact:true}).check()
 const preview=await page.locator('.public-preview').innerText()
 if(!preview.includes('Reel')||preview.includes('750'))throw Error('Public preview leaked price or omitted selected terms')
 await englishOnly();await page.getByRole('button',{name:"Next: explore events →"}).click()
 await page.waitForURL(/category=event/)
 await page.locator('.pitch-guide [aria-current="step"]').filter({hasText:'Events and opportunities'}).waitFor()
 await page.screenshot({path:'z/pitch-guide-english.png',fullPage:true})
 await page.locator('.community-purposes button.active').filter({hasText:"Events & Opportunities"}).waitFor()
 await englishOnly();await page.getByRole('button',{name:"Next: find creators →"}).click()
 await page.waitForURL(/category=create_together/)
 await englishOnly();await page.getByRole('button',{name:"Find creators",exact:true}).click()
 await englishOnly();await page.getByRole('button',{name:"Fill pitch demo draft"}).click()
 if(!(await page.getByLabel("Your post",{exact:true}).inputValue()).includes('No event or attendance is confirmed'))throw Error('Missing illustrative label')
 await englishOnly();await page.getByRole('button',{name:"P9 · Friends and private messages"}).click()
 await page.getByRole('heading',{name:"Members and friends",exact:true}).waitFor()
 await page.getByText("No other members are currently available.",{exact:true}).waitFor()
 if(communityWrites)throw Error('Demo wrote public or private community content')
 await page.reload()
 await page.locator('.pitch-guide').waitFor()
 await englishOnly();await page.getByRole('button',{name:"P5–6 · Offer and evaluation"}).click()
 await page.waitForURL(/\/offers\/[0-9a-f-]+$/)
 await page.locator('.offer-brand-step').getByText('✓ Solara Skin',{exact:true}).waitFor()
 await page.setViewportSize({width:390,height:844})
 await page.screenshot({path:'z/pitch-guide-english-mobile.png',fullPage:true})
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('Mobile overflow')
 await englishOnly();await page.getByRole('button',{name:"End demo guide"}).click()
 if(await page.locator('.pitch-guide').count())throw Error('Demo guide did not close')
 await page.reload()
 if(await page.locator('.pitch-guide').count())throw Error('Demo guide returned after ending')
 await page.goto('http://127.0.0.1:5173/offers/new');await page.getByRole('button',{name:"Start Solara Skin demo"}).click()
 await page.getByLabel("Invitation text").waitFor()
 if(data.sponsors.length!==1||data.deals.length!==1)throw Error('Demo created duplicate records')
 if(errors.length)throw Error(errors.join(' / '))
 console.log('PASS English-only flow:  P5–9 pitch demo, saved offer handoff, opt-in terms with price excluded, labeled drafts, event/create navigation, real member empty state, reload/end, mobile, zero community writes. Mock API only.')
}finally{await browser.close()}
