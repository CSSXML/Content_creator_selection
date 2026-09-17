import assert from 'node:assert/strict'
import {forumSchemas} from '../server/forum.js'
import {chromium} from '@playwright/test'
import {mkdir} from 'node:fs/promises'
import {scoreDeals,defaultWeights,defaultBands} from '../shared/scoring.js'
import {resources,decisionInput,settings} from '../shared/validation.js'
const owner='00000000-0000-4000-8000-000000000001',sponsor='10000000-0000-4000-8000-000000000001',old='20000000-0000-4000-8000-000000000001',current='20000000-0000-4000-8000-000000000002'
const data={profile:{id:owner,nickname:'測試創作者',role:'member',is_active:true},sponsors:[{id:sponsor,name:'日常選物',tags:['美妝']}],deals:[{id:old,sponsor_id:sponsor,owner_id:owner,status:'collaborated',collab_date:'2026-09-01',created_at:'2026-09-01T00:00:00Z',product_name:'過往美妝合作',content_format:'Reel',platform:'Instagram',quantity:1,final_amount:8000,final_currency:'TWD',license_duration:'30 天',revision_limit:1,category_tags:['美妝'],expected_benefit:'建立女性受眾案例',risk_flags:[]},{id:current,sponsor_id:sponsor,owner_id:owner,status:'negotiating',created_at:'2026-09-11T00:00:00Z',product_name:'本次美妝邀約',content_format:'Reel',platform:'Instagram',quantity:2,proposed_amount:9000,proposed_currency:'TWD',license_duration:'90 天',revision_limit:3,category_tags:['美妝'],risk_flags:[],payment_terms:'30天付款'}],deal_outcomes:[{id:'50000000-0000-4000-8000-000000000001',deal_id:old,publish_result:'觀察期間觸及 12000',actual_hours:4,benefit_status:'partial',reflection:'案例有幫助，工時比預期高',next_adjustment:'縮短授權期限',performance_metrics:[]}],deal_decisions:[{id:'30000000-0000-4000-8000-000000000001',deal_id:old,direction:'accept',reasoning:'累積案例',created_at:'2026-09-01T00:00:00Z'}],decision_references:[],offer_versions:[],deal_status_history:[],base_price_rules:[],note_categories:[],sponsor_notes:[],context:{current_audience:'目前男性受眾較多',target_audience:'希望吸引年輕女性',account_stage:'growth',goals:'增加相關合作'},preferences:null,personal_weights:null,system_weights:defaultWeights,system_rules:{value_bands:defaultBands,risk_check_items:[{key:'license',label:'永久授權',enabled:true,deduction:25}]}}
const event={id:'60000000-0000-4000-8000-000000000001',category:'event',title:'品牌創作日',event_name:'品牌創作日',content:'一起體驗與拍攝',brand_name:'品牌 A',event_date:'2026-10-01',location:'台北',event_url:'',author_id:owner,nickname:'主辦創作者'};const publicRows=[];const forumWrites=[]
const browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];let calls=0,decisionPosts=0,failDecision=true
page.on('pageerror',e=>errors.push(e.message));await mkdir('z/review-ui',{recursive:true})
await page.route('**/api/**',async route=>{calls++;const req=route.request(),path=new URL(req.url()).pathname;let response={ok:true};try{
 if(path==='/api/me')response=data.profile
 else if(path==='/api/state')response={...data,deals:scoreDeals(data.deals,{weights:defaultWeights,sponsors:data.sponsors,rules:data.base_price_rules,systemRules:data.system_rules})}
 else if(path.startsWith('/api/forum/')){const action=path.split('/').pop(),input=forumSchemas[action].parse(req.postDataJSON());if(action==='get')response=event;else if(action==='list')response=[event];else if(action==='comments')response=publicRows.filter(r=>(!input.kind||r.kind===input.kind)&&(!input.need||r.needs.includes(input.need)));else if(action==='comment'){forumWrites.push(input);publicRows.push({...input,author_id:owner,nickname:'創作者',created_at:new Date().toISOString()})}}
 else if(path.endsWith('/photos'))response=[]
 else if(path.startsWith('/api/data/')){const [,,,table,id]=path.split('/');let b=req.postDataJSON()
  if(table==='deal_decisions'){decisionPosts++;b=decisionInput.parse(b);if(failDecision){failDecision=false;return route.fulfill({status:503,json:{error:'測試：暫時無法保存'}})};response={...b,id:b.id,created_at:new Date().toISOString(),context_snapshot:{...data.context},rules_snapshot:{calculation_version:'review-v2',weights:defaultWeights}};data.deal_decisions.push(response);data.decision_references.push(...b.references.map(r=>({decision_id:b.id,reference_deal_id:r.deal_id,reason:r.reason})))
  }else{b=resources[table].parse(b);response={...b,id:id||crypto.randomUUID(),owner_id:owner,created_at:new Date().toISOString()};const index=data[table].findIndex(x=>x.id===id);if(index>=0)data[table][index]=response;else data[table].push(response)}
 }else if(path==='/api/settings/context')data.context=settings.context.parse(req.postDataJSON())
 await route.fulfill({json:response})
}catch(e){await route.fulfill({status:400,json:{error:e.message}})}})
try{
 await page.goto('http://127.0.0.1:5173/community/events/'+event.id)
 await page.getByRole('heading',{name:'品牌創作日',exact:true}).waitFor()
 await page.getByLabel('點子、需求或心得').fill('想拍一支活動幕後短片')
 await page.getByRole('button',{name:'分享到活動',exact:true}).click()
 await page.getByText('想拍一支活動幕後短片',{exact:true}).waitFor()
 await page.getByLabel('我要分享').selectOption('partner');await page.getByLabel('點子、需求或心得').fill('找一位夥伴互拍')
 await page.getByRole('checkbox',{name:'找互拍',exact:true}).check();await page.getByLabel('我能提供',{exact:true}).fill('運鏡與剪輯');await page.getByLabel('時間與集合安排',{exact:true}).fill('下午兩點入口')
 await page.getByRole('button',{name:'分享到活動',exact:true}).click();await page.getByText('找一位夥伴互拍',{exact:true}).waitFor()
 await page.getByLabel('找夥伴需求').selectOption('shoot');assert.equal(await page.locator('.event-contribution').count(),1)
 await page.getByText('連結既有私人案件',{exact:true}).click();await page.getByLabel('選擇我的案件').selectOption(current)
 await page.getByRole('link',{name:'前往確認連結並保存'}).click();await page.getByRole('heading',{name:'活動與我的參與目標'}).waitFor()
 await page.getByRole('checkbox',{name:'完成作品集',exact:true}).check();await page.getByRole('checkbox',{name:'互拍或共同創作',exact:true}).check();await page.getByLabel('我的創作計畫（私人）').fill('SECRET private shoot plan');await page.getByLabel('預計總投入時數',{exact:true}).fill('7')
 await page.getByRole('button',{name:'儲存並重新評分'}).click();await page.getByRole('status').filter({hasText:'案件已儲存'}).waitFor()
 assert.equal(data.deals.find(d=>d.id===current).event_post_id,event.id);assert.deepEqual(data.deals.find(d=>d.id===current).participation_goals,['portfolio','co_create']);assert.equal(data.deals.find(d=>d.id===current).proposed_amount,9000)
 await page.reload();assert.equal(await page.getByLabel('我的創作計畫（私人）').inputValue(),'SECRET private shoot plan')
 await page.getByRole('button',{name:'判斷與結果',exact:true}).click();await page.getByLabel('想拍的作品完成了嗎？',{exact:true}).selectOption('yes');await page.getByLabel('找到合適的互拍或共創夥伴了嗎？',{exact:true}).selectOption('yes');await page.getByLabel('相同條件下，還想參加嗎？',{exact:true}).selectOption('conditional');await page.getByLabel('留給下次的創作與合作提醒').fill('SECRET private reflection')
 await page.getByRole('button',{name:'保存結果',exact:true}).click();await page.getByRole('status').filter({hasText:'合作結果與回顧已保存'}).waitFor();assert.equal(data.deal_outcomes.find(o=>o.deal_id===current).creative_review.found_partner,'yes')
 await page.getByRole('link',{name:'前往活動另寫公開作品與心得'}).click();await page.getByRole('heading',{name:'品牌創作日',exact:true}).waitFor()
 assert.equal(await page.getByLabel('點子、需求或心得').inputValue(),'');assert.equal(await page.getByText('SECRET private reflection',{exact:true}).count(),0)
 await page.getByLabel('我要分享').selectOption('result');await page.getByLabel('點子、需求或心得').fill('完成幕後短片，下次想再一起拍');await page.getByLabel('作品連結（選填）').fill('https://example.test/portfolio');await page.getByRole('button',{name:'分享到活動',exact:true}).click();await page.getByRole('link',{name:'查看共同創作成果'}).waitFor()
 assert.ok(!JSON.stringify(forumWrites).includes('SECRET'));assert.ok(forumWrites.every(w=>!Object.hasOwn(w,'proposed_amount')&&!Object.hasOwn(w,'deal_id')))
 await mkdir('z/event-ui',{recursive:true});for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:950});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);if(width===390||width===1440)await page.screenshot({path:'z/event-ui/event-'+width+'.png',fullPage:true})}
 if(errors.length)throw Error(errors.join('\n'));console.log('PASS: event idea → partner → private case link/goals → private outcome → explicitly authored public result; persistence, no private auto-publication and responsive layout. Mock API only.')
}finally{await browser.close()}
