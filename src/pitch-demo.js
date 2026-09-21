import {ref} from 'vue'
// Only navigation state is retained in this tab; never store offer terms or messages.
const key='counter.pitch-demo'
function read(){try{const v=JSON.parse(sessionStorage.getItem(key));return v&&typeof v.owner==='string'?{owner:v.owner,offerId:typeof v.offerId==='string'?v.offerId:null}:null}catch{return null}}
export const pitchDemo=ref(read())
function persist(){try{pitchDemo.value?sessionStorage.setItem(key,JSON.stringify(pitchDemo.value)):sessionStorage.removeItem(key)}catch{}}
export function startPitchDemo(owner){pitchDemo.value={owner,offerId:null};persist()}
export function endPitchDemo(){pitchDemo.value=null;persist()}
export function savePitchOffer(owner,id){if(pitchDemo.value?.owner===owner){pitchDemo.value={owner,offerId:id};persist()}}
export function isPitchDemo(owner){return !!owner&&pitchDemo.value?.owner===owner}

export const demoCategory=ref('pricing')
