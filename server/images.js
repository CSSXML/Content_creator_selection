import { check, HttpError } from './core.js'
export function imageType(bytes) {
  if(bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff) return 'image/jpeg'
  if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)) return 'image/png'
  if(new TextDecoder().decode(bytes.slice(0,4))==='RIFF' && new TextDecoder().decode(bytes.slice(8,12))==='WEBP') return 'image/webp'
  return null
}
async function fileBody(req) {
  const reader=req.body?.getReader(); if(!reader) throw new HttpError(400,'請選擇照片。')
  let size=0, chunks=[]
  while(true) { const {done,value}=await reader.read(); if(done) break; size+=value.length; if(size>2000000) { await reader.cancel(); throw new HttpError(413,'照片上限為 2,000,000 bytes。') } chunks.push(value) }
  const bytes=new Uint8Array(size); let at=0; for(const x of chunks) { bytes.set(x,at);at+=x.length }
  const mime=imageType(bytes)
  if(!mime || req.headers.get('content-type')!==mime) throw new HttpError(415,'僅支援內容與格式相符的 JPEG、PNG、WebP。')
  return {bytes,mime,size}
}
async function signed(admin,bucket,row) {
  if(row.status!=='ready') return {...row,url:null}
  const data=check(await admin.storage.from(bucket).createSignedUrl(row.storage_path,60))
  return {...row,url:data.signedUrl}
}
export async function imagesRoute(req,db,profile,dealId,imageId) {
  const avatar=!dealId, table=avatar?'member_avatars':'deal_photos', bucket=avatar?'pic':'photo'
  if(dealId) check(await db.user.from('deals').select('id').eq('id',dealId).eq('owner_id',profile.id).single())
  if(req.method==='GET') {
    let q=db.admin.from(table).select('*').eq('owner_id',profile.id)
    if(dealId) q=q.eq('deal_id',dealId)
    else q=q.eq('id',profile.current_avatar_id || '00000000-0000-0000-0000-000000000000')
    return await Promise.all(check(await q).map(row=>signed(db.admin,bucket,row)))
  }
  if(req.method==='POST') {
    const {bytes,mime,size}=await fileBody(req), id=crypto.randomUUID()
    const path=avatar?`${profile.id}/${id}`:`${profile.id}/${dealId}/${id}`
    const row=avatar?check(await db.admin.from(table).insert({id,owner_id:profile.id,storage_path:path,byte_size:size,mime_type:mime}).select().single()):check(await db.admin.rpc('reserve_photo',{p_owner:profile.id,p_deal:dealId,p_id:id,p_size:size,p_mime:mime}))
    const result=await db.admin.storage.from(bucket).upload(path,bytes,{contentType:mime,upsert:false})
    if(result.error) {
      const cleanup=await db.admin.storage.from(bucket).remove([path])
      if(!cleanup.error) check(await db.admin.from(table).delete().eq('id',id).eq('owner_id',profile.id))
      throw new HttpError(503,'上傳失敗。若照片仍顯示待完成，可刪除後重新上傳。')
    }
    check(await db.admin.from(table).update({status:'ready'}).eq('id',id).eq('owner_id',profile.id))
    if(avatar) {
      let update=db.admin.from('profiles').update({current_avatar_id:id}).eq('id',profile.id)
      update=profile.current_avatar_id?update.eq('current_avatar_id',profile.current_avatar_id):update.is('current_avatar_id',null)
      const changed=check(await update.select('id'))
      if(!changed.length) { await db.admin.storage.from(bucket).remove([path]); await db.admin.from(table).delete().eq('id',id).eq('owner_id',profile.id); throw new HttpError(409,'頭像已於其他視窗更新，請重新整理。') }
      if(profile.current_avatar_id) {
        const old=check(await db.admin.from(table).select('*').eq('id',profile.current_avatar_id).eq('owner_id',profile.id).maybeSingle())
        if(old) { const r=await db.admin.storage.from(bucket).remove([old.storage_path]); if(!r.error) check(await db.admin.from(table).delete().eq('id',old.id).eq('owner_id',profile.id)) }
      }
    }
    return signed(db.admin,bucket,{...row,status:'ready'})
  }
  if(req.method==='DELETE') {
    const id=avatar?profile.current_avatar_id:imageId
    if(!id) throw new HttpError(404,'找不到照片。')
    let q=db.admin.from(table).select('*').eq('id',id).eq('owner_id',profile.id)
    if(dealId) q=q.eq('deal_id',dealId)
    const row=check(await q.single())
    check(await db.admin.storage.from(bucket).remove([row.storage_path]))
    check(await db.admin.from(table).delete().eq('id',id).eq('owner_id',profile.id))
    return {ok:true}
  }
  throw new HttpError(405,'不支援此操作。')
}
