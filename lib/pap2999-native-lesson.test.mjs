import test from 'node:test';
import assert from 'node:assert/strict';
import {publishedLesson,readPublishedLesson} from './pap2999-native-lesson.ts';
const host='tos.staging.pinohouse.art',ids=["01a2aff3-3b2c-774c-b13d-e7ac99c50e93","01a2aff3-3ddf-75f6-908c-776e957cc02d","01a2aff3-4075-780a-b822-2dc2d1b93ba6","01a2aff3-4323-79d9-b879-2d1f71b443d9","01a2aff3-459d-7d1f-bd1d-bf68dd1206ff","01a2aff3-47fb-7f3d-93cc-b7446d77c353","01a2aff3-4aa1-70fc-911e-46ec9af7d616","01a2aff3-4d13-7387-b57e-1662d81f0b36","01a2aff3-4fa5-7847-89c8-b37da957fc00","01a2aff3-5236-79a1-9ac2-246e5b74a16c","01a2ab8a-9145-731b-983c-e6f983ef2538","01a2ab8a-976e-726a-acba-1f702d233ebb",'01a29290-ac79-7b5c-8515-b03336b59b57','01a29290-aa48-7f99-8880-5fec047644df'];
test('Only published Staging assignments use the private Reader',async()=>{
 const original=globalThis.fetch;
 try{
 globalThis.window={location:{host}};
 let calls=0;
 globalThis.fetch=async(url,init)=>{
  calls++;
  assert.equal(init.cache,'no-store');
  assert.ok(url.includes('/lesson-plan?'));
  return Response.json({data:{title:'A',blocks:[{type:'heading',text:[{text:'Mục tiêu'}]},{type:'todo',checked:false,text:[{text:'A'}]}]}});
 };
 for(const missionId of ids){
 const id='01900000-0000-7000-8000-000000000001',signal=new AbortController().signal;
 const ref={name:'A',missionId,centerId:id,studentId:id,runningClassId:id,localDate:'2026-12-25',teachingContextKey:id+':2026-12-25'};
 assert.equal(publishedLesson('tos.pinohouse.art',missionId),false);
 assert.equal(await readPublishedLesson(ref,signal),null);
 const selection={...ref,assignmentId:id};
 assert.equal((await readPublishedLesson(selection,signal)).sections.objective[1].kind,'checklist');
 globalThis.window.location.host='tos.pinohouse.art';
 assert.equal(await readPublishedLesson(selection,signal),null);
 globalThis.window.location.host=host;
 }
 assert.equal(calls,ids.length);
 assert.equal(publishedLesson(host,'unknown'),false);
 }finally{globalThis.fetch=original;delete globalThis.window}
});

test('Reader distinguishes permission errors, missing content and transport failures',async()=>{
 const original=globalThis.fetch;
 const id='01900000-0000-7000-8000-000000000001',signal=new AbortController().signal;
 const ref={name:'A',missionId:ids[0],assignmentId:id,centerId:id,studentId:id,runningClassId:id,localDate:'2026-12-26',teachingContextKey:id+':2026-12-26'};
 try{
  globalThis.window={location:{host}};
  for(const status of [401,403,404,503]){
   globalThis.fetch=async()=>new Response(null,{status});
   if(status===404)assert.equal(await readPublishedLesson(ref,signal),null);
   else await assert.rejects(readPublishedLesson(ref,signal),status===503?/LESSON_RUNTIME_UNAVAILABLE/:/LESSON_ACCESS_DENIED/);
  }
 }finally{globalThis.fetch=original;delete globalThis.window}
});
