import test from "node:test";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {handleLessonReview,parseLessonReviewQuery} from "./pap2524-lesson-review-server";
import type {LessonReviewEnv} from "./pap2524-lesson-review-adapter";
import type {TosMissionAssignmentRecord} from "./tos-mission-assignment-api";
import type {TosScopedMissionChoice} from "./tos-specialty-mission-availability";
const [a,c,s,r,m,staff,pathId,assignment]=Array.from({length:8},(_,i)=>"01a0b29a-3acd-7a18-a0f2-cf6016548ab"+i);
const date="2026-12-17",title="Phác họa nhân vật Chibi",host="tos.staging.pinohouse.art",base="https://"+host+"/api/workforce/lesson-review?";
const env:LessonReviewEnv={APP_ENV:"staging",LESSON_M1_REVIEW:"native-readonly",LESSON_M1_REVIEW_ACTOR_ID:a,LESSON_M1_REVIEW_CENTER_ID:c,LESSON_M1_REVIEW_STUDENT_ID:s,LESSON_M1_REVIEW_CLASS_ID:r,LESSON_M1_REVIEW_MISSION_ID:m,LESSON_M1_REVIEW_DATE:date};
const actor={userId:a,staffMemberId:staff,founderMode:false,centers:[{id:c}]};
const occurrence={runningClassId:r,teachingContextKey:r+":"+date,occurrence:{localDate:date,status:"PROJECTED",pathProgramId:pathId},roster:[{studentProfileId:s,status:"CANDIDATE"}]};
const day={centerId:c,localDate:date,occurrences:[occurrence]};
const row={id:assignment,centerId:c,studentId:s,contextKey:r+":"+date,missionId:m,status:"ASSIGNED",version:1,missionNameSnapshot:title} as TosMissionAssignmentRecord;
const choice={missionId:m,name:title,available:true,assignmentId:null} as TosScopedMissionChoice;
const ports=()=>({actor:async()=>actor,day:async()=>day,assignment:async()=>row,choices:async()=>[choice]});
const req=(mode:string,extra:Record<string,string>={},method="GET")=>new Request(base+new URLSearchParams({mode,centerId:c,runningClassId:r,localDate:date,...extra}),{method,headers:{host}});
const doc={studentId:s,missionId:m};
test("historical fixture mode only returns exact synthetic assigned carrier after native proof",async()=>{
 const name="QA PAP1195 Synthetic Mission C1",bound={...env,LESSON_M1_REVIEW_MISSION_NAME:name,LESSON_M1_REVIEW_ASSIGNMENT_ID:assignment};
 const live={...ports(),assignment:async()=>({...row,missionNameSnapshot:name})};
 const result=await handleLessonReview(req("fixture"),bound,live);
 assert.equal(result.status,200);
 assert.deepEqual(await result.json(),{data:{admitted:true,lesson:{centerId:c,runningClassId:r,localDate:date,teachingContextKey:r+":"+date,studentId:s,missionId:m,assignmentId:assignment,name}}});
 assert.equal((await handleLessonReview(req("fixture"),env,ports())).status,403);
 const wrongScopes:Record<string,string>[]=[{localDate:"2026-12-16"},{runningClassId:staff},{centerId:staff}];
 for(const extra of wrongScopes)assert.equal((await handleLessonReview(req("fixture",extra),bound,live)).status,403);
 for(const p of [{...live,actor:async()=>({...actor,founderMode:true})},{...live,day:async()=>({...day,occurrences:[]})},{...live,assignment:async()=>({...row,status:"CANCELLED"} as TosMissionAssignmentRecord)}])assert.equal((await handleLessonReview(req("fixture"),bound,p)).status,403);
 assert.equal((await handleLessonReview(req("fixture",{},"POST"),bound,live)).status,405);
 assert.equal((await handleLessonReview(req("fixture"),{...bound,APP_ENV:"production"},live)).status,404);
 assert.equal(parseLessonReviewQuery(new URL(req("fixture",doc).url)),null);
});

test("historical route does not mount today's classroom or writers",()=>{
 const wrapper=readFileSync("app/components/tos-vnext/TosVNextClassroom.tsx","utf8");
 assert.match(wrapper,/canonicalNavigation&&!readOnly&&openingRoute&&openingRoute\.localDate<localDate\)return <HistoricalLessonReview/);
 const view=readFileSync("app/components/tos-vnext/HistoricalLessonReview.tsx","utf8");
 assert.match(view,/mode:"fixture"/);
 assert.match(view,/method:"GET",credentials:"same-origin",cache:"no-store"/);
 assert.match(view,/<LessonReader lesson=\{state\.lesson\} source=\{readLessonReviewDocument\}/);
 assert.doesNotMatch(view,/ClassroomV4Presentation|MissionAssignmentTab|DiaryCapturePanel|method:"(?:POST|PUT|PATCH|DELETE)"/);
});
test("pilot fixture and private document require one matching native QA assignment",async()=>{
 const centerId="01a2724a-8c36-7c8f-ad95-d9e3521fff6d",studentId="01a277a6-91f7-76ff-ba63-c6f6830a6a59",runningClassId="01a27766-520e-76e7-8652-a3bba4d3de07",localDate="2026-12-15";
 const scope={centerId,runningClassId,localDate};
 const cfg={...env,LESSON_M2_RUNTIME:"qa-private",LESSON_M1_REVIEW_CENTER_ID:centerId,LESSON_M1_REVIEW_CLASS_ID:runningClassId,LESSON_M1_REVIEW_STUDENT_ID:studentId,LESSON_M1_REVIEW_DATE:localDate,LESSON_M1_REVIEW_MISSION_NAME:"QA Original",LESSON_M1_REVIEW_ASSIGNMENT_ID:"01a27886-4c5d-7df2-9585-11cdfbc6d930"};
 const contextKey=runningClassId+":"+localDate;
 const session={...occurrence,runningClassId,teachingContextKey:contextKey,occurrence:{...occurrence.occurrence,localDate},roster:[{studentProfileId:studentId,status:"CANDIDATE"}]};
 for(const [pilot,missionId,missionNameSnapshot] of [
  ["fixed","01a29290-ac79-7b5c-8515-b03336b59b57","Động vật rừng — Dựng khối nhân vật"],
  ["elective","01a29290-aa48-7f99-8880-5fec047644df","Dấu chân bí ẩn"]
 ] as const){
  const current={...row,centerId,studentId,missionId,missionNameSnapshot,contextKey};
  let reads=0;
  const live={...ports(),actor:async()=>({...actor,centers:[{id:centerId}]}),day:async()=>({centerId,localDate,occurrences:[session]}),assigned:async()=>[current],assignment:async()=>current,privateDocument:async()=>{reads++;return {title:missionNameSnapshot,sections:{}} as import("../app/components/tos-vnext/LessonReader").LessonDocument}};
  const fixture=()=>req("fixture",{...scope,pilot});
  const docReq=()=>req("document",{...scope,studentId,missionId,assignmentId:assignment});
  assert.equal((await handleLessonReview(fixture(),cfg,live)).status,200);
  assert.equal((await handleLessonReview(docReq(),cfg,live)).status,200);
  for(const rows of [[],[current,current],[{...current,missionId:m}],[{...current,studentId:s}]]){
   assert.equal((await handleLessonReview(docReq(),cfg,{...live,assigned:async()=>rows})).status,403);
  }
  assert.equal((await handleLessonReview(docReq(),cfg,{...live,assignment:async()=>({...current,status:"CANCELLED"} as TosMissionAssignmentRecord)})).status,403);
  assert.equal((await handleLessonReview(docReq(),{...cfg,LESSON_M2_RUNTIME:"off"},live)).status,403);
  assert.equal(reads,1);
 }
});
