import test from "node:test";
import assert from "node:assert/strict";
import {authorizeTosChecklistStage,handleTosChecklistStageProof} from "./pap2451-tos-checklist-admission.server";
import type {WorkforceRequest} from "./workforce-core";
import type {TosLearningRequest} from "./tos-learning-core";
const center="11111111-1111-7111-8111-111111111111",bo="22222222-2222-7222-8222-222222222222",staff="33333333-3333-7333-8333-333333333333",classId="44444444-4444-7444-8444-444444444444";
const scope={centerId:center,runningClassId:classId,localDate:"2026-11-29"},clock=()=>new Date("2026-11-29T08:00:00Z");
const headers=new Headers({host:"tos.staging.pinohouse.art",cookie:"pino_staff_password_session=synthetic-unit-token"});
function setup(options:{foreignDay?:boolean;noRole?:boolean;opened?:boolean;wrongActor?:boolean;badZone?:boolean;classRole?:boolean;otherClass?:boolean;assistant?:boolean;cancelled?:boolean;expired?:boolean;foreignSchedule?:boolean;changedRole?:boolean}={}){
 const reads:string[]=[];let scheduleReads=0;
 const answer=(data:unknown)=>({status:200,body:{data},requestId:"synthetic"});
 const env={APP_ENV:"staging",BO_UI_ONLY:"enabled",CHECKLIST_M1_REVIEW:"enabled",CHECKLIST_M1_REVIEW_CENTER_ID:center,BO_CHECKLIST_M1_REVIEW_ACTOR_ID:bo,TOS_CHECKLIST_M1_REVIEW_ACTOR_ID:staff,
 PINO_WORKFORCE_CORE:{executeWithStaffPassword:async(r:WorkforceRequest,token:string)=>{
  assert.equal(token,"synthetic-unit-token");assert.equal(r.method,"GET");reads.push(r.path);
  if(r.path==="/context")return answer({userId:options.wrongActor?bo:staff,staffMemberId:"synthetic-staff",founderMode:false,centers:[{id:center,timeZone:options.badZone?"INVALID":"Asia/Ho_Chi_Minh"}]});
  if(r.path==="/schedule"){assert.deepEqual(r.body,{centerId:center,startDate:"2026-11-28",endDate:"2026-11-29"});scheduleReads++;return answer([{centerId:options.foreignSchedule?bo:center,status:options.cancelled?"CANCELLED":"ACTIVE",effectiveStartLocal:"2026-11-29T08:00",effectiveEndLocal:options.expired?"2026-11-29T09:00":"2026-11-29T22:00",roleAssignments:options.noRole||options.changedRole&&scheduleReads===2?[]:[{roleType:options.assistant?"TEACHING_ASSISTANT":"TEACHER",targetType:options.classRole?"RUNNING_CLASS":"SESSION",targetId:options.classRole?(options.otherClass?bo:classId):"synthetic-session"}]}]);}
  assert.equal(r.path,"/class-opening");assert.deepEqual(r.body,scope);return answer({...scope,state:"NOT_OPENED",receipt:null,history:[],canConfirm:!options.opened,canAppend:false});
 }},
 PINO_TOS_LEARNING_CORE:{executeWithStaffPassword:async(r:TosLearningRequest,token:string)=>{assert.equal(token,"synthetic-unit-token");assert.equal(r.method,"GET");assert.equal(r.path,"/classroom/day");assert.deepEqual(r.body,{centerId:center,localDate:scope.localDate});reads.push(r.path);return answer({centerId:options.foreignDay?bo:center,localDate:scope.localDate,occurrences:[{teachingContextKey:classId+":"+scope.localDate,runningClassId:classId,occurrence:{localDate:scope.localDate},roster:[{private:"never returned"}]}]});}}};
 return {env,reads};
}
test("TOS server adapter uses only existing protected reads and returns minimal scoped proof",async()=>{
 const {env,reads}=setup();assert.deepEqual(await authorizeTosChecklistStage(scope,headers,env,clock),{surface:"TOS",actorId:staff,...scope});
 assert.deepEqual(reads,["/context","/context","/schedule","/classroom/day","/class-opening","/context","/schedule","/class-opening"]);
});
test("TOS server adapter rejects disabled config, wrong host, unsupported credential and unauthorized real scope",async()=>{
 for(const options of [{foreignDay:true},{noRole:true},{opened:true},{wrongActor:true},{badZone:true}])await assert.rejects(authorizeTosChecklistStage(scope,headers,setup(options).env,clock));
 const {env,reads}=setup();
 await assert.rejects(authorizeTosChecklistStage(scope,headers,{...env,APP_ENV:"production"},clock));
 await assert.rejects(authorizeTosChecklistStage(scope,headers,{...env,CHECKLIST_M1_REVIEW:""},clock));
 await assert.rejects(authorizeTosChecklistStage(scope,new Headers({host:"example.invalid"}),env,clock));
 await assert.rejects(authorizeTosChecklistStage(scope,new Headers({host:"tos.staging.pinohouse.art",cookie:"pino_support_session=synthetic-support"}),env,clock));
 assert.deepEqual(reads,[]);
});

test("mounted GET handler fails closed, returns only minimal proof and no-store",async()=>{
 const url="https://tos.staging.pinohouse.art/api/workforce/checklist-review-admission?"+new URLSearchParams(scope);
 const {env,reads}=setup();
 const run=(target:string,init:RequestInit={},input=env)=>handleTosChecklistStageProof(new Request(target,{headers,...init}),async()=>input,clock);
 const valid=await run(url);assert.equal(valid.status,200);assert.equal(valid.headers.get("cache-control"),"no-store");assert.deepEqual(await valid.json(),{data:{surface:"TOS",actorId:staff,...scope}});
 reads.length=0;
 for(const target of [url+"&actorId="+staff,url+"&centerId="+center,url.replace("tos.staging.pinohouse.art","example.invalid")])assert.equal((await run(target)).status,404);
 assert.equal((await run(url,{method:"POST"})).status,405);
 assert.equal((await run(url,{headers:new Headers({host:"example.invalid"})})).status,404);
 assert.equal((await run(url,{headers:new Headers({host:"tos.staging.pinohouse.art"})})).status,403);
 assert.equal((await run(url,{}, {...env,CHECKLIST_M1_REVIEW:""})).status,403);
 assert.equal((await run(url,{}, {...env,APP_ENV:"production"})).status,403);
 assert.deepEqual(reads,[]);
 const denied=await run(url,{},setup({wrongActor:true}).env);assert.equal(denied.status,403);assert.equal(denied.headers.get("cache-control"),"no-store");assert.deepEqual(await denied.json(),{error:{code:"REVIEW_DENIED"}});
});

test("canonical RUNNING_CLASS responsibility admits only exact active Teacher and fresh Core confirmation",async()=>{
 const {env,reads}=setup({classRole:true});
 assert.deepEqual(await authorizeTosChecklistStage(scope,headers,env,clock),{surface:"TOS",actorId:staff,...scope});
 assert.deepEqual(reads,["/context","/context","/schedule","/classroom/day","/class-opening","/context","/schedule","/class-opening"]);
 for(const options of [{otherClass:true},{assistant:true},{cancelled:true},{expired:true},{foreignSchedule:true},{changedRole:true},{opened:true},{foreignDay:true}]){
  const {env,reads}=setup({classRole:true,...options});
  await assert.rejects(authorizeTosChecklistStage(scope,headers,env,clock));
  assert.ok(reads.filter(x=>x==="/class-opening").length<=1);
 }
});
