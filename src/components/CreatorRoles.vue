<script setup>
import {creatorRoles,roleNotice,roleContextNotice} from '../../shared/creator-roles.js'
import {t} from '../localization.js'
const props=defineProps({modelValue:{type:Array,default:()=>[]},disabled:Boolean})
const emit=defineEmits(['update:modelValue'])
function toggle(key,checked){emit('update:modelValue',checked?[...new Set([...props.modelValue,key])]:props.modelValue.filter(v=>v!==key))}
</script>
<template><fieldset class="creator-role-picker" :disabled="disabled"><legend>{{t('本次交流角色（選填，可複選）')}}</legend><p class="review-help">{{t(roleNotice)}}</p><label v-for="role in creatorRoles" :key="role.key" class="role-choice"><input type="checkbox" :value="role.key" :checked="modelValue.includes(role.key)" @change="toggle(role.key,$event.target.checked)"><span><strong>{{t(role.label)}}</strong><small>{{t(role.criterion)}}</small></span></label><small class="review-help">{{t(roleContextNotice)}}</small></fieldset></template>
<style scoped>
.creator-role-picker{margin:18px 0!important;padding:16px!important;border:1px solid #d8dfd1!important;border-radius:12px;min-width:0}.creator-role-picker legend{padding:0 6px;font-weight:600}.role-choice{display:flex;align-items:flex-start;gap:10px;margin:12px 0;cursor:pointer}.role-choice input{width:18px;min-width:18px;height:18px;margin:4px 0}.role-choice small{display:block;margin-top:4px;line-height:1.6;color:#64705d}
</style>
