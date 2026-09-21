import fs from 'node:fs/promises';
import {PresentationFile,FileBlob} from '@oai/artifact-tool';
import {finalizePresentation,resolvePresentationFont} from 'file:///C:/Users/user/.codex/plugins/cache/openai-primary-runtime/presentations/26.909.61513/skills/presentations/container_tools/artifact_tool_utils.mjs';
const root='C:/000/Content_creator_selection',build=root+'/.slide5-build/revision2',skill='C:/Users/user/.codex/plugins/cache/openai-primary-runtime/presentations/26.909.61513/skills/presentations';
await fs.mkdir(build,{recursive:true});
const p=await PresentationFile.importPptx(await FileBlob.load(root+'/output/pitch/Counter-Pitch-Deck-12-Slides.pptx'));
const first=p.slides.items[0],font=resolvePresentationFont();
first.images.items[0].frame={left:106.667,top:0,width:1066.666,height:600};
function txt(value,x,y,w,h,size,bold=false){const a=first.shapes.add({geometry:'textbox',position:{left:x,top:y,width:w,height:h},fill:'none',line:{fill:'none',width:0}});a.text=value;a.text.style={typeface:font,fontSize:size,bold,color:'#253A35',autoFit:'none'};return a}
txt('TRY COUNTER',55,607,950,28,18,true);
const url='https://content-creator-selection.cianrong0107.workers.dev/';
const link=txt(url,55,638,1010,27,19);link.text=[[{run:url,link:{uri:url,isExternal:true}}]];
txt('Username: demo1234     Password: demo11111111',55,677,1020,30,22,true);
first.images.add({blob:new Uint8Array(await fs.readFile(root+'/.slide5-build/site-qr.png')),contentType:'image/png',alt:'Scan to open Counter website',fit:'contain',position:{left:1134,top:602,width:110,height:110}});
const eighth=p.slides.items[7];
eighth.images.items[0].replace({blob:new Uint8Array(await fs.readFile('C:/Users/user/.codex/generated_images/01a0adf8-57fa-7170-9bdd-6dd971a5af94/exec-7fab6b52-38de-44b0-a750-f2a3700f9eb0.png')),contentType:'image/png',alt:'P8 simplified events and creative partners',fit:'contain'});
eighth.speakerNotes.textFrame.setText('Simplified P8 approved preview: events and creative partners. Illustrative event, not real member activity.');
const candidate=build+'/candidate.pptx',final=root+'/output/pitch/Counter-Pitch-Deck-v2.pptx';
await(await PresentationFile.exportPptx(p)).save(candidate);
await finalizePresentation({workspaceDir:root,candidatePath:candidate,finalPath:final,pythonExecutable:'C:/Users/user/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe',integrityValidatorPath:skill+'/container_tools/inspect_presentation_package_integrity.py',layoutValidatorPath:skill+'/container_tools/inspect_presentation_layout_geometry.py',layoutArgs:['--expected-slide-size-emu','12192000,6858000'],explicitTotalSlideCount:12,verifyArtifactToolImport:true,receiptPath:build+'/validation.json'});
const q=await PresentationFile.importPptx(await FileBlob.load(final));
for(let i=0;i<12;i++){const png=await q.export({slide:q.slides.items[i],format:'png',scale:1});await fs.writeFile(build+`/slide-${i+1}.png`,new Uint8Array(await png.arrayBuffer()));}
console.log(final);
