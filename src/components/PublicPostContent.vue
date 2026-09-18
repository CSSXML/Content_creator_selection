<script setup>
import {computed} from 'vue'
import {t} from '../localization.js'
import catalog from '../../mutilang.json'
import {shareFields,sharedPostContent} from '../community-share.js'
const props=defineProps({content:{type:String,default:''}})
const labels=computed(()=>new Map([...shareFields,['compensation','報酬'],['paid_authorization','付費廣告授權']].flatMap(([key,label])=>[label,t(label),catalog.locales.en[label]].filter(Boolean).map(text=>[text,{key,label}]))))
function parse(text){
 const match=text.match(/^([^:\n：]{1,60})[:：] (.+)$/s)
 return match&&labels.value.has(match[1])?{...labels.value.get(match[1]),label:match[1],value:match[2]}:{text}
}
const blocks=computed(()=>{
 const raw=props.content.split(/\n\n+/).filter(Boolean).map(parse),result=[]
 for(let index=0;index<raw.length;index++){
  const block=raw[index],next=raw[index+1]
  // Legacy public text can be polished using only what is already public.
  if(block.key==='proposed_amount'&&next?.key==='proposed_currency'){
   result.push(...sharedPostContent('',[block,next].map(f=>({...f,selected:true})),t).split(/\n\n+/).map(parse));index++
  }else if(block.key==='license_duration'){
   result.push(...sharedPostContent('',[{...block,selected:true}],t).split(/\n\n+/).map(parse))
  }else result.push(block)
 }
 return result
})
</script>
<template><div class="public-post-content"><template v-for="(block,index) in blocks" :key="index"><dl v-if="block.label" class="public-term"><dt>{{block.label}}</dt><dd>{{block.value}}</dd></dl><p v-else class="forum-text">{{block.text}}</p></template></div></template>
<style scoped>
.public-post-content{overflow-wrap:anywhere;min-width:0}.public-term{margin:12px 0;padding:10px 14px;border-left:2px solid var(--line);break-inside:avoid}.public-term dt{font-size:12px;color:var(--muted);margin-bottom:5px}.public-term dd{margin:0;white-space:pre-wrap;line-height:1.6}.forum-text{white-space:pre-wrap;line-height:1.8}
</style>
