<script setup>
import {useRouter} from 'vue-router'
import {run,refresh} from '../store.js'
const router=useRouter()
async function retry(){await run(async()=>{await refresh();router.push('/dashboard')})}
</script>
<template><div class="page"><section class="panel"><h1>資料服務暫時無法使用</h1><p>登入身分已驗證，但資料尚未載入。請管理者至「Supabase 狀態」檢查環境與資料庫增補。</p><button class="button" @click="retry">重新載入</button></section></div></template>
