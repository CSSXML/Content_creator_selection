<script setup>
import {t as _t} from '../localization.js'
const services=[
 ['01','整理品牌邀約','將交付內容、報酬、授權與付款條件保存在同一筆案件，未知資訊留待確認。'],
 ['02','比較過往合作','在新邀約旁查看舊案報價、工作範圍、判斷理由與已記錄的結果。'],
 ['03','依自己的標準評估','用個人基準價、偏好與五維評分看清取捨，接受或拒絕由你決定。'],
 ['04','留下下次用得上的經驗','保存實際工時、發布表現與合作回顧，下次直接從已有紀錄開始。']
]
</script>
<template><div class="home-page">
<header class="home-nav"><RouterLink to="/" class="home-brand">counter<span>{{_t("品牌合作管理")}}</span></RouterLink><nav :aria-label="_t(&quot;首頁導覽&quot;)"><RouterLink to="/admin-login">{{_t("Admin／管理員登入")}}</RouterLink><RouterLink class="button" to="/login">{{_t("Login／會員登入")}}</RouterLink></nav></header>
<section class="home-hero"><p class="eyebrow">YOUR COLLABORATIONS, CONNECTED</p><h1>{{_t("新邀約來了，")}}<br>{{_t("從你的合作經驗開始。")}}</h1><p class="home-intro">{{_t("把品牌邀約、過往報價與合作結果放在一起。少翻一次舊訊息，多一份有依據的比較。")}}</p><RouterLink class="button" to="/login">{{_t("進入我的工作空間")}}</RouterLink><p class="home-note">{{_t("適合自行處理品牌合作的創作者 · 帳號由管理員邀請建立")}}</p></section>
<section class="home-services" :aria-label="_t(&quot;主要服務&quot;)"><article v-for="[n,title,body] in services" :key="n"><span>{{n}}</span><h2>{{_t(title)}}</h2><p>{{_t(body)}}</p></article></section>
<section class="home-workflow"><div><p class="eyebrow">ONE OFFER, THROUGH TO THE OUTCOME</p><h2>{{_t("這次保存的資料，")}}<br>{{_t("下次不用重新整理。")}}</h2></div><ol><li>{{_t("貼上邀約，確認合作條件。")}}</li><li>{{_t("查看相關舊案，比較價格與工作範圍。")}}</li><li>{{_t("保存決定，合作後補上結果與回顧。")}}</li></ol></section>
<footer class="home-footer"><p>{{_t("資料由你提供與確認，平台數據可手動記錄。個人基準價不代表市場行情。")}}</p><RouterLink to="/login">{{_t("會員登入")}}</RouterLink><RouterLink to="/admin-login">{{_t("管理員登入")}}</RouterLink></footer>
</div></template>
<style scoped>
.home-page{max-width:1280px;margin:auto;padding:0 48px;font-size:16px;color:#163e35}.home-nav{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:28px 0;border-bottom:1px solid #ccd5c9}.home-brand{font-size:32px;letter-spacing:-1.5px;font-weight:750}.home-brand span{display:block;font-size:14px;letter-spacing:0;font-weight:400}.home-nav nav{display:flex;align-items:center;gap:16px}.home-nav nav a{font-size:14px}.home-nav nav .button{color:white}.home-hero{padding:84px 0 64px;max-width:860px}.home-hero h1{font-size:clamp(38px,5vw,68px);line-height:1.25;letter-spacing:-.035em}.home-intro{max-width:580px;font-size:20px;color:#536359;margin:28px 0}.home-page .eyebrow{font-size:12px;color:#536359}.home-page .button{font-size:16px;min-height:46px}.home-note{font-size:14px;margin:18px 0 0;color:#536359}.home-services{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid #ccd5c9;padding:36px 0 52px;gap:30px}.home-services article>span{font-size:14px;color:#526546}.home-services h2{font-size:20px;margin:18px 0 12px}.home-services p{color:#536359}.home-workflow{background:#163e35;color:white;padding:48px;display:grid;grid-template-columns:1fr 1fr;gap:32px}.home-workflow .eyebrow{color:#d7ec9f}.home-workflow h2{font-size:30px;line-height:1.4}.home-workflow ol{margin:0;padding-left:24px}.home-workflow li{padding:12px 0}.home-footer{display:flex;gap:24px;flex-wrap:wrap;padding:36px 0;font-size:14px;color:#536359}.home-footer p{flex-basis:100%;margin:0}.home-footer a{text-decoration:underline}@media(max-width:760px){.home-page{padding:0 22px}.home-nav{align-items:flex-start;gap:12px}.home-nav nav{flex-direction:column;gap:4px;align-items:flex-end}.home-nav nav a{padding:8px;font-size:12px}.home-hero{padding:52px 0 40px}.home-intro{font-size:18px}.home-services{grid-template-columns:1fr 1fr;gap:20px}.home-workflow{padding:28px;grid-template-columns:1fr}.home-brand{font-size:26px}.home-brand span{font-size:12px}}@media(max-width:400px){.home-services{grid-template-columns:1fr}.home-workflow h2{font-size:26px}}
</style>
