<script setup>
import {t as _t} from '../localization.js'
import {ref,onMounted} from 'vue'
import {store,api,save,run} from '../store.js'
const report=ref(null),review=ref(null),confirmed=ref(false),applying=ref(false),result=ref('')
async function inspect(){await run(async()=>{report.value=await api('/admin/database/status');confirmed.value=false})}
async function preview(){await run(async()=>{review.value=await api('/admin/database/migration')})}
async function apply(){
 if(!report.value?.migration.can_apply||!confirmed.value||applying.value)return
 applying.value=true;result.value=''
 await run(async()=>{
  const m=report.value.migration
  const data=await save('/admin/database/apply',{id:m.id,checksum:m.checksum,confirmed:true})
  result.value=data.message;store.data=null
 })
 applying.value=false;confirmed.value=false
 // Never automatically retry a write. Status polling is read-only, including after timeout.
 const executionError=store.error
 await inspect()
 if(executionError)store.error=executionError
}
onMounted(inspect)
const statusLabel={ok:'正常',error:'需處理',not_configured:'未設定'}
</script>
<template><div class="page"><p class="eyebrow">DATABASE HEALTH & MAINTENANCE</p>
<div class="page-heading"><div><h1>{{_t("Supabase 狀態與維護")}}</h1><p class="muted">{{_t("檢查連線與缺少項目，按需補齊資料庫結構。")}}</p></div><button class="button" @click="inspect" :disabled="store.loading||applying">{{store.loading?_t("檢查中…"):_t("重新檢查連線")}}</button></div>
<p v-if="result" class="alert success" role="status">{{_t(result)}}</p>
<p class="alert">{{_t("本版合作比較與決策紀錄需要手動執行")}} <strong>all2.sql</strong>{{_t("。請在 Supabase SQL Editor 開啟專案根目錄的完整檔案執行，再回來重新檢查。下方按鈕僅套用舊版執行環境增補，不會安裝本版功能。")}}</p>
<template v-if="report">
<section class="panel"><div class="section-heading"><div><h2>{{report.overall==='ok'?_t("已檢查項目正常"):_t("有項目需要處理")}}</h2><p class="muted">{{new Date(report.checked_at).toLocaleString()}} · {{report.elapsed_ms}} ms</p></div><span class="badge">{{_t("目標專案：{0}", [report.project_ref || _t("尚未辨識")])}}</span></div><p v-if="report.configuration_error" class="alert error">{{report.configuration_error}}</p><p class="muted">{{_t("檢查只讀取結構與 bucket 設定，不讀取其他會員的案件內容，也不新增測試資料或上傳照片。")}}</p>
<div class="table-scroll" tabindex="0" role="region" :aria-label="_t(&quot;連線診斷結果&quot;)"><table><thead><tr><th>{{_t("類別")}}</th><th>{{_t("項目")}}</th><th>{{_t("狀態")}}</th><th>{{_t("說明")}}</th></tr></thead><tbody><tr v-for="c in report.checks" :key="c.group+c.name"><td>{{c.group}}</td><td>{{c.name}}</td><td><span :class="['badge',c.status==='ok'?'collaborated':'declined']">{{_t(statusLabel[c.status])}}</span></td><td class="diagnostic-message">{{c.message}}<small v-if="c.code">{{_t("代碼：{0}", [c.code])}}</small></td></tr></tbody></table></div></section>
<section class="panel"><h2>{{_t("環境參數")}}</h2><p class="muted">{{_t("僅顯示是否設定，不顯示或回傳金鑰內容。已設定不代表金鑰有效，請搭配上方檢查。")}}</p><div class="environment-grid"><div v-for="e in report.environment" :key="e.name"><code>{{e.name}}</code><span :class="['badge',e.configured?'collaborated':'negotiating']">{{e.configured?_t("已設定"):_t("未設定")}}</span></div></div></section>
<section class="panel"><h2>{{_t("資料庫增補：{0}", [report.migration.id])}}</h2><p :class="['badge',report.management.status==='ok'?'collaborated':'negotiating']">{{_t("管理 API：{0}", [_t(statusLabel[report.management.status])])}}</p><p>{{_t(report.management.message)}}</p>
<ul><li v-for="line in report.migration.summary">{{_t(line)}}</li></ul>
<p>{{_t("執行僅套用此版本的增補，")}}<strong>{{_t("不會執行 all.sql、admin.sql、清空資料或重設帳密")}}</strong>{{_t("。既有自訂參數保留；資料表權限會依目前專題規則收緊。")}}</p>
<p class="checksum">SQL SHA-256：{{report.migration.checksum}}</p>
<template v-if="report.migration.applied"><p class="alert" :class="{'success':report.migration.checksum_matches}">{{report.migration.checksum_matches?_t("此版本已套用，不會重複執行。"):_t("版本紀錄與目前檔案不同，請由開發者建立新的 migration。")}}<br>{{_t("完成時間：{0}", [new Date(report.migration.applied.applied_at).toLocaleString()])}}</p></template>
<div v-if="report.management.status==='not_configured'" class="maintenance-help"><h3>{{_t("啟用執行按鈕")}}</h3><ol><li>{{_t("於 Supabase 帳戶建立僅授權此專案、含 Database 寫入權限的管理 Access Token。")}}</li><li>{{_t("在 Cloudflare 的")}} <strong>content-creator-selection → Settings → Variables and Secrets</strong> {{_t("新增 Secret：")}}<code>SUPABASE_MANAGEMENT_ACCESS_TOKEN</code>。</li><li>{{_t("套用 Worker 設定後，回到本頁重新檢查。不要將 Token 填入前端、GitHub 或聊天。")}}</li></ol><p>{{_t("一般")}} <code>SUPABASE_SECRET_KEY</code> {{_t("仍用於網站資料讀寫；它不能代替管理 API Token。即使不設定此 Token，也能在 Supabase SQL Editor 手動套用增補。")}}</p></div>
<button class="button secondary" :disabled="store.loading" @click="preview">{{_t("查看本次 SQL")}}</button>
<details v-if="review" open><summary>{{_t("{0} SQL 預覽", [review.id])}}</summary><pre class="sql-preview">{{review.sql}}</pre></details>
<label v-if="report.migration.can_apply" class="check-label maintenance-confirm"><input type="checkbox" v-model="confirmed" :disabled="applying">{{_t("我已確認目標專案與上述增補內容，執行此版本。")}}</label>
<div class="form-actions"><button class="button" :disabled="!report.migration.can_apply||!confirmed||store.loading||applying" @click="apply">{{applying?_t("正在套用，請勿重複點擊…"):_t("執行資料庫增補")}}</button><RouterLink class="link" to="/dashboard">{{_t("返回工作空間 →")}}</RouterLink></div>
<p class="footnote">{{_t("多位管理者同時操作會由資料庫鎖定；成功後記錄版本。若逾時，先重新檢查結果，系統不會自動重送執行請求。部署本身不會觸發此操作。")}}</p>
</section></template>
<section v-else-if="!store.loading" class="panel"><h2>{{_t("尚未取得診斷結果")}}</h2><p>{{_t("請確認 Worker 的 Supabase 連線參數與啟用中的管理者帳號，再按重新檢查。")}}</p></section>
</div></template>
<style scoped>
.environment-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.environment-grid>div{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:12px;background:#f6f8f0;border-radius:6px}.environment-grid code,.checksum{overflow-wrap:anywhere;min-width:0;font-size:12px}.diagnostic-message{white-space:normal;min-width:220px;max-width:500px}.sql-preview{overflow:auto;max-height:360px;font-size:12px;background:#f6f8f0;padding:16px;border-radius:8px}.maintenance-help{background:#f6f8f0;padding:18px;border-radius:8px;margin:20px 0}.maintenance-help code{overflow-wrap:anywhere}.maintenance-confirm{margin-top:24px}@media(max-width:800px){.environment-grid{grid-template-columns:1fr}.maintenance-confirm{align-items:flex-start}.maintenance-confirm input{flex-shrink:0;margin-top:4px}}
</style>
