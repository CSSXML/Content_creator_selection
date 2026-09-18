<script setup>
import {t as _t} from '../localization.js'
defineProps({fields:Array,model:Object})
function parseTags(e,model,key){model[key]=[...new Set(e.target.value.split(/[,，、\n]/).map(x=>x.trim()).filter(Boolean))]}
</script>
<template><div class="form-grid"><label v-for="f in fields" :key="f.key" :data-offer-field="f.key" :class="{wide:f.type==='textarea'||f.wide}"><span>{{_t(f.label)}} <em v-if="f.required">*</em></span>
 <textarea v-if="f.type==='textarea'" v-model="model[f.key]" :required="f.required" :placeholder="_t(f.placeholder || &quot;待確認，可稍後補充&quot;)" rows="4"></textarea>
 <select v-else-if="f.type==='select'" v-model="model[f.key]" :required="f.required"><option :value="null">{{_t("待確認／未設定")}}</option><option v-for="o in f.options" :key="o.value" :value="o.value">{{_t(o.label)}}</option></select>
 <input v-else-if="f.type==='tags'" :value="(model[f.key]||[]).join('、')" @change="parseTags($event,model,f.key)" :placeholder="_t(f.placeholder || &quot;以逗號分隔，例如：配合度高、議價空間大&quot;)">
 <input v-else-if="f.type==='number'" v-model.number="model[f.key]" type="number" min="0" :max="f.max" :step="f.step || 'any'" :required="f.required">
 <input v-else v-model="model[f.key]" :type="f.type || 'text'" :required="f.required" :placeholder="_t(f.placeholder)" :maxlength="f.maxlength || 10000">
 <small v-if="f.hint">{{_t(f.hint)}}</small>
 </label></div></template>
