<script setup>
import {computed} from 'vue'
import {labels} from '../../shared/scoring.js'
const props=defineProps({model:Object})
const total=computed(()=>Object.keys(labels).reduce((n,k)=>n+Number(props.model[k+'_weight']||0),0))
</script>
<template><div class="weights"><label v-for="(label,key) in labels"><span>{{label}}</span><input type="number" v-model.number="model[key+'_weight']" min="0" max="10000" step="1" required><span>%</span><small>生效 {{total?(model[key+'_weight']/total*100).toFixed(1):'0'}}%</small></label><p :class="['weight-total',{warning:total!==100}]">目前合計 {{total}}%{{total!==100?' · 建議調整至 100%；系統會自動正規化。':''}}</p></div></template>
