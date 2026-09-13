import {it,expect,vi} from 'vitest'
import defaults from '../mutilang.json'
import {translationCatalog,translationUpdate,createTranslator,mergeCatalog,emptyCatalog} from '../shared/translations.js'
import {adminTranslations} from '../server/translations.js'
it('validates the shipped Chinese/English dictionary and translates core member/admin labels',()=>{
 expect(translationCatalog.safeParse(defaults).success).toBe(true)
 const en=createTranslator(defaults,'en'),zh=createTranslator(defaults,'zh-TW')
 expect(en('會員管理')).toBe('Member management');expect(en('個人設定')).toBe('Profile settings');expect(en('總覽')).toBe('Overview');expect(en('語系管理')).toBe('Language management');expect(zh('新增邀約')).toBe('新增邀約')
 expect(en('會員輸入的原文')).toBe('會員輸入的原文');expect(en(123)).toBe(123)
})
it('translates system templates without rewriting captured user content',()=>{
 const en=createTranslator(defaults,'en');expect(en('每位會員最多新增兩項，目前已有 2 項。')).toBe('Up to two categories per member. You currently have 2.')
 expect(en('與 新增邀約 的留言')).toBe('Messages with 新增邀約')
})
it('merges saved terms with static defaults and safely falls back',()=>{
 const overrides={version:1,locales:{'zh-TW':{'總覽':'我的總覽'},en:{'總覽':'My overview'}}},merged=mergeCatalog(defaults,overrides)
 expect(createTranslator(merged,'en')('总览')).toBe('总览');expect(createTranslator(merged,'en')('總覽')).toBe('My overview');expect(createTranslator(merged,'zh-TW')('總覽')).toBe('我的總覽');expect(createTranslator(merged,'en')('會員管理')).toBe('Member management')
})
it('rejects invalid imports, mismatched placeholders and prototype keys',()=>{
 const invalid=[{}, {version:1,locales:{'zh-TW':{x:'詞語'},en:{}}},{version:1,locales:{'zh-TW':{'共 {0} 項':'共 {0} 項'},en:{'共 {0} 項':'Total'}}},JSON.parse('{"version":1,"locales":{"zh-TW":{"__proto__":"x"},"en":{"__proto__":"x"}}}')]
 for(const value of invalid)expect(translationCatalog.safeParse(value).success).toBe(false)
 expect(translationUpdate.safeParse({revision:0,catalog:emptyCatalog(),owner:'fake'}).success).toBe(false)
})
it('denies member writes and allows administrator updates with a revision',async()=>{
 const rpc=vi.fn(async()=>({data:{revision:2,catalog:emptyCatalog()},error:null})),db={admin:{rpc}}
 const request=()=>new Request('https://counter.test/api/admin/translations',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:1,catalog:emptyCatalog()})})
 await expect(adminTranslations(request(),db,{role:'member'})).rejects.toMatchObject({status:403});expect(rpc).not.toHaveBeenCalled()
 const result=await adminTranslations(request(),db,{id:'10000000-0000-4000-8000-000000000001',role:'admin'});expect(result.revision).toBe(2);expect(rpc.mock.calls[0][1].p_revision).toBe(1)
 rpc.mockResolvedValue({data:null,error:null});await expect(adminTranslations(request(),db,{role:'admin',env_admin:true,nickname:'operator'})).rejects.toMatchObject({status:409})
})
