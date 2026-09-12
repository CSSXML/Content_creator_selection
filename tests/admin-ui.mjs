import { mkdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import {defaultWeights,defaultBands} from '../shared/scoring.js'
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL || 'msedge'});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message))
const profile={id:'00000000-0000-4000-8000-000000000000',nickname:'管理員',role:'admin',env_admin:true};let weights={...defaultWeights};let reads=0;let members=[];let saves=0;let stateReads=0;let settingsFailure=false
await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;const method=route.request().method();let data={ok:true}
if(path==='/api/admin/database/status')return route.fulfill({status:503,json:{error:'模擬資料庫診斷失敗'}})
if(path==='/api/me')data=profile
if(path==='/api/state'){stateReads++;return route.fulfill({status:503,json:{error:'評分資料無法載入'}})}
if(path==='/api/admin/score-weights'&&method==='GET'){if(settingsFailure)return route.fulfill({status:503,json:{error:'評分資料無法載入'}});data={system_weights:weights,system_rules:{value_bands:defaultBands,risk_check_items:[]}}}
if(path==='/api/admin/members'&&method==='GET'){reads++;data={members,jobs:[],requests:[]}}
if(path==='/api/admin/members'&&method==='POST'){members.push({...route.request().postDataJSON(),id:'10000000-0000-4000-8000-000000000001',is_active:true});data={mail:{status:'sent'}}}
if(path==='/api/admin/score-weights'&&method==='PUT'){weights=route.request().postDataJSON();saves++}
if(path.startsWith('/api/admin/members/')&&method==='PATCH')members[0].is_active=route.request().postDataJSON().is_active
await route.fulfill({json:data})})
try {
await page.goto('http://127.0.0.1:5173/login');await page.getByRole('link',{name:'管理者登入',exact:true}).click();await page.getByLabel('管理者帳號',{exact:true}).fill('operator');await page.getByLabel('密碼',{exact:true}).fill('fixture-password');await page.getByRole('button',{name:'登入工作空間 →',exact:true}).click();await page.waitForURL('**/admin/database');await page.getByRole('link',{name:'會員管理',exact:true}).click();await page.getByText('尚無會員，請新增第一位會員。').waitFor();reads=0;
await page.goto('http://127.0.0.1:5173/admin/score-weights');await page.getByRole('heading',{name:'系統預設權重'}).waitFor()
await page.getByRole('link',{name:'會員管理',exact:true}).click();await page.getByText('尚無會員，請新增第一位會員。').waitFor();if(reads!==1)throw Error('No member load after navigation')
await page.getByRole('button',{name:'＋ 新增會員'}).click();await page.getByRole('dialog').waitFor();await page.getByLabel('帳號',{exact:true}).fill('new_member');await page.getByLabel('Email',{exact:true}).fill('new@example.test');await page.getByLabel('暱稱',{exact:true}).fill('測試會員');await page.getByRole('button',{name:'建立並寄送歡迎信'}).click();await page.getByRole('cell',{name:'測試會員',exact:true}).waitFor();await page.waitForURL('**/admin/members');await page.getByRole('button',{name:'停用',exact:true}).click();await page.getByRole('button',{name:'啟用',exact:true}).waitFor()
await page.getByRole('link',{name:'系統評分設定',exact:true}).click();await page.locator('.weights input').first().fill('45');await page.getByRole('button',{name:'儲存系統權重'}).click();await page.getByText('系統權重已更新。',{exact:true}).waitFor();if(saves!==1)throw Error('Weights not persisted')
for(const input of await page.locator('.weights input').all())await input.fill('0');await page.getByRole('button',{name:'儲存系統權重'}).click();await page.getByRole('alert').filter({hasText:'至少一項權重大於 0'}).waitFor();if(saves!==1)throw Error('Invalid weights submitted')
await page.goto('http://127.0.0.1:5173/admin/members/new');await page.getByRole('dialog').waitFor();await page.getByRole('button',{name:'關閉',exact:true}).click();await page.waitForURL('**/admin/members');settingsFailure=true;await page.getByRole('link',{name:'系統評分設定',exact:true}).click();await page.getByRole('button',{name:'重新載入',exact:true}).waitFor();await page.getByRole('link',{name:'會員管理',exact:true}).click();await page.getByRole('cell',{name:'測試會員',exact:true}).waitFor();await page.reload();await page.getByRole('cell',{name:'測試會員',exact:true}).waitFor();await mkdir('z/admin-check',{recursive:true});await page.screenshot({path:'z/admin-check/members-desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});await page.screenshot({path:'z/admin-check/members-mobile.png',fullPage:true});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Mobile page overflows');profile.env_admin=false;await page.reload();await page.getByRole('cell',{name:'測試會員',exact:true}).waitFor();if(stateReads)throw Error('Admin routes depend on workspace state');if(errors.length)throw Error(errors.join('\n'));console.log('Admin browser checks passed: navigation, creation, activation, weights, validation, direct new route')
}finally{await browser.close()}


