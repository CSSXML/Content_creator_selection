import assert from 'node:assert/strict'
import {chromium} from '@playwright/test'
import {defaultWeights,defaultBands} from '../shared/scoring.js'
const browser=await chromium.launch({headless:true,channel:'msedge'}),page=await browser.newPage(),errors=[]
const profile={id:'10000000-0000-4000-8000-000000000001',nickname:'Creator',role:'member',is_active:true}
const data={profile,note_categories:[],sponsors:[],deals:[],deal_outcomes:[],deal_decisions:[],base_price_rules:[],decision_references:[],offer_versions:[],deal_status_history:[],context:null,preferences:null,personal_weights:null,system_weights:defaultWeights,system_rules:{value_bands:defaultBands,risk_check_items:[]}}
page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept())
await page.route('**/api/**',async route=>{
 const req=route.request(),path=new URL(req.url()).pathname,method=req.method();let result={ok:true}
 if(path==='/api/me')result=profile;else if(path==='/api/state')result=data
 else if(path.startsWith('/api/data/note_categories')){
  if(method==='POST'){assert.ok(data.note_categories.length<2);data.note_categories.push({id:crypto.randomUUID(),owner_id:profile.id,...req.postDataJSON()})}
  else if(method==='PUT')Object.assign(data.note_categories.find(c=>c.id===path.split('/').at(-1)),req.postDataJSON())
  else if(method==='DELETE')data.note_categories=data.note_categories.filter(c=>c.id!==path.split('/').at(-1))
 }
 await route.fulfill({json:result})
})
try{
 await page.goto('http://127.0.0.1:5173/settings/note-categories')
 await page.getByText('你想要新增的評分類別',{exact:true}).waitFor()
 for(const name of ['溝通效率','付款配合']){await page.getByLabel('分類名稱',{exact:false}).fill(name);await page.getByRole('button',{name:'新增分類',exact:true}).click();await page.locator('.record-row').filter({hasText:name}).waitFor()}
 assert.equal(await page.getByRole('button',{name:'新增分類',exact:true}).isDisabled(),true)
 await page.reload();assert.equal(await page.locator('.record-row').count(),2)
 await page.locator('.record-row').filter({hasText:'溝通效率'}).getByRole('button',{name:'編輯'}).click();await page.getByLabel('分類名稱',{exact:false}).fill('溝通品質');await page.getByRole('button',{name:'更新分類',exact:true}).click();await page.locator('.record-row').filter({hasText:'溝通品質'}).waitFor()
 await page.locator('.record-row').filter({hasText:'付款配合'}).getByRole('button',{name:'刪除'}).click();await page.locator('.record-row').filter({hasText:'付款配合'}).waitFor({state:'detached'})
 assert.equal(await page.getByRole('button',{name:'新增分類',exact:true}).isEnabled(),true)
 assert.deepEqual(errors,[]);console.log('PASS: persisted categories, two-item UI cap, edit at cap, delete frees a slot and existing hint.')
}finally{await browser.close()}
