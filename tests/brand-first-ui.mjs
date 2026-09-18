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

async function intake(name){
 await page.getByRole('button',{name:'繼續填寫邀約'}).click();
 await page.getByRole('button',{name:'貼上邀約內容',exact:true}).click();
 await page.getByRole('button',{name:'試用範例邀約'}).click();
 const text=(await page.getByLabel('貼上的邀約內容').inputValue()).replaceAll('LumaSkin',name);
 await page.getByLabel('貼上的邀約內容').fill(text);
 await page.getByRole('button',{name:'整理合作條件',exact:true}).click();
 return text;
}
async function confirm(){
 for(const key of ['counter_revision','counter_usage','counter_payment'])await page.locator(`[data-risk=${key}]`).getByRole('button',{name:'確認未知',exact:true}).click();
}
async function evaluateAndSave(brand){
 await page.getByRole('button',{name:'評估這份邀約'}).click();
 await page.getByRole('heading',{name:'建議：談判',exact:false}).waitFor();
 await page.getByRole('button',{name:'儲存並重新評分'}).click();
 await page.waitForURL(/\/offers\/[0-9a-f-]+$/);
 if(data.deals.at(-1).sponsor_id!==brand.id)throw Error('Saved offer lost brand relationship');
 await page.reload();
 await page.locator('.offer-brand-step').getByText('✓ '+brand.name,{exact:true}).waitFor();
}
try{
 await page.goto('http://127.0.0.1:5173/offers/new');
 await page.getByRole('heading',{name:'這份邀約來自哪個品牌？'}).waitFor();
 await page.screenshot({path:'z/brand-first.png',fullPage:true});
 await page.getByRole('button',{name:'＋ 在這裡新增品牌'}).click();
 await page.getByLabel('品牌名稱',{exact:false}).fill('Solara Skin');
 await page.getByLabel('聯絡電子郵件（選填）').fill('maya@example.com');
 await page.getByRole('button',{name:'建立品牌',exact:true}).click();
 await page.locator('.offer-brand-step .offer-badge').filter({hasText:'Solara Skin'}).waitFor();
 const solara=data.sponsors[0];
 if(solara.email!=='maya@example.com')throw Error('Contact email lost');
 const invitation=await intake('Solara Beauty');
 if(!await page.getByRole('button',{name:'確認並套用'}).isDisabled())throw Error('Mismatch not acknowledged');
 await page.locator('.offer-brand-mismatch').getByRole('button',{name:'保留 Solara Skin'}).click();
 await page.getByRole('button',{name:'確認並套用'}).click();
 await confirm();
 await page.locator('.offer-my-context>summary').click();
 await page.getByLabel('我的創作計畫（私人）').fill('Keep my private plan');
 await page.getByLabel('預計總投入時數').fill('3');
 await page.getByRole('button',{name:'更換品牌',exact:true}).click();
 await page.getByRole('button',{name:'繼續填寫邀約'}).click();
 await page.getByRole('button',{name:'返回邀約'}).click();
 if(await page.getByLabel('貼上的邀約內容').inputValue()!==invitation)throw Error('Invitation lost on back navigation');
 if(await page.getByLabel('品牌提案金額',{exact:true}).inputValue()!=='650')throw Error('Terms lost on back navigation');
 if(await page.getByLabel('我的創作計畫（私人）').inputValue()!=='Keep my private plan')throw Error('Context lost on back navigation');
 for(const key of ['counter_revision','counter_usage','counter_payment'])if(await page.locator(`[data-risk=${key}]`).getByRole('button',{name:'確認未知',exact:true}).getAttribute('aria-pressed')!=='true')throw Error('Confirmation lost on back navigation');
 await evaluateAndSave(solara);
 if(data.sponsors.length!==1)throw Error('Extraction silently created brand');
 const luma={id:crypto.randomUUID(),owner_id:owner,name:'Luma Hydration',tags:[]};data.sponsors.push(luma);
 await page.goto('http://127.0.0.1:5173/offers/new');
 await page.getByLabel('搜尋品牌聯絡人').fill('hydration');
 await page.getByRole('button',{name:'Luma Hydration',exact:true}).click();
 await intake('Luma Hydration');
 if(await page.locator('.offer-brand-mismatch').count())throw Error('Matching name prompted');
 await page.getByRole('button',{name:'確認並套用'}).click();
 await confirm();await evaluateAndSave(luma);
 if(data.sponsors.length!==2)throw Error('Duplicate Brand Contact');

 // Explicit mismatch Change returns to brand selection and preserves extraction.
 await page.goto('http://127.0.0.1:5173/offers/new');
 await page.getByRole('button',{name:'Solara Skin',exact:true}).click();
 await intake('Luma Hydration');
 await page.locator('.offer-brand-mismatch').getByRole('button',{name:'更換品牌'}).click();
 await page.getByRole('button',{name:'Luma Hydration',exact:true}).click();
 await page.getByRole('button',{name:'繼續填寫邀約'}).click();
 if(await page.locator('.offer-brand-mismatch').count())throw Error('Mismatch remained after explicit change');
 await page.getByRole('button',{name:'確認並套用'}).click();
 await page.locator('.offer-brand-step').getByText('✓ Luma Hydration',{exact:true}).waitFor();
 if(errors.length)throw Error(errors.join('\n'));
 console.log('PASS: Solara Skin creation/email → mismatch Keep → unknowns/context → back → evaluate/save/reload; existing Luma Hydration → save without duplicate; mismatch Change preserves preview.');
}finally{await browser.close()}

