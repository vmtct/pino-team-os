import test from "node:test";
import assert from "node:assert/strict";
import {handleLessonReview,parseLessonReviewQuery} from "./pap2524-lesson-review-server";
import {createLessonReviewPorts,type LessonReviewRuntimeEnv} from "./pap2524-lesson-review-ports.server";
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
test("QA-only admission exposes no fixture ID or document; exact assigned and eligible document reads",async()=>{
 const a=await handleLessonReview(req("admission"),env,ports());assert.equal(a.status,200);assert.deepEqual(await a.json(),{data:{admitted:true}});assert.match(a.headers.get("cache-control")??"",/no-store/);
 for(const extra of [doc,{...doc,assignmentId:assignment}]){const result=await handleLessonReview(req("document",extra),env,ports());assert.equal(result.status,200);assert.equal((await result.json()).data.document.title,title)}
});
test("wrong actor, center, roster, stale assignment, locked choice and scope fail closed",async()=>{
 for(const p of [{...ports(),actor:async()=>({...actor,founderMode:true})},{...ports(),day:async()=>({...day,occurrences:[]})},{...ports(),assignment:async()=>({...row,status:"CANCELLED"} as TosMissionAssignmentRecord)}])assert.equal((await handleLessonReview(req("document",{...doc,assignmentId:assignment}),env,p)).status,403);
 assert.equal((await handleLessonReview(req("document",doc),env,{...ports(),choices:async()=>[{...choice,available:false}]})).status,403);
 for(const x of [{...doc,studentId:staff},{...doc,missionId:staff},{...doc,centerId:staff}])assert.equal((await handleLessonReview(req("document",x),env,ports())).status,403);
 assert.equal((await handleLessonReview(req("admission"),{...env,APP_ENV:"production"},ports())).status,404);
 assert.equal((await handleLessonReview(req("admission",{},"POST"),env,ports())).status,405);
 assert.equal(parseLessonReviewQuery(new URL(req("document",doc).url+"&missionId="+m)),null);
});
test("actual credential ports call only canonical Core GETs and reject missing or support session",async()=>{
 const calls:{method:string;path:string;token:string}[]=[];
 const binding=(kind:"workforce"|"learning")=>({executeWithStaffPassword:async(request:{method:string;path:string},token:string)=>{
  calls.push({method:request.method,path:request.path,token});
  const data=kind==="workforce"?actor:request.path==="/classroom/day"?day:row;
  return {status:200,body:{data},requestId:"test"};
 }});
 const runtime={...env,PINO_WORKFORCE_CORE:binding("workforce"),PINO_TOS_LEARNING_CORE:binding("learning")} as unknown as LessonReviewRuntimeEnv;
 const url=req("document",{...doc,assignmentId:assignment}).url;
 const authenticated=new Request(url,{headers:{host,cookie:"pino_staff_password_session=qa-test-token"}});
 const response=await handleLessonReview(authenticated,runtime,createLessonReviewPorts(authenticated,runtime));assert.equal(response.status,200);
 assert.deepEqual(calls.map(x=>x.path),["/context","/classroom/day","/learning/mission-assignments/"+assignment,"/context"]);
 assert.ok(calls.every(x=>x.method==="GET"&&x.token==="qa-test-token"));
 for(const cookie of ["","pino_support_session=qa-support"]){calls.length=0;const denied=new Request(url,{headers:{host,cookie}});assert.equal((await handleLessonReview(denied,runtime,createLessonReviewPorts(denied,runtime))).status,403);assert.equal(calls.length,0);}
});

test("isolated QA assignment carrier keeps the approved Chibi lesson title and checks native identity on each admission",async()=>{
 const sourceMissionName="QA PAP1195 Synthetic Mission C1";
 const bound={...env,LESSON_M1_REVIEW_MISSION_NAME:sourceMissionName,LESSON_M1_REVIEW_ASSIGNMENT_ID:assignment};
 const live={...ports(),assignment:async()=>({...row,missionNameSnapshot:sourceMissionName})};
 const a=await handleLessonReview(req("admission"),bound,live);
 assert.equal(a.status,200);assert.deepEqual(await a.json(),{data:{admitted:true}});
 const response=await handleLessonReview(req("document",{...doc,assignmentId:assignment}),bound,live);
 assert.equal(response.status,200);const data=(await response.json()).data;
 assert.equal(data.sourceMissionName,sourceMissionName);assert.equal(data.document.title,title);
 for(const q of [req("document",doc),req("document",{...doc,assignmentId:staff})])assert.equal((await handleLessonReview(q,bound,live)).status,403);
 for(const wrong of [{...row,missionNameSnapshot:title},{...row,status:"CANCELLED"},{...row,studentId:staff}]){
  const p={...live,assignment:async()=>wrong as TosMissionAssignmentRecord};
  assert.equal((await handleLessonReview(req("admission"),bound,p)).status,403);
 }
 for(const invalid of [{...bound,LESSON_M1_REVIEW_MISSION_NAME:"Not synthetic"},{...bound,LESSON_M1_REVIEW_ASSIGNMENT_ID:undefined},{...bound,LESSON_M1_REVIEW_MISSION_NAME:undefined},{...bound,APP_ENV:"production"}]){
  assert.ok([403,404].includes((await handleLessonReview(req("admission"),invalid,live)).status));
 }
});
test("M2 private document replaces only exact QA carrier; no fallback on denial or unavailable source",async()=>{
 const sourceMissionName="QA PAP1195 Synthetic Mission C1";
 const bound={...env,LESSON_M1_REVIEW_MISSION_NAME:sourceMissionName,LESSON_M1_REVIEW_ASSIGNMENT_ID:assignment,LESSON_M2_RUNTIME:"qa-private"};
 const live={...ports(),assignment:async()=>({...row,missionNameSnapshot:sourceMissionName})};
 let calls=0;
 const privateDocument=async()=>{calls++;return {title:"Private QA Notion",sections:{guide:[{kind:"paragraph" as const,content:"Private lesson"}]}}};
 const request=req("document",{...doc,assignmentId:assignment});
 const response=await handleLessonReview(request,bound,{...live,privateDocument});
 assert.equal(response.status,200);assert.equal((await response.json()).data.document.title,"Private QA Notion");assert.equal(calls,1);
 const missing=await handleLessonReview(request,bound,live);assert.equal(missing.status,403);
 assert.equal((await handleLessonReview(request,bound,{...live,privateDocument:async()=>null})).status,403);
 assert.equal((await handleLessonReview(req("document",{...doc,assignmentId:staff}),bound,{...live,privateDocument})).status,403);
 assert.equal(calls,1);
 const original=await handleLessonReview(request,{...bound,LESSON_M2_RUNTIME:"off"},{...live,privateDocument});
 assert.equal(original.status,200);assert.equal((await original.json()).data.document.title,title);assert.equal(calls,1);
});
