import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {uploadLearnerDiaryPhotos,validDiaryPhoto,MAX_DIARY_PHOTO} from "./tos-diary-learner-photos";
import type {V18bPathDiary,createV18bApiTransport} from "./tos-classroom-v18b-api";
const scope={centerId:"qa",studentId:"learner",runningClassId:"class",teachingContextKey:"occurrence"};
const diary={...scope,id:"diary",version:3,status:"REGISTERED"} as V18bPathDiary;
const image=new File([new Uint8Array([255,216,255,1])],"photo.jpg",{type:"image/jpeg"});
type Api=Pick<ReturnType<typeof createV18bApiTransport>,"diary"|"evidence"|"uploadEvidence">;
function fixture(override:Partial<Api>={}){
 const keys:string[]=[];const receipts=new Map<string,unknown>();
 const api:Api={diary:async()=>diary,evidence:async()=>Array.from(receipts.values()),uploadEvidence:async(id,input,key)=>{
  keys.push(key);const ack={id:"receipt",diaryId:id,mimeType:input.mimeType,byteSize:atob(input.base64).length};receipts.set(key,ack);return ack;
 },...override};
 return {api,keys};
}
test("PAP-3148 photos: private writer and verified receipt, stable key on repeat",async()=>{
 const {api,keys}=fixture();assert.equal(await uploadLearnerDiaryPhotos(api,diary,scope,[image]),1);
 assert.equal(await uploadLearnerDiaryPhotos(api,diary,scope,[image,image]),1);
 assert.equal(new Set(keys).size,1);assert.match(keys[0],/^pap3148-photo-[a-f0-9]{64}$/);
});
test("PAP-3148 photos: wrong scope or changed version fails before upload",async()=>{
 const {api,keys}=fixture({diary:async()=>({...diary,centerId:"foreign"})});
 await assert.rejects(()=>uploadLearnerDiaryPhotos(api,diary,scope,[image]));assert.equal(keys.length,0);
});
test("PAP-3148 photos: video and oversize rejected; missing readback does not count as verified",async()=>{
 assert.equal(validDiaryPhoto({type:"video/mp4",size:40}),false);
 assert.equal(validDiaryPhoto({type:"image/png",size:MAX_DIARY_PHOTO+1}),false);
 const {api}=fixture({evidence:async()=>[]});await assert.rejects(()=>uploadLearnerDiaryPhotos(api,diary,scope,[image]));
});
test("PAP-3148 learner editor keeps catalogue out of wizard, and media before close",()=>{
 const source=readFileSync("app/components/tos-vnext/DiaryCapturePanel.tsx","utf8");
 assert.match(source,/learnerWizard&&wizardStep===1/);assert.match(source,/\(!learnerWizard\|\|wizardStep===2\)/);
 assert.match(source,/!learnerWizard&&permitted&&current.phase==="ready"/);
 assert.match(source,/if\(learnerWizard&&errors.length\)/);
 assert.ok(source.indexOf("await uploadLearnerPhotos(ready.diary)")<source.indexOf("const outcome=await resumeDiaryClose(writerApi,plan)"));
 assert.match(source,/autoSelectedScope.current===key/);assert.match(source,/activeMissions.length===1&&!missionIds.length/);
});