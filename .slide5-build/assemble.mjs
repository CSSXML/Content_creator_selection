import fs from 'node:fs/promises';
import {Presentation,PresentationFile,FileBlob} from '@oai/artifact-tool';
import {finalizePresentation} from 'file:///C:/Users/user/.codex/plugins/cache/openai-primary-runtime/presentations/26.909.61513/skills/presentations/container_tools/artifact_tool_utils.mjs';
const root='C:/000/Content_creator_selection';
const build=root+'/.slide5-build/assembled';
const skill='C:/Users/user/.codex/plugins/cache/openai-primary-runtime/presentations/26.909.61513/skills/presentations';
await fs.mkdir(build,{recursive:true});
const p=Presentation.create({slideSize:{width:1280,height:720}});
for(let i=1;i<=12;i++){
 const name=i===11?'P11原.png':`P${i}.png`;
 const bytes=await fs.readFile('C:/UT_Ischool/2026_Fall/application to llm/pitdeck/'+name);
 const s=p.slides.add(); s.background.fill='#F8F6F1';
 s.images.add({blob:new Uint8Array(bytes),contentType:'image/png',alt:`Counter slide ${i}: ${name}`,fit:'contain',position:{left:0,top:0,width:1280,height:720}});
 s.speakerNotes.textFrame.setText(`Source: ${name}. Original user-selected image preserved. This slide is image-based.`);
}
const candidate=build+'/candidate.pptx';
await(await PresentationFile.exportPptx(p)).save(candidate);
const final=root+'/output/pitch/Counter-Pitch-Deck-12-Slides.pptx';
await finalizePresentation({workspaceDir:root,candidatePath:candidate,finalPath:final,pythonExecutable:'C:/Users/user/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe',integrityValidatorPath:skill+'/container_tools/inspect_presentation_package_integrity.py',layoutValidatorPath:skill+'/container_tools/inspect_presentation_layout_geometry.py',layoutArgs:['--expected-slide-size-emu','12192000,6858000'],explicitTotalSlideCount:12,verifyArtifactToolImport:true,receiptPath:build+'/validation.json'});
const q=await PresentationFile.importPptx(await FileBlob.load(final));
for(let i=0;i<q.slides.items.length;i++){
 const png=await q.export({slide:q.slides.items[i],format:'png',scale:1});
 await fs.writeFile(build+`/slide-${i+1}.png`,new Uint8Array(await png.arrayBuffer()));
}
console.log('Finalized and rendered 12 slides: '+final);
