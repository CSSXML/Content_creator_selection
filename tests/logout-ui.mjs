import assert from 'node:assert/strict'
import {chromium} from '@playwright/test'
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
 for(const role of ['member','admin','env_admin']){
  const page=await browser.newPage({viewport:{width:390,height:844}})
  let authenticated=true,logouts=0
  await page.route('**/api/**',async route=>{
   const path=new URL(route.request().url()).pathname
   if(path==='/api/me')return route.fulfill({status:authenticated?200:401,json:authenticated?{id:'fixture',nickname:'Fixture',role:role==='member'?'member':'admin',env_admin:role==='env_admin'}:{error:'Not signed in'}})
   if(path==='/api/auth/logout'){authenticated=false;logouts++}
   await route.fulfill({json:path.endsWith('/list')?[]:{ok:true}})
  })
  await page.goto('http://127.0.0.1:5173/'+(role==='member'?'community':'admin/database'))
  const logout=page.getByRole('button',{name:'登出',exact:true})
  await logout.waitFor();assert.equal(await logout.isVisible(),true)
  await logout.click();await page.waitForURL('**/'+(role==='env_admin'?'login2':'login'))
  assert.equal(logouts,1);assert.equal(await page.getByRole('button',{name:'登出',exact:true}).count(),0)
  await page.goto('http://127.0.0.1:5173/community');await page.waitForURL('**/login')
  await page.close()
 }
 const page=await browser.newPage()
 await page.route('**/api/**',route=>route.fulfill({json:{}}))
 await page.goto('http://127.0.0.1:5173/')
 assert.equal(await page.locator('a[href="/login2"],a[href="/admin-login"]').count(),0)
 await page.goto('http://127.0.0.1:5173/login2')
 await page.getByRole('heading',{name:'管理者登入',exact:true}).waitFor()
 await page.getByLabel('管理者帳號').waitFor()
 console.log('PASS: member/admin/environment-admin visible logout, server logout, protected-route rejection, no homepage admin link, /login2 administrator form.')
}finally{await browser.close()}
