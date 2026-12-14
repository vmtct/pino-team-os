import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {readScopedStudentRecordRoute} from "./bo-student-detail-route";
import {safeBoStagingReturnTo} from "./bo-staging-return-to";
import {boCenterSwitchHref} from "../app/bo/components/registration/BoGlobalCenterPolicy";
import {readStudentRelationLifecycle} from "./bo-student-center-api";
import {loadSubscriptionEnrollmentCatalog} from "./pap1334-native-subscription-read";
import {isEligibleClass} from "./bo-enrollment-contract";
const center="01a208c1-8909-7aee-891b-109558e986f9",other="01a2724a-8c36-7c8f-ad95-d9e3521fff6d",student="0198d050-56c1-7ac5-b9ab-b0e45d912345",pathId="01a03c6e-cc59-725c-a74b-efd1712cd555",classId="01a27385-4da4-77af-b92e-6bacf113bb1e";
const url="/bo?module=students&centerId="+center+"&record="+student+"&surface=detail";
test("PAP-2811 exact Center, identity and stage survive canonical Student navigation",()=>{
 assert.deepEqual(readScopedStudentRecordRoute(url.split("?")[1]!,center),{id:student,detail:true,invalid:false});
 assert.deepEqual(readScopedStudentRecordRoute("record="+student,center),{id:student,detail:false,invalid:false});
 assert.equal(safeBoStagingReturnTo(url),url);
 const switched=new URL(boCenterSwitchHref(new URL(url,"https://bo.staging.pinohouse.art"),other),"https://bo.staging.pinohouse.art");
 assert.equal(switched.searchParams.get("centerId"),other);assert.equal(switched.searchParams.has("record"),false);assert.equal(switched.searchParams.has("surface"),false);
 for(const search of ["centerId="+other+"&record="+student+"&surface=detail","record="+student+"&record="+student,"record=bad&surface=detail","surface=detail","record="+student+"&surface=detail&surface=detail"])assert.equal(readScopedStudentRecordRoute(search,center).invalid,true);
 assert.equal(safeBoStagingReturnTo("/bo?module=students&record="+student+"&surface=detail"),null);
 assert.equal(safeBoStagingReturnTo("/bo?module=students&centerId="+center+"&surface=detail"),null);
 assert.equal(safeBoStagingReturnTo("/bo?module=subscriptions&centerId="+center+"&record="+student+"&surface=detail"),null);
});
const reply=(data:unknown)=>new Response(JSON.stringify({data}),{status:200});
test("PAP-2799 relation uses exact Center GET, validates Student and aborts stale result",async()=>{
 const ctrl=new AbortController(),calls:string[]=[];
 const data={student:{id:student},subscriptions:[]};
 assert.deepEqual(await readStudentRelationLifecycle(student,center,ctrl.signal,async(input,init)=>{calls.push(String(input));assert.equal(init?.signal,ctrl.signal);assert.equal(init?.method,undefined);return reply(data)}),data);
 assert.deepEqual(calls,["/api/bo/students/"+student+"/lifecycle?centerId="+center]);
 await assert.rejects(readStudentRelationLifecycle(student,center,ctrl.signal,async()=>reply({...data,student:{id:other}})),/identity mismatch/);
 let count=0;await assert.rejects(readStudentRelationLifecycle(student,"",ctrl.signal,async()=>{count++;return reply(data)}));assert.equal(count,0);
 const late=new AbortController();await assert.rejects(readStudentRelationLifecycle(student,center,late.signal,async()=>{late.abort();return reply(data)}));
 await assert.rejects(readStudentRelationLifecycle(student,center,ctrl.signal,async()=>new Response(JSON.stringify({error:{message:"Denied"}}),{status:403})),/Denied/);
});
const row={id:classId,centerId:center,pathProgramId:pathId,operationalName:"PH-Mon-1800-1900",weekdayIso:1,windowStartsLocal:"18:00",windowEndsLocal:"19:00",deliveryTopology:"FIXED_COHORT",defaultParticipationMinutes:null,optimalConcurrentCapacity:3,status:"ACTIVE"};
const fixture={centers:[{id:center,centerKey:"QA",displayName:"Synthetic",timeZone:"Asia/Ho_Chi_Minh",status:"active"}],paths:[{id:pathId,code:"PH",displayName:"PH",status:"ACTIVE"}],runningClasses:[row]};
test("PAP-2800 exact Center Enrollment catalog projects eligible PH class without global fallback",async()=>{
 const calls:string[]=[],ctrl=new AbortController();const scope=await loadSubscriptionEnrollmentCatalog(center,ctrl.signal,async(input,init)=>{calls.push(String(input));assert.equal(init?.signal,ctrl.signal);assert.equal(init?.method,"GET");return reply(fixture)});
 assert.deepEqual(calls,["/api/bo/delivery/bootstrap-state?centerId="+center]);
 assert.equal(scope.classes[0]?.id,classId);assert.equal(scope.classes[0]?.name,row.operationalName);
 assert.equal(isEligibleClass(scope.classes[0]!,pathId,center),true);
 assert.equal(isEligibleClass(scope.classes[0]!,other,center),false);
 assert.equal(isEligibleClass(scope.classes[0]!,pathId,other),false);
});
test("PAP-2800 mixed Center, invalid/duplicate class, denial and cancellation fail closed",async()=>{
 const ctrl=new AbortController();
 for(const data of [{...fixture,runningClasses:[{...row,centerId:other}]},{...fixture,runningClasses:[row,row]},{...fixture,runningClasses:[{...row,id:"bad"}]},{...fixture,centers:[]},{...fixture,centers:[{...fixture.centers[0],id:other}]}])await assert.rejects(loadSubscriptionEnrollmentCatalog(center,ctrl.signal,async()=>reply(data)));
 let calls=0;await assert.rejects(loadSubscriptionEnrollmentCatalog(center,ctrl.signal,async()=>{calls++;return new Response(JSON.stringify({error:{message:"ACCESS_DENIED"}}),{status:403})}),/ACCESS_DENIED/);assert.equal(calls,1);
 const late=new AbortController();await assert.rejects(loadSubscriptionEnrollmentCatalog(center,late.signal,async()=>{late.abort();return reply(fixture)}));
});
test("PAP-2811/2799/2800 native integration retains scoped reads and existing guards",async()=>{
 const [workspace,latest,relation,detail,enrollment]=await Promise.all(["app/bo/components/registration/BoRegistrationWorkspace.tsx","app/bo/components/registration/BoStudentLatestSubscription.tsx","app/bo/components/registration/BoStudentSubscriptionRelation.tsx","app/bo/components/registration/BoFullDetail.tsx","app/bo/subscriptions/BoSubscriptionEnrollmentTab.tsx"].map(p=>readFile(p,"utf8")));
 assert.match(workspace,/readScopedStudentRecordRoute/);assert.match(workspace,/if\(scopedStudentDetail\|\|moduleKey==="staffs"/);assert.match(workspace,/studentCreateReady/);
 for(const source of [latest,relation]){assert.match(source,/readStudentRelationLifecycle\(studentId,centerId,controller.signal\)/);assert.doesNotMatch(source,/boApi\.learnerLifecycle/);assert.match(source,/controller.abort\(\)/)}
 assert.match(detail,/centerReady&&!reviewOnly\?centerId:""/);
 assert.match(enrollment,/loadSubscriptionEnrollmentCatalog\(centerId,ctl.signal\)/);assert.doesNotMatch(enrollment,/boApi\.scopeCatalog/);assert.match(enrollment,/assertCenterDetail/);assert.match(enrollment,/client\.capacity/);assert.match(enrollment,/client\.attach/);assert.match(enrollment,/client\.transfer/);
});
