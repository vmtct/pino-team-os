import test from "node:test";
import assert from "node:assert/strict";
import {createStaffMissionCommandCandidate,type StaffMissionCommand} from "./staff-mission-command-candidate";
import {handleStaffMissionCandidate} from "./staff-mission-bff-candidate";
import type {BoAccessRequest} from "./bo-core";
const id=(n:number)=>"01990000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),mission=id(3),staff=id(4),assignment=id(5),missionZero=id(6),assignmentZero=id(7);
const base="learning/staff-mission-assignments",at="2026-11-29T00:00:00.000Z";
type Row={id:string;missionId:string;missionCode:string;missionName:string;plsValueSnapshot:number;status:"ASSIGNED"|"COMPLETED"|"CANCELLED";version:number;assignedAt:string;updatedAt:string;staffMemberId:string;staffDisplayLabel:string;cancelWindowOpen:boolean};
function bridge(){
 const rows=new Map<string,Row>(),receipts=new Map<string,{fingerprint:string;data:unknown}>();
 const calls:{surface:"BO"|"TOS";request:BoAccessRequest}[]=[];
 let denyReads=false,denyWrites=false;
 const result=(data:unknown,status=200)=>({status,body:{data},requestId:"synthetic-bridge"});
 const bind=(surface:"BO"|"TOS")=>({async executeWithStaffPassword(request:BoAccessRequest,token:string){
  assert.equal(token,"synthetic-"+surface);
  calls.push({surface,request});
  const body=(request.body??{}) as Record<string,unknown>;
  assert.equal(surface==="BO"?request.resource?.centerId:body.centerId,center);
  if(request.method==="GET"){
   if(denyReads)return result(null,403);
   const detail=request.path===base?null:request.path.slice(base.length+1);
   return result({items:[...rows.values()].filter(row=>detail===null||row.id===detail).sort((a,b)=>a.id.localeCompare(b.id)),nextCursor:null});
  }
  if(denyWrites)return result(null,403);
  const key=request.idempotencyKey!;const fingerprint=JSON.stringify([surface,request]);
  const old=receipts.get(key);
  if(old)return old.fingerprint===fingerprint?result(old.data):result(null,409);
  let data:unknown;
  if(request.path===base){
   assert.equal(surface,"TOS");
   const m=body.missionId;assert.ok(m===mission||m===missionZero);
   const aid=m===mission?assignment:assignmentZero;
   const row:Row={id:aid,missionId:m,missionCode:m===mission?"TRAIN":"ZERO",missionName:"Synthetic training",plsValueSnapshot:m===mission?60:0,status:"ASSIGNED",version:1,assignedAt:at,updatedAt:at,staffMemberId:staff,staffDisplayLabel:"Synthetic Staff",cancelWindowOpen:true};
   assert.equal(rows.has(aid),false);rows.set(aid,row);
   data={id:row.id,centerId:center,missionId:m,staffMemberId:staff,missionVersion:3,plsValueSnapshot:row.plsValueSnapshot,assignedAt:at,missionCode:row.missionCode,missionName:row.missionName};
  }else{
   const [,aid,verb]=request.path.slice(base.length).split("/");
   const row=rows.get(aid!);if(!row||row.version!==body.expectedVersion)return result(null,409);
   assert.equal(surface,verb==="cancel"?"TOS":"BO");
   const statusAfter=verb==="complete"?"COMPLETED":verb==="reopen"?"ASSIGNED":"CANCELLED";
   const next:Row={...row,status:statusAfter,version:row.version+1,cancelWindowOpen:false};
   rows.set(row.id,next);
   data={id:id(100+receipts.size),assignmentId:row.id,version:next.version,action:verb!.toUpperCase(),source:surface,statusBefore:row.status,statusAfter,reason:body.reason??null,occurredAt:at};
  }
  receipts.set(key,{fingerprint,data});return result(data);
 }});
 const env={APP_ENV:"staging",PINO_BO_CORE:bind("BO"),PINO_TOS_LEARNING_CORE:bind("TOS")};
 const run=createStaffMissionCommandCandidate(async(input,init)=>{
  const path=String(input);
  const surface=path.startsWith("/api/bo/")?"BO":"TOS";
  const origin=surface==="BO"?"https://bo.staging.pinohouse.art":"https://tos.staging.pinohouse.art";
  assert.equal(init?.credentials,"same-origin");assert.equal(init?.redirect,"error");
  const headers=new Headers(init?.headers);headers.set("cookie","pino_staff_password_session=synthetic-"+surface);
  if(init?.method==="POST")headers.set("origin",origin);
  const req=new Request(origin+path,{...init,headers});
  const prefix=surface==="BO"?"/api/bo/":"/api/tos-learning/";
  return handleStaffMissionCandidate(req,env,surface,new URL(req.url).pathname.slice(prefix.length));
 });
 return {run,calls,rows,receipts,denyReads:()=>{denyReads=true;},denyWrites:()=>{denyWrites=true;}};
}
const register:StaffMissionCommand={action:"REGISTER",centerId:center,missionId:mission,idempotencyKey:"bridge-register"};
const complete:StaffMissionCommand={action:"COMPLETE",centerId:center,assignmentId:assignment,expectedVersion:1,idempotencyKey:"bridge-complete"};
const reopen:StaffMissionCommand={action:"REOPEN",centerId:center,assignmentId:assignment,expectedVersion:2,reason:"Correct evidence",idempotencyKey:"bridge-reopen"};
test("actual client and BFF compose all four commands through synthetic Core binding",async()=>{
 const x=bridge();
 for(const c of [register,complete,reopen,{...register,missionId:missionZero,idempotencyKey:"bridge-zero"},{action:"CANCEL",centerId:center,assignmentId:assignmentZero,expectedVersion:1,idempotencyKey:"bridge-cancel"}] as const){
  assert.equal((await x.run(c)).state,"verified");
 }
 assert.equal(x.rows.get(assignment)?.status,"ASSIGNED");assert.equal(x.rows.get(assignment)?.cancelWindowOpen,false);
 assert.equal(x.rows.get(assignmentZero)?.status,"CANCELLED");
 assert.equal(x.receipts.size,5);
 assert.deepEqual(x.calls.filter(x=>x.request.method==="POST").map(x=>x.surface),["TOS","BO","BO","TOS","TOS"]);
 assert.equal(x.calls.length,10);
 const retry=await x.run(reopen);assert.equal(retry.state,"verified");assert.equal(x.receipts.size,5);assert.equal(x.calls.length,12);
});
test("stale CAS, denied write and revoked refresh never produce optimistic success",async()=>{
 const x=bridge();assert.equal((await x.run(register)).state,"verified");
 assert.equal((await x.run({...complete,expectedVersion:2})).state,"conflict");
 x.denyReads();assert.equal((await x.run(complete)).state,"receipt_only");
 assert.equal(x.rows.get(assignment)?.status,"COMPLETED");assert.equal(x.receipts.size,2);
 x.denyWrites();assert.equal((await x.run(reopen)).state,"denied");
 assert.equal(x.receipts.size,2);assert.equal(x.calls.filter(c=>c.request.method==="POST").length,4);
});
