import test from "node:test";
import assert from "node:assert/strict";
import {privateLessonRuntimeMode,privateLessonMediaForRef,privateLessonRequestAllowed} from "./pap2524-lesson-runtime-guard.ts";
const id=n=>"01900000-0000-7000-8000-"+String(n).padStart(12,"0");
const proof={actorId:id(1),staffMemberId:id(2),centerId:id(3),studentId:id(4),runningClassId:id(5),missionId:id(6),assignmentId:id(7),missionName:"QA Synthetic",localDate:"2026-12-15"};
const ref={...proof,teachingContextKey:proof.runningClassId+":"+proof.localDate};
const host="tos.staging.pinohouse.art",env={APP_ENV:"staging",LESSON_M1_REVIEW:"native-readonly",LESSON_M2_RUNTIME:"qa-private",LESSON_M1_REVIEW_ASSIGNMENT_ID:proof.assignmentId};
const base="/api/tos-learning/learning/mission-assignments/"+proof.assignmentId+"/lesson-plan";
const q=new URLSearchParams({centerId:ref.centerId,studentId:ref.studentId,runningClassId:ref.runningClassId,localDate:ref.localDate,teachingContextKey:ref.teachingContextKey,missionId:ref.missionId}).toString();
const media=base+"/media/4398156e-326f-818f-b5fd-ee8985581e43?"+q,document=base+"?"+q;
const req=(path=document,method="GET",h=host)=>new Request("https://"+host+path,{method,headers:{host:h}});
test("M2 default off; exact QA activation only, production and malformed config invalid",()=>{
 assert.equal(privateLessonRuntimeMode({}),"off");assert.equal(privateLessonRuntimeMode({...env,LESSON_M2_RUNTIME:"off"}),"off");
 for(const x of [{...env,APP_ENV:"production"},{...env,LESSON_M2_RUNTIME:"on"},{...env,LESSON_M1_REVIEW_ASSIGNMENT_ID:undefined}])assert.equal(privateLessonRuntimeMode(x),"invalid");
 assert.equal(privateLessonRuntimeMode(env),"qa-private");
});
test("M2 direct BFF denies missing proof, wrong origin/method/assignment and duplicate or extra query",()=>{
 assert.equal(privateLessonRequestAllowed(req(),env,proof),true);assert.equal(privateLessonRequestAllowed(req(media),env,proof),true);
 for(const r of [req(document,"POST"),req(document,"GET","other.example"),req(document.replace(proof.assignmentId,id(9))),req(document+"&centerId="+id(9)),req(document+"&extra=x"),req(document.replace(proof.studentId,id(9)))])assert.equal(privateLessonRequestAllowed(r,env,proof),false);
 assert.equal(privateLessonRequestAllowed(req(),env,null),false);assert.equal(privateLessonRequestAllowed(req(),{...env,LESSON_M2_RUNTIME:"off"},proof),false);
});
test("Reader only admits contextual image paths, not copied links, external or wrong selection",()=>{
 assert.equal(privateLessonMediaForRef(media,ref),true);for(const path of [document,"https://"+host+media,"//"+host+media,media+"&extra=x",media.replace(proof.assignmentId,id(9)),media.replace(proof.missionId,id(9)),media.replace(proof.localDate,"2026-12-14")])assert.equal(privateLessonMediaForRef(path,ref),false);
 assert.equal(privateLessonMediaForRef(media,{...ref,studentId:id(9)}),false);
});

test("pilot media stays within the dedicated historical QA scope",()=>{
 const p={...proof,centerId:"01a2724a-8c36-7c8f-ad95-d9e3521fff6d",studentId:"01a277a6-91f7-76ff-ba63-c6f6830a6a59",runningClassId:"01a27766-520e-76e7-8652-a3bba4d3de07",assignmentId:"01a27886-4c5d-7df2-9585-11cdfbc6d930"};
 const e={...env,LESSON_M1_REVIEW_ASSIGNMENT_ID:p.assignmentId};
 const missionId="01a29290-ac79-7b5c-8515-b03336b59b57";
 const query=new URLSearchParams({centerId:p.centerId,studentId:p.studentId,runningClassId:p.runningClassId,localDate:p.localDate,teachingContextKey:p.runningClassId+":"+p.localDate,missionId});
 const src=base+"/media/4398156e-326f-818f-b5fd-ee8985581e43?"+query;
 assert.equal(privateLessonRequestAllowed(req(src),e,p),true);
 for(const bad of [src.replace(missionId,id(90)),src.replace(p.studentId,id(90)),src.replace(proof.assignmentId,p.assignmentId),src+"&missionId="+missionId])
  assert.equal(privateLessonRequestAllowed(req(bad),e,p),false);
});
