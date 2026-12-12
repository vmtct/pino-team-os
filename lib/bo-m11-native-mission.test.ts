import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {M11_MISSION_MARKER,M11_MISSION_VERSION,M11_MISSION_ACTOR,M11_MISSION_API,M11_MISSION_PAGE} from "./bo-m11-mission-contract";
import {handleBoMissionCompletionRequest} from "./bo-mission-completion-facade";
import {handleBoOperationalReadRequest} from "./bo-read-handler";
import {boProductionMissionSession} from "./workspace-adapters/session";
import {reopenBoMissionCompletion} from "./bo-mission-completion-client";
import type {BoAccessRequest} from "./bo-core";
const id=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),other=id(2),assignment=id(3),actor=id(4),manager=id(5),student=id(6),mission=id(7),eventId=id(8);
const host="bo.pinohouse.art",origin="https://"+host,base=M11_MISSION_API+"/"+assignment,coreBase=base.slice(8),q="?centerId="+center,execution=base+"/execution"+q,history=base+"/completion-history"+q+"&limit=100&offset=0",reopen=base+"/reopen";
const config={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",BO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const marker={[M11_MISSION_MARKER]:M11_MISSION_VERSION,[M11_MISSION_ACTOR]:actor};
const key="pap2706-mission-reopen-synthetic-001",reason="Synthetic evidence requires correction",body={centerId:center,expectedVersion:1,reason};
const stamp="2026-12-12T00:00:00Z",closed={assignmentId:assignment,centerId:center,assignmentStatus:"ASSIGNED",executionStatus:"COMPLETED",executionVersion:1,updatedAt:stamp,updatedByUserId:actor},opened={...closed,executionStatus:"IN_PROGRESS",executionVersion:2};
const event={id:eventId,assignmentId:assignment,centerId:center,version:2,action:"REOPEN",source:"BO",statusBefore:"COMPLETED",statusAfter:"IN_PROGRESS",actorUserId:actor,reason,occurredAt:stamp};
const row={id:assignment,centerId:center,studentId:student,missionId:mission,missionCodeSnapshot:"SYNTHETIC",missionNameSnapshot:"Synthetic",contextKey:"class:2026-12-12",contextLabel:null,status:"ASSIGNED",assignedAt:stamp,assignedByUserId:actor,updatedAt:stamp,updatedByUserId:actor,cancelledAt:null,cancelledReason:null,version:1};
function req(p:string,method="GET",extra:Record<string,string>={},payload:unknown=body){return new Request(origin+p,{method,headers:{host,cookie:"pino_staff_password_session=synthetic","sec-fetch-site":"same-origin",...marker,...(method==="POST"?{origin,"content-type":"application/json","idempotency-key":key}:{}),...extra},...(method==="POST"?{body:JSON.stringify(payload)}:{})});}
test("PAP-2706 Mission exact native page, scoped read and single Reopen; no generic Assignment writer",()=>{
 for(const p of [M11_MISSION_PAGE,M11_MISSION_PAGE+q,M11_MISSION_PAGE+q+"&record="+assignment])assert.equal(decideM11ShellRequest(req(p),config).kind,"bo-native",p);
 for(const p of [M11_MISSION_API+q,base+q,execution,history,base+"/history"+q+"&limit=20",base+"/diaries"+q+"&offset=0&limit=100","/api/bo/learners"+q+"&limit=100&beforeStudentId="+student])assert.equal(decideM11ShellRequest(req(p),config).kind,"bo-native-api",p);
 assert.equal(decideM11ShellRequest(req(reopen,"POST"),config).kind,"bo-native-api");
 for(const p of [base,base+"/execution",execution+"&actorId="+actor,history+"&offset=1",base+"/history"+q+"&cursor=bad",base+"/diaries"+q+"&limit=101",M11_MISSION_PAGE+q+"&fixture=1",M11_MISSION_PAGE+q+"&record=bad",base+"/reopen"+q])assert.equal(decideM11ShellRequest(req(p),config).kind,"deny",p);
 for(const p of [M11_MISSION_API,base,base+"/cancel",base+"/execution",base+"/reopen/extra"])assert.equal(decideM11ShellRequest(req(p,"POST"),config).kind,"deny",p);
 assert.equal(decideM11ShellRequest(req(reopen,"POST",{origin:"https://other.invalid"}),config).kind,"deny");
 assert.equal(decideM11ShellRequest(req(execution,"GET",{[M11_MISSION_ACTOR]:"bad"}),config).kind,"deny");
 const legacy=new Request(origin+base+q,{headers:{host,"sec-fetch-site":"same-origin"}});
 assert.equal(decideM11ShellRequest(legacy,config).kind,"legacy");
});
test("PAP-2706 native C1 BFF exact Staff, selected Center, actor, manage grant and CAS; post-write denial is unknown not retryable",async()=>{
 let permissions=["team.bo.access","student.mission_assignment.view","student.mission_assignment.manage"],result:unknown=closed,lateDeny=false,written=false;
 const calls:BoAccessRequest[]=[];
 const env={...config,PINO_BO_CORE:{async executeWithStaffPassword(r:BoAccessRequest,t:string){
  assert.equal(t,"synthetic");calls.push(r);
  if(r.path==="context")return {status:200,requestId:"ctx",body:{data:{surface:"BO",entitled:true,userId:actor,email:"synthetic@example.invalid",staffMemberId:manager,displayName:"Synthetic",permissionKeys:lateDeny&&written?["team.bo.access"]:permissions}}};
  if(r.path==="centers")return {status:200,requestId:"centers",body:{data:[{id:center,displayName:"Center"}]}};
  assert.deepEqual(r.resource,{centerId:center});if(r.method==="POST"){written=true;assert.deepEqual(r.body,body);assert.equal(r.idempotencyKey,key);}
  return {status:200,requestId:"c1",body:{data:result}};
 }}};
 const run=(p:string,m="GET",extra:Record<string,string>={},payload:unknown=body,e=env)=>handleBoMissionCompletionRequest(req(p,m,extra,payload),e,p.split("?")[0]!.slice(8));
 const get=await run(execution);assert.equal(get.status,200);assert.deepEqual((await get.json()).data,closed);
 calls.length=0;result=[event];assert.equal((await run(history)).status,200);assert.equal(calls.filter(r=>r.path.startsWith(coreBase)).length,1);
 result=opened;calls.length=0;assert.equal((await run(reopen,"POST")).status,200);assert.equal(calls.filter(r=>r.method==="POST").length,1);
 permissions=["team.bo.access","student.mission_assignment.view"];calls.length=0;assert.equal((await run(reopen,"POST")).status,403);assert.equal(calls.some(r=>r.method==="POST"),false);
 permissions.push("student.mission_assignment.manage");calls.length=0;assert.equal((await run(reopen,"POST",{}, {...body,centerId:other})).status,403);assert.equal(calls.some(r=>r.method==="POST"),false);
 assert.equal((await run(reopen,"POST",{}, {...body,actorId:actor})).status,400);
 assert.equal((await run(execution,"GET",{[M11_MISSION_ACTOR]:other})).status,403);
 result={...closed,centerId:other};assert.equal((await run(execution)).status,502);
 result=opened;written=false;lateDeny=true;calls.length=0;assert.equal((await run(reopen,"POST")).status,503);assert.equal(calls.filter(r=>r.method==="POST").length,1);
 lateDeny=false;calls.length=0;assert.equal((await run(execution,"GET",{},body,{...env,BO_PRODUCTION_NATIVE_BE:"disabled"})).status,404);assert.equal(calls.length,0);
});
test("PAP-2706 existing Mission reads preserve legacy admission, native projection requires independent learner grants and forwards cursor",async()=>{
 let permissions=["team.bo.access","student.mission_assignment.view","student.profile.view","membership.subscription.view"],result:unknown=[row];
 const calls:BoAccessRequest[]=[];
 const env={...config,PINO_BO_CORE:{async executeWithStaffPassword(r:BoAccessRequest,t:string){
  assert.equal(t,"synthetic");calls.push(r);
  if(r.path==="context")return {status:200,requestId:"ctx",body:{data:{surface:"BO",entitled:true,userId:actor,email:"synthetic@example.invalid",staffMemberId:manager,displayName:"Synthetic",permissionKeys:permissions}}};
  if(r.path==="centers")return {status:200,requestId:"centers",body:{data:[{id:center,displayName:"Center"}]}};
  return {status:200,requestId:"read",body:{data:result}};
 }}};
 const run=(p:string)=>handleBoOperationalReadRequest(req(p),env,p.split("?")[0]!.slice(8));
 let r=await run(M11_MISSION_API+q);assert.equal(r.status,200);assert.deepEqual((await r.json()).data,[row]);
 result=[{...row,centerId:other}];assert.equal((await run(M11_MISSION_API+q)).status,502);
 result=row;assert.equal((await run(base+q)).status,200);
 result=[{id:student,displayName:"Synthetic",privateField:"NEVER_ECHO"}];calls.length=0;
 r=await run("/api/bo/learners"+q+"&limit=100&beforeStudentId="+student);assert.equal(r.status,200);assert.deepEqual((await r.json()).data,[{id:student,displayName:"Synthetic"}]);
 assert.deepEqual(calls.filter(r=>r.path==="learners"),[{method:"GET",path:"learners",resource:{centerId:center},body:{limit:100,beforeStudentId:student}}]);
 permissions=["team.bo.access","student.mission_assignment.view","student.profile.view"];calls.length=0;assert.equal((await run("/api/bo/learners"+q+"&limit=100")).status,403);assert.equal(calls.some(r=>r.path==="learners"),false);
});
test("PAP-2706 actor-bound transport retains one verified Reopen flow, blocks cross-Center body and generic writes",async()=>{
 const calls:string[]=[];let grant=["team.bo.access","student.mission_assignment.view","student.mission_assignment.manage"];
 const fetcher:typeof fetch=async(input,init)=>{const u=new URL(String(input));calls.push(u.pathname);
  if(u.pathname==="/api/bo/context")return Response.json({data:{surface:"BO",entitled:true,userId:actor,permissionKeys:grant}});
  if(u.pathname==="/api/bo/centers")return Response.json({data:[{id:center,displayName:"Center"}]});
  const h=new Headers(init?.headers);assert.equal(h.get(M11_MISSION_MARKER),M11_MISSION_VERSION);assert.equal(h.get(M11_MISSION_ACTOR),actor);
  if(u.pathname.endsWith("/reopen")){assert.deepEqual(JSON.parse(String(init?.body)),body);return Response.json({data:opened});}
  if(u.pathname.endsWith("/completion-history"))return Response.json({data:[event]});
  return Response.json({data:opened});
 };
 const s=boProductionMissionSession(origin,fetcher,{id:center,source:"centers"},actor),signal=new AbortController().signal;
 await assert.rejects(s.transport(execution));assert.equal(calls.length,0);await s.refresh(signal);
 const out=await reopenBoMissionCompletion({centerId:center,assignmentId:assignment,expectedVersion:1,reason,idempotencyKey:key},s.transport,signal);assert.equal(out.state,"verified");
 assert.equal(calls.filter(p=>p.endsWith("/reopen")).length,1);
 const before=calls.length;
 await assert.rejects(s.transport(reopen,{method:"POST",headers:{"content-type":"application/json","idempotency-key":key},body:JSON.stringify({...body,centerId:other})}));
 await assert.rejects(s.transport(base+"/cancel",{method:"POST"}));await assert.rejects(s.transport(execution.replace(center,other)));
 assert.equal(calls.length,before);grant=["team.bo.access","student.mission_assignment.view"];await s.refresh(signal);
 await assert.rejects(s.transport(reopen,{method:"POST",headers:{"content-type":"application/json","idempotency-key":key},body:JSON.stringify(body)}));s.dispose();
 const v=readFileSync("app/bo/missions/BoMissionsTdd.tsx","utf8");assert.match(v,/boProductionMissionSession/);assert.match(v,/sessionStorage.setItem/);assert.match(v,/assignmentId:target.id,expectedVersion:reopenVersion/);
});
