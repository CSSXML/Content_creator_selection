import assert from 'node:assert/strict'
import {chromium} from '@playwright/test'
import {readFile,mkdir} from 'node:fs/promises'
import {defaultWeights,defaultBands} from '../shared/scoring.js'
import {forumSchemas} from '../server/forum.js'
const dictionary=JSON.parse(await readFile('mutilang.json','utf8')),t=key=>dictionary.locales.en[key]||key
const base=process.env.UI_BASE_URL||'http://127.0.0.1:5173',owner='10000000-0000-4000-8000-000000000001',otherId='10000000-0000-4000-8000-000000000002',contactId='20000000-0000-4000-8000-000000000001',offerId='30000000-0000-4000-8000-000000000001',secondId='30000000-0000-4000-8000-000000000002'
const contacts=[{id:contactId,name:'Luma Hydration',email:'private@example.test',phone:'5551234567',tags:[]},{id:'20000000-0000-4000-8000-000000000002',name:'Brand B',tags:[]}]
const deals=[{id:offerId,owner_id:owner,sponsor_id:contactId,status:'negotiating',product_name:'Private offer',platform:'Instagram',content_format:'Reel',quantity:2,proposed_amount:1250,proposed_currency:'USD',license_duration:'90 days',payment_terms:'30 days',revision_limit:1,competitor_restriction:'14 days',offer_raw_text:'SECRET ORIGINAL EMAIL',notes:'SECRET PRIVATE NOTE',category_tags:[],risk_flags:[],created_at:'2026-09-18T00:00:00Z'}, {id:secondId,owner_id:owner,sponsor_id:contacts[1].id,status:'negotiating',product_name:'Private second offer',platform:'YouTube',proposed_amount:700,proposed_currency:'USD',created_at:'2026-09-18T00:00:00Z'}]
const original=JSON.stringify(deals),posts=Array.from({length:3},(_,i)=>({id:crypto.randomUUID(),author_id:otherId,category:'pricing',brand_name:'Luma Hydration',title:'Existing discussion '+i,content:'Existing public experience',created_at:new Date().toISOString(),creator_roles:[]})),errors=[],published=[]
posts.push({id:crypto.randomUUID(),author_id:otherId,category:'pricing',brand_name:'Luma Hydration Labs',title:'Different brand',content:'Unrelated',created_at:new Date().toISOString()})
let failPublish=true,privateWrites=0
const browser=await chromium.launch({channel:'msedge',headless:true})
const norm=s=>s?.trim().replace(/\s+/g,' ').toLowerCase()
async function member(id){const page=await browser.newPage({viewport:{width:1440,height:1000}});await page.addInitScript(()=>localStorage.setItem('counter.locale','en'));page.on('pageerror',e=>errors.push(e.message));await page.route('**/api/**',async route=>{
 const path=new URL(route.request().url()).pathname,profile={id,role:'member',nickname:id===owner?'Alpha':'Beta'};let data={}
 if(path==='/api/me')data=profile
 else if(path==='/api/state')data={profile,sponsors:id===owner?contacts:[],deals:id===owner?deals:[],deal_outcomes:[],deal_decisions:[],base_price_rules:[],decision_references:[],offer_versions:[],deal_status_history:[],preferences:null,context:null,system_weights:defaultWeights,system_rules:{value_bands:defaultBands,risk_check_items:[]}}
 else if(path.endsWith('/photos'))data=[]
 else if(path.startsWith('/api/data/')){privateWrites++;return route.fulfill({status:403,json:{error:'Private access denied'}})}
 else if(path.startsWith('/api/forum/')){
  const action=path.split('/').pop(),input=forumSchemas[action].parse(route.request().postDataJSON())
  if(action==='brand-context')data={count:posts.filter(p=>p.category==='pricing'&&norm(p.brand_name)===norm(input.brand)).length}
  if(action==='list')data=posts.filter(p=>(!input.category||p.category===input.category)&&(!input.brand||(input.brand_exact?norm(p.brand_name)===norm(input.brand):norm(p.brand_name)?.includes(norm(input.brand)))))
  if(action==='create'){if(failPublish){failPublish=false;return route.fulfill({status:503,json:{error:'Retry fixture'}})}published.push(input);posts.push({...input,author_id:id,nickname:profile.nickname,created_at:new Date().toISOString()})}
 }
 await route.fulfill({json:data})
 });return page}
const page=await member(owner),other=await member(otherId)
const button=(key)=>page.getByRole('button',{name:t(key),exact:true}),context=()=>page.getByRole('complementary',{name:'Community context',exact:true})
try{
 await page.goto(base+'/offers/'+offerId);await context().getByText('3 creator discussions mention Luma Hydration.',{exact:true}).waitFor();await context().getByRole('link',{name:/View related discussions/}).click();await page.getByRole('heading',{name:'Existing discussion 0'}).waitFor();assert.equal(await page.getByLabel('Search brands',{exact:true}).inputValue(),'Luma Hydration');assert.equal(await page.locator('.forum-post').count(),3)
 await page.goto(base+'/offers/'+offerId);await context().getByRole('button',{name:/Ask the community/}).click();await page.getByLabel('Post title',{exact:true}).waitFor();assert.equal(await page.locator('.share-field').count(),0);assert.equal(await page.getByLabel('Your post',{exact:true}).inputValue(),'');
 await page.goto(base+'/offers/'+offerId);await button('向社群分享合作經驗').click();await page.getByRole('heading',{name:'Choose offer terms to share'}).waitFor();assert.equal(await page.getByLabel(t('貼文分類'),{exact:true}).inputValue(),'pricing');assert.equal(await page.getByLabel('Brand name (optional)',{exact:true}).inputValue(),'Luma Hydration')
 assert.equal(await page.getByLabel('Post title',{exact:true}).inputValue(),'');assert.equal(await page.getByLabel('Your post',{exact:true}).inputValue(),'');assert.equal(await page.locator('.share-review input[type=checkbox]:checked').count(),0);assert.equal(published.length,0)
 const content=await page.locator('body').innerText();for(const secret of ['SECRET','private@example.test','5551234567',offerId,contactId])assert.equal(content.includes(secret),false)
 assert.equal(new URL(page.url()).search.includes(offerId),false)
 // Preview reacts to each explicit selection; amount/currency never imply one another.
 await page.getByRole('checkbox',{name:'Share '+t('提案金額'),exact:true}).check();
 await page.getByRole('checkbox',{name:'Share '+t('幣別'),exact:true}).check();
 await page.locator('.public-preview').getByText('$1,250 USD',{exact:true}).waitFor();
 await page.getByRole('checkbox',{name:'Share '+t('幣別'),exact:true}).uncheck();
 assert.equal((await page.locator('.public-preview').innerText()).includes('USD'),false);
 await page.getByRole('checkbox',{name:'Share '+t('提案金額'),exact:true}).uncheck();
 assert.equal((await page.locator('.public-preview').innerText()).includes('1250'),false);
 await page.getByLabel('Platform',{exact:true}).fill('TikTok');await page.getByRole('checkbox',{name:'Share Platform',exact:true}).check()
 await page.getByRole('checkbox',{name:'Share '+t('授權期限'),exact:true}).check();await page.getByLabel(t('授權期限'),{exact:true}).fill('')
 await page.getByLabel('Post title',{exact:true}).fill('My reviewed experience');await page.getByLabel('Your post',{exact:true}).fill('I clarified the scope before agreeing.')
 const composer=page.locator('form').filter({has:page.getByLabel('Post title',{exact:true})});await composer.getByText(t('交流角色（輔助資訊）'),{exact:true}).click();await composer.getByRole('checkbox',{name:/UGC/}).check()
 await mkdir('z/deal-community',{recursive:true});for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);if(width===390)await page.screenshot({path:'z/deal-community/review-mobile.png',fullPage:true})};await page.screenshot({path:'z/deal-community/review.png',fullPage:true})
 await button('保存貼文').click();await page.getByRole('alert').filter({hasText:'Retry fixture'}).waitFor();assert.equal(await page.getByLabel('Platform',{exact:true}).inputValue(),'TikTok');await button('保存貼文').click();await page.getByRole('heading',{name:'My reviewed experience',exact:true}).waitFor()
 assert.deepEqual(published[0].creator_roles,['UGC']);assert.equal(published[0].content,'I clarified the scope before agreeing.\n\nPlatform: TikTok');assert.equal(published[0].category,'pricing');assert.equal(JSON.stringify(deals),original);assert.equal(privateWrites,0)
 await other.goto(base+'/community?category=pricing&brand=Luma%20Hydration&brand_exact=1');await other.getByRole('heading',{name:'My reviewed experience'}).waitFor();const publicText=await other.locator('body').innerText();for(const secret of ['SECRET','private@example.test','5551234567','1250',offerId,contactId])assert.equal(publicText.includes(secret),false)
 await other.goto(base+'/offers/'+offerId);await other.getByRole('heading',{name:t('案件詳情'),level:1,exact:true}).waitFor();assert.equal((await other.locator('body').innerText()).includes('SECRET'),false);assert.equal((await other.locator('body').innerText()).includes('Private offer'),false)
 await page.goto(base+'/offers/'+secondId);await context().getByText('No creator discussions about this brand yet.',{exact:true}).waitFor();await context().getByRole('button',{name:/Ask the community/}).click();await page.getByLabel('Post title',{exact:true}).waitFor();assert.equal(await page.getByLabel('Brand name (optional)',{exact:true}).inputValue(),'Brand B');assert.equal(await page.locator('.share-field').count(),0);assert.equal(await page.getByLabel('Your post',{exact:true}).inputValue(),'');assert.equal(await page.getByLabel('Post title',{exact:true}).inputValue(),'');await button('取消').click();assert.equal(published.length,1)
 // Temporary share state cannot survive refresh or become an automatic publish.
 await page.goto(base+'/offers/'+offerId);await button('向社群分享合作經驗').click();await page.locator('.share-review').waitFor();await page.reload();await page.getByLabel('Post title',{exact:true}).waitFor();assert.equal(await page.locator('.share-review').count(),0);assert.equal(await page.getByLabel('Brand name (optional)',{exact:true}).inputValue(),'');assert.equal(published.length,1)
 await page.goto(base+'/offers/'+offerId);await context().getByText('4 creator discussions mention Luma Hydration.',{exact:true}).waitFor()
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)}
 await context().screenshot({path:'z/deal-community/context.png'});assert.deepEqual(errors,[])
 console.log('PASS A–D: exact context/filter, zero-state brand-only ask, explicit edited/selected share, retry/cancel, no auto-publish, refresh clearing, other-member public-only UI, original offer unchanged, responsive context. Mock API only.')
}finally{await browser.close()}
