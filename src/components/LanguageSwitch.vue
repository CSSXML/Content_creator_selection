<script setup>
import {locale,setLocale} from '../localization.js'
</script>
<template><div class="language-switch" role="group" aria-label="Language / 語系"><button type="button" :aria-pressed="locale==='zh-TW'" @click="setLocale('zh-TW')">中文</button><button type="button" :aria-pressed="locale==='en'" @click="setLocale('en')">English</button></div></template>
