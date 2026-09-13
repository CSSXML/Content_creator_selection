import {adminOnly,body,check,HttpError} from './core.js'
import {translationUpdate,emptyCatalog} from '../shared/translations.js'
export async function readTranslations(db){const result=await db.admin.from('site_translations').select('revision,catalog').eq('id',1).maybeSingle();return check(result)||{revision:0,catalog:emptyCatalog()}}
export async function adminTranslations(req,db,profile){
 adminOnly(profile)
 if(req.method==='GET')return readTranslations(db)
 if(req.method!=='PUT')throw new HttpError(405,'不支援此操作。')
 const input=translationUpdate.parse(await body(req,2000000))
 const row=check(await db.admin.rpc('save_site_translations',{p_revision:input.revision,p_catalog:input.catalog,p_actor:profile.env_admin?null:profile.id,p_environment:profile.env_admin?profile.nickname:null}))
 if(!row)throw new HttpError(409,'語系已被其他管理者修改，請重新載入後再儲存。')
 return row
}
