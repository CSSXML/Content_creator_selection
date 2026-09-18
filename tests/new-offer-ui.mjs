// Fresh-member offer workflow using intercepted API fixtures; never writes to production.
import {readFileSync} from 'node:fs'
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
  else if(path==='/api/data/base_price_rules'){result={...req.postDataJSON(),id:crypto.randomUUID()};data.base_price_rules.push(result)}
  else if(path.startsWith('/api/data/deals')){
   const body=resources.deals.parse(req.postDataJSON());if(method==='POST'){postAttempts++;if(failWrite){failWrite=false;return route.fulfill({status:503,json:{error:'fixture write failure'}})}}else updates++
   const id=method==='POST'?crypto.randomUUID():path.split('/').at(-1);result={...body,id,owner_id:owner,created_at:new Date().toISOString()};data.deals=[...data.deals.filter(d=>d.id!==id),result];if(method==='POST')stateFailures=1
  }else if(path.endsWith('/photos'))result=[]
  await route.fulfill({json:result})
 }catch(e){await route.fulfill({status:400,json:{error:e.message}})}
})
try{
 await page.goto('http://127.0.0.1:5173/offers/new');await page.getByRole('heading',{name:'把品牌邀約交給 Counter'}).waitFor();
 if(await page.locator('.offer-details,.offer-confirmation,.offer-my-context,.offer-evaluation').count())throw Error('Later stages compete with initial intake');
 if(await page.locator('.topbar a[href="/offers/new"]').count())throw Error('Duplicate topbar New Offer action');
 await page.screenshot({path:'z/new-offer-intake.png',fullPage:true});
 await page.getByRole('button',{name:'貼上邀約內容',exact:true}).click();await page.locator('input[type=file]').setInputFiles({name:'brief.pdf',mimeType:'application/pdf',buffer:Buffer.from('fixture')});await page.getByRole('status').filter({hasText:'請複製 brief.pdf'}).waitFor();await page.locator('input[type=file]').setInputFiles({name:'brief.txt',mimeType:'text/plain',buffer:Buffer.from('產品名稱：文字文件')});if(await page.getByLabel('貼上的邀約內容').inputValue()!=='產品名稱：文字文件')throw Error('Text brief read failed');await page.getByRole('button',{name:'試用範例邀約'}).click();await page.getByRole('button',{name:'整理合作條件',exact:true}).click();await page.getByRole('heading',{name:'整理完成 ✓'}).waitFor();await page.getByRole('heading',{name:'需要確認 3',exact:true}).waitFor();if(await page.locator('.offer-preview .offer-extracted-grid dt').count()!==9)throw Error('Extraction preview count');await page.locator('.offer-preview').screenshot({path:'z/offer-extraction-preview.png'});await page.setViewportSize({width:390,height:844});await page.locator('.offer-preview').screenshot({path:'z/offer-extraction-mobile.png'});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Preview mobile overflow');await page.setViewportSize({width:1440,height:1000});await page.getByRole('button',{name:'確認並套用'}).click();
 await page.locator('.offer-completeness').filter({hasText:'交付內容與數量'}).getByText('已確認',{exact:true}).waitFor();
 if(await page.getByLabel('品牌提案金額',{exact:true}).inputValue()!=='650')throw Error('Extraction failed');
 if(await page.getByLabel('品牌名稱',{exact:true}).inputValue()!=='LumaSkin')throw Error('Brand requires retyping');await page.getByRole('button',{name:'評估這份邀約'}).click();await page.getByRole('status').filter({hasText:'還有 3 項疑點'}).waitFor();for(const key of ['counter_revision','counter_usage','counter_payment'])await page.locator(`[data-risk=${key}]`).getByRole('button',{name:'確認未知',exact:true}).click();await page.getByRole('button',{name:'評估這份邀約'}).click();await page.getByRole('heading',{name:'建議：談判',exact:false}).waitFor();
 await page.getByRole('heading',{name:'建議優先談這 3 件事'}).waitFor();await page.locator('.offer-evaluation').screenshot({path:'z/offer-evaluation.png'});if(await page.getByLabel('階段效益（0–10 分）').count())throw Error('Manual stage input remains');
 await page.getByLabel('產品名稱',{exact:true}).fill('保留草稿');if(await page.locator('.offer-recommendation').count())throw Error('Stale evaluation remains');
 await page.getByRole('button',{name:'貼上邀約內容',exact:true}).click();await page.getByRole('button',{name:'整理合作條件',exact:true}).click();await page.locator('.offer-conflict').filter({hasText:'產品名稱'}).waitFor();await page.getByRole('button',{name:'確認並套用'}).click();if(await page.getByLabel('產品名稱',{exact:true}).inputValue()!=='保留草稿')throw Error('Extraction overwrote user value');
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:1000});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Offer overflow '+width)}
 await page.screenshot({path:'z/offer-assistant-desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});await page.screenshot({path:'z/offer-assistant-mobile.png',fullPage:true});await page.setViewportSize({width:1440,height:1000});
 await page.getByLabel('提案幣別',{exact:true}).fill('');
 await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.getByRole('alert').filter({hasText:'請先建立品牌'}).first().waitFor();if(postAttempts)throw Error('Submitted without sponsor')
 await page.getByLabel('品牌名稱',{exact:true}).fill('新品牌');await page.getByRole('button',{name:'建立品牌',exact:true}).click();await page.getByRole('alert').filter({hasText:'品牌已建立，但清單重新載入失敗'}).waitFor()
 await page.getByLabel('產品名稱',{exact:true}).fill('新邀約');await page.getByLabel('品牌提案金額',{exact:true}).fill('12000');await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.getByRole('alert').filter({hasText:'提案金額需指定幣別'}).first().waitFor();if(postAttempts)throw Error('Invalid offer submitted')
 await page.getByLabel('提案幣別',{exact:true}).fill('twd');await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.getByRole('alert').filter({hasText:'fixture write failure'}).first().waitFor();if(await page.getByLabel('產品名稱',{exact:true}).inputValue()!=='新邀約')throw Error('Draft lost after rejected write')
 await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.waitForURL(/\/offers\/[0-9a-f-]+$/);await page.getByRole('alert').filter({hasText:'案件已寫入資料庫，不需重複新增'}).waitFor();if(['counter_revision','counter_usage','counter_payment'].some(k=>data.deals[0].risk_checks[k]!=='unknown')||data.deals[0].risk_flags.length)throw Error('Unknown terms saved as risks');if(data.deals.length!==1||postAttempts!==2)throw Error('Duplicate/missing offer')
 await page.getByLabel('產品名稱',{exact:true}).fill('更新邀約');await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.getByRole('heading',{name:'更新邀約',exact:true}).waitFor();if(updates!==1||data.deals.length!==1||data.deals[0].proposed_currency!=='TWD')throw Error('Followup did not update same offer')
 await page.reload();await page.getByRole('heading',{name:'更新邀約',exact:true}).waitFor();
 await page.goto('http://127.0.0.1:5173/offers/new');await page.getByRole('button',{name:'貼上邀約內容',exact:true}).click();await page.getByLabel('貼上的邀約內容').fill(readFileSync(new URL('./fixtures/nomad-invitation.txt',import.meta.url),'utf8'));await page.getByRole('button',{name:'整理合作條件',exact:true}).click();await page.getByRole('heading',{name:'需要確認 3',exact:true}).waitFor();await page.locator('.offer-preview').screenshot({path:'z/nomad-extraction.png'});await page.getByRole('button',{name:'確認並套用'}).click();
 if(await page.getByLabel('品牌名稱',{exact:true}).inputValue()!=='NOMAD Travel')throw Error('NOMAD brand missing');
 for(const key of ['counter_revision','counter_paid_usage','counter_exclusivity'])await page.locator(`[data-risk=${key}]`).getByRole('button',{name:'確認未知',exact:true}).click();
 if(await page.locator('[data-risk=counter_payment],[data-risk=counter_usage]').count())throw Error('NOMAD known terms shown as missing');
 await page.getByRole('button',{name:'評估這份邀約'}).click();await page.getByRole('heading',{name:'建議優先談這 3 件事'}).waitFor();
 await page.getByRole('button',{name:'建立品牌',exact:true}).click();await page.getByRole('alert').filter({hasText:'品牌已建立，但清單重新載入失敗'}).waitFor();
 await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.waitForURL(/\/offers\/[0-9a-f-]+$/);await page.reload();await page.getByRole('heading',{name:'NOMAD Carry-On Pro',exact:true}).waitFor();
 if(await page.locator('[data-risk=counter_payment],[data-risk=counter_usage]').count())throw Error('NOMAD risks lost scope after reload');
 const nomad=data.deals.find(d=>d.product_name==='NOMAD Carry-On Pro');if(nomad.proposed_amount!==1200||!nomad.payment_terms.includes('45 days')||!nomad.license_duration.includes('six months'))throw Error('NOMAD saved data mismatch');

 await page.goto('http://127.0.0.1:5173/offers/new');await page.getByRole('button',{name:'貼上邀約內容',exact:true}).click();await page.getByLabel('貼上的邀約內容').fill(readFileSync(new URL('./fixtures/mellow-invitation.txt',import.meta.url),'utf8'));await page.getByRole('button',{name:'整理合作條件',exact:true}).click();await page.getByRole('heading',{name:'需要確認 1',exact:true}).waitFor();
 await page.locator('.offer-preview').screenshot({path:'z/mellow-extraction.png'});await page.getByRole('button',{name:'確認並套用'}).click();
 if(await page.getByLabel('修改次數',{exact:true}).inputValue()!=='2'||await page.getByLabel('交付日期',{exact:true}).inputValue()!=='2026-10-14')throw Error('Mellow extracted fields missing');
 if(await page.locator('.offer-risk-card').count()!==1)throw Error('Mellow has extra unknown risks');
 await page.locator('[data-risk=counter_paid_usage]').getByRole('heading',{name:'Paid advertising 授權條件未定'}).waitFor();await page.locator('[data-risk=counter_paid_usage]').getByRole('button',{name:'確認未知',exact:true}).click();await page.getByRole('button',{name:'評估這份邀約'}).click();await page.getByRole('heading',{name:'建議優先談這 1 件事'}).waitFor();

 await page.goto('http://127.0.0.1:5173/offers/new');await page.getByRole('button',{name:'貼上邀約內容',exact:true}).click();await page.getByLabel('貼上的邀約內容').fill(readFileSync(new URL('./fixtures/glowhaus-invitation.txt',import.meta.url),'utf8'));await page.getByRole('button',{name:'整理合作條件',exact:true}).click();await page.getByRole('heading',{name:'需要確認 0',exact:true}).waitFor();await page.locator('.offer-preview').screenshot({path:'z/glowhaus-extraction.png'});await page.getByRole('button',{name:'確認並套用'}).click();
 if(await page.getByLabel('交付數量',{exact:true}).inputValue()!=='5'||await page.getByLabel('品牌提案金額',{exact:true}).inputValue()!=='1500'||await page.getByLabel('交付日期',{exact:true}).inputValue()!=='2026-11-05')throw Error('GlowHaus terms missing');
 if(await page.locator('.offer-risk-card').count())throw Error('GlowHaus deferred paid grant flagged');
 await page.getByRole('button',{name:'建立品牌',exact:true}).click();await page.getByRole('alert').filter({hasText:'品牌已建立，但清單重新載入失敗'}).waitFor();await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.waitForURL(/\/offers\/[0-9a-f-]+$/);await page.getByRole('alert').filter({hasText:'案件已寫入資料庫，不需重複新增'}).waitFor();await page.reload();await page.getByRole('heading',{name:'GlowHaus Mini Light',exact:true}).waitFor();if(await page.locator('.offer-risk-card').count())throw Error('GlowHaus deferred authorization lost after reload');
 const glow=data.deals.find(d=>d.product_name==='GlowHaus Mini Light');if(glow.ad_usage!==false||!glow.license_duration.includes('not currently authorized'))throw Error('GlowHaus authorization not persisted');

 await page.goto('http://127.0.0.1:5173/offers/new');await page.getByRole('button',{name:'貼上邀約內容',exact:true}).click();await page.getByLabel('貼上的邀約內容').fill(readFileSync(new URL('./fixtures/aura-invitation.txt',import.meta.url),'utf8'));await page.getByRole('button',{name:'整理合作條件',exact:true}).click();await page.getByRole('heading',{name:'需要確認 3',exact:true}).waitFor();await page.locator('.offer-preview').screenshot({path:'z/aura-extraction.png'});await page.getByRole('button',{name:'確認並套用'}).click();
 if(await page.getByLabel('發布日期',{exact:true}).inputValue()!=='2026-11-13'||await page.getByLabel('交付日期',{exact:true}).inputValue()!==''||await page.getByLabel('修改次數',{exact:true}).inputValue()!=='1')throw Error('Aura dates/revisions misclassified');
 if(await page.locator('.offer-risk-card.high,[data-risk=counter_revision],[data-risk=counter_paid_usage]').count())throw Error('Aura partial terms marked missing/high risk');
 for(const key of ['counter_draft_timing','counter_revision_policy','counter_website'])await page.locator(`[data-risk=${key}]`).getByRole('button',{name:'確認未知',exact:true}).click();
 await page.getByLabel('產品名稱',{exact:true}).fill('Aura regression');await page.getByRole('button',{name:'建立品牌',exact:true}).click();await page.getByRole('alert').filter({hasText:'品牌已建立，但清單重新載入失敗'}).waitFor();await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.waitForURL(/\/offers\/[0-9a-f-]+$/);await page.getByRole('alert').filter({hasText:'案件已寫入資料庫，不需重複新增'}).waitFor();await page.reload();await page.getByRole('heading',{name:'Aura regression',exact:true}).waitFor();
 for(const key of ['counter_draft_timing','counter_revision_policy','counter_website'])await page.locator(`[data-risk=${key}]`).waitFor();
 const aura=data.deals.find(d=>d.product_name==='Aura regression');if(aura.delivery_date||aura.revision_limit!==1||aura.ad_usage!==false||!aura.other_requirements.includes('Revision policy:'))throw Error('Aura partial terms lost on save');

 await page.goto('http://127.0.0.1:5173/offers/new');await page.getByRole('button',{name:'貼上邀約內容',exact:true}).click();await page.getByLabel('貼上的邀約內容').fill(readFileSync(new URL('./fixtures/bloom-invitation.txt',import.meta.url),'utf8'));await page.getByRole('button',{name:'整理合作條件',exact:true}).click();await page.getByRole('heading',{name:'整理完成 ✓'}).waitFor();await page.locator('.offer-preview').getByText('TikTok （部分明確）',{exact:false}).waitFor();await page.locator('.offer-preview').screenshot({path:'z/bloom-extraction.png'});await page.getByRole('button',{name:'確認並套用'}).click();
 if(await page.getByLabel('平台',{exact:true}).inputValue()!=='Instagram')throw Error('Bloom possible TikTok promoted to confirmed');if(await page.locator('[data-risk=counter_usage]').count())throw Error('Bloom known sharing marked missing');
 for(const key of ['counter_platform','counter_format','counter_posting','counter_sharing','counter_exclusivity'])await page.locator(`[data-risk=${key}]`).waitFor();
 await page.getByLabel('提案幣別',{exact:true}).fill('USD');await page.getByLabel('產品名稱',{exact:true}).fill('Bloom regression');await page.getByRole('button',{name:'建立品牌',exact:true}).click();await page.getByRole('alert').filter({hasText:'品牌已建立，但清單重新載入失敗'}).waitFor();await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.waitForURL(/\/offers\/[0-9a-f-]+$/);await page.getByRole('alert').filter({hasText:'案件已寫入資料庫，不需重複新增'}).waitFor();await page.reload();await page.getByRole('heading',{name:'Bloom regression',exact:true}).waitFor();
 if(await page.getByLabel('平台',{exact:true}).inputValue()!=='Instagram')throw Error('Bloom platform confidence lost after reload');for(const key of ['counter_platform','counter_sharing','counter_exclusivity'])await page.locator(`[data-risk=${key}]`).waitFor();

 // Existing brand recognition, duplicate prevention, private optional context and reload.
 const brandCount=data.sponsors.length;
 await page.goto('http://127.0.0.1:5173/offers/new');
 await page.getByRole('button',{name:'貼上邀約內容',exact:true}).click();
 await page.getByRole('button',{name:'試用範例邀約'}).click();
 await page.getByRole('button',{name:'整理合作條件',exact:true}).click();
 await page.getByRole('button',{name:'確認並套用'}).click();
 await page.getByLabel('品牌名稱',{exact:true}).fill('LumaSkin');
 await page.getByRole('button',{name:'建立品牌',exact:true}).click();
 await page.getByRole('alert').filter({hasText:'品牌已建立，但清單重新載入失敗'}).waitFor();
 stateFailures=0;
 const luma=data.sponsors.find(s=>s.name==='LumaSkin');
 await page.goto('http://127.0.0.1:5173/offers/new');
 await page.getByRole('button',{name:'貼上邀約內容',exact:true}).click();
 await page.getByRole('button',{name:'試用範例邀約'}).click();
 await page.getByRole('button',{name:'整理合作條件',exact:true}).click();
 await page.getByRole('button',{name:'確認並套用'}).click();
 if(await page.getByLabel('合作廠商',{exact:false}).inputValue()!==luma.id)throw Error('Existing brand not linked');
 await page.getByRole('button',{name:'＋ 在這裡新增品牌'}).click();
 await page.getByLabel('品牌名稱',{exact:true}).fill(' lumaskin ');
 await page.getByRole('button',{name:'建立品牌',exact:true}).click();
 if(data.sponsors.length!==brandCount+1)throw Error('Duplicate existing brand');
 if(await page.locator('.offer-my-context').getAttribute('open')!==null)throw Error('Context should be optional and collapsed');
 for(const key of ['counter_revision','counter_usage','counter_payment'])await page.locator(`[data-risk=${key}]`).getByRole('button',{name:'確認未知',exact:true}).click();
 await page.getByRole('button',{name:'評估這份邀約'}).click();
 await page.getByRole('heading',{name:'建議：談判',exact:false}).waitFor();
 await page.locator('.offer-my-context>summary').click();
 await page.getByLabel('完成作品集',{exact:true}).check();
 await page.getByLabel('我的創作計畫（私人）').fill('Private portfolio plan');
 await page.getByLabel('預計總投入時數').fill('4.5');
 await page.getByRole('button',{name:'設定這類內容的個人基準價'}).click();
 const dialog=page.getByRole('dialog');
 await dialog.getByLabel('最低可接受價',{exact:false}).fill('500');
 await dialog.getByLabel('評分基準價',{exact:false}).fill('700');
 await dialog.getByLabel('理想價',{exact:false}).fill('900');
 await dialog.getByRole('button',{name:'儲存基準價'}).click();
 await dialog.waitFor({state:'hidden'});
 await page.getByRole('button',{name:'儲存並重新評分'}).click();
 await page.waitForURL(/\/offers\/[0-9a-f-]+$/);
 await page.reload();
 await page.locator('.offer-my-context>summary').click();
 if(await page.getByLabel('我的創作計畫（私人）').inputValue()!=='Private portfolio plan'||await page.getByLabel('預計總投入時數').inputValue()!=='4.5')throw Error('Optional context lost');
 const saved=data.deals.find(d=>d.sponsor_id===luma.id);
 if(saved.event_post_id||!saved.participation_goals.includes('portfolio')||data.base_price_rules.length!==1)throw Error('Optional context/pricing persistence failed');
 await page.goto('http://127.0.0.1:5173/offers/new');
 await page.getByRole('button',{name:'或手動輸入合作條件'}).click();
 await page.getByLabel('產品名稱',{exact:true}).fill('Manual invitation');
 if(await page.getByLabel('產品名稱',{exact:true}).inputValue()!=='Manual invitation')throw Error('Manual entry unavailable');
 if(errors.length)throw Error(errors.join('\n'));console.log('New-member offer workflow passed: brand creation, validation, write failure draft, post-save reload failure, no duplicate insertion, persisted update, progressive intake, existing-brand reuse, optional private context/pricing, manual entry.')
}catch(e){console.log(JSON.stringify({url:page.url(),errors,body:await page.locator('body').innerText()}));throw e}finally{await browser.close()}
