<script setup>
import {ref,onMounted} from 'vue'
import {useRouter} from 'vue-router'
import {api,save,run,store,refresh} from '../store.js'
import {endPitchDemo} from '../pitch-demo.js'
const router=useRouter(),name=ref(store.profile.nickname||''),followers=ref(store.profile.follower_count??null),photo=ref(null),upload=ref(null)
onMounted(()=>run(async()=>{photo.value=(await api('/me/avatar'))[0]?.url||null}))
async function submit(){await run(async()=>{await save('/settings/profile',{nickname:name.value,follower_count:followers.value===''?null:followers.value},'PUT');if(upload.value){if(upload.value.size>2000000)throw Error('Choose an image up to 2 MB.');await api('/me/avatar',{method:'POST',body:upload.value,headers:{'Content-Type':upload.value.type}})}await refresh();photo.value=(await api('/me/avatar'))[0]?.url||null;upload.value=null;store.notice='Profile updated.'})}
async function logout(){await run(async()=>{await api('/auth/logout',{method:'POST',body:'{}'});endPitchDemo();store.profile=null;store.data=null;await router.push('/login')})}
</script>
<template>
 <div class="studio-intro"><span class="tiny-label">YOUR CORNER OF COUNTER</span><h1>Make yourself<br><em>at home.</em></h1><p>Your profile connects your voice to the conversation.</p></div>
 <section class="account-panel"><div class="profile-head"><img v-if="photo" :src="photo" alt="Your avatar" width="80" height="80"><span v-else class="profile-placeholder">✳</span><div><h2>{{store.profile.nickname||'Creator'}}</h2><small>{{store.profile.email||store.profile.username}}</small></div><button class="outline-pill" :disabled="store.loading" @click="logout">Sign out</button></div>
 <form @submit.prevent="submit"><label class="input-label" for="profile-name">Display name</label><input id="profile-name" v-model="name" required maxlength="60"><label class="input-label" for="profile-followers">Follower count</label><input id="profile-followers" v-model.number="followers" type="number" min="0" max="1000000000000"><label class="input-label" for="profile-image">Profile photo (JPEG, PNG, WebP · up to 2 MB)</label><input id="profile-image" type="file" accept="image/jpeg,image/png,image/webp" @change="upload=$event.target.files[0]"><p class="storage-note">Your existing account profile and privacy settings apply.</p><button class="black-pill" :disabled="store.loading">Save my profile ↗</button></form><RouterLink class="side-link" to="/community">Back to the conversation →</RouterLink><RouterLink class="side-link" to="/settings/creator">Creator details &amp; activity →</RouterLink>
 </section>
</template>

