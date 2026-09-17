<script setup>
import {creatorRoles} from '../../shared/creator-roles.js'
import {t} from '../localization.js'
defineProps({roles:{type:Array,default:()=>[]}})
</script>
<template><div class="creator-role-badges" :aria-label="t('作者本次交流角色')"><span v-for="role in creatorRoles.filter(r=>roles.includes(r.key))" :key="role.key" class="role-badge" :title="t(role.criterion)">{{role.key}}</span><small>{{t(roles.length?'本次角色・本人自述':'角色未標示')}}</small></div></template>
<style scoped>
.creator-role-badges{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:8px 0}.role-badge{border:1px solid #bbcbb3;color:#294b35;background:#eff4e8;border-radius:6px;padding:2px 8px;font-size:12px;font-weight:600}.creator-role-badges small{color:#63705e}
</style>
