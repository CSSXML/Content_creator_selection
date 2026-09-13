import {z} from 'zod'
const placeholders=text=>[...text.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort().join(',')
const terms=z.custom(v=>v&&typeof v==='object'&&!Array.isArray(v)&&!Object.keys(v).some(k=>['__proto__','constructor','prototype'].includes(k))).pipe(z.record(z.string().min(1).max(10000),z.string().max(10000))).refine(v=>Object.keys(v).length<=3000)
export const translationCatalog=z.object({version:z.literal(1),locales:z.object({'zh-TW':terms,en:terms}).strict()}).strict().superRefine((v,ctx)=>{
 const keys=Object.keys(v.locales['zh-TW'])
 if(keys.length!==Object.keys(v.locales.en).length||keys.some(k=>!Object.hasOwn(v.locales.en,k)))ctx.addIssue({code:'custom',message:'中英文必須有相同的詞語鍵值。'})
 for(const key of keys)for(const locale of ['zh-TW','en'])if(Object.hasOwn(v.locales[locale],key)&&placeholders(key)!==placeholders(v.locales[locale][key]))ctx.addIssue({code:'custom',message:`詞語的參數標記必須保留：${key}`})
})
export const translationUpdate=z.object({revision:z.number().int().min(0),catalog:translationCatalog}).strict()
export const emptyCatalog=()=>({version:1,locales:{'zh-TW':{},en:{}}})
export function mergeCatalog(base,overrides){return {version:1,locales:Object.fromEntries(['zh-TW','en'].map(locale=>[locale,{...base.locales[locale],...overrides.locales[locale]}]))}}
export function createTranslator(catalog,locale){
 const entries=catalog.locales[locale]||catalog.locales['zh-TW']
 const patterns=Object.keys(entries).filter(k=>/\{\d+\}/.test(k)).map(key=>({tokens:key.match(/\{\d+\}/g),value:entries[key],segments:key.split(/\{\d+\}/)}))
 return value=>{
  if(typeof value!=='string')return value
  if(Object.hasOwn(entries,value))return entries[value]||catalog.locales['zh-TW'][value]||value
  // Match trusted sentence templates without regex backtracking or translating user arguments.
  for(const p of patterns){if(!value.startsWith(p.segments[0]))continue;let cursor=p.segments[0].length,matched=true;const args={}
   for(let i=0;i<p.tokens.length;i++){const next=p.segments[i+1],end=next?value.indexOf(next,cursor):i===p.tokens.length-1?value.length:cursor;if(end<0){matched=false;break}args[p.tokens[i]]=value.slice(cursor,end);cursor=end+next.length}
   if(matched&&cursor===value.length)return p.value.replace(/\{\d+\}/g,token=>args[token])
  }
  return value
 }
}
