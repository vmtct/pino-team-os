import test from "node:test";
import assert from "node:assert/strict";
import {createStaffTrainingRuntimeCandidate} from "./tos-staff-training-runtime-candidate";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={actorId:id(1),staffMemberId:id(2),centerId:id(3)};
const signal=()=>new AbortController().signal;
function fixture(){
 const calls:{url:string;init?:RequestInit}[]=[];let current:typeof scope|null=scope;
 const fetcher=(async(url:string,init?:RequestInit)=>{calls.push({url,init});return Response.json({data:{items:[],nextCursor:null}});}) as typeof fetch;
 const ports={loadScope:async()=>current,qualifications:async()=>[],nonce:()=>id(10),fetcher,factory:{} as IDBFactory};
 return {calls,ports,drift:()=>{current={...scope,centerId:id(9)};},revoke:()=>{current=null;}};
}
test("browser adapter pins exact same-origin URL, identity headers and request options",async()=>{
 const f=fixture(),h=createStaffTrainingRuntimeCandidate(scope,f.ports),s=signal();
 await h.reader.catalog(s,50,id(8));await h.reader.assignments(s);
 assert.equal(f.calls[0]?.url,"/api/tos-learning/learning/staff-mission-catalog?centerId="+scope.centerId+"&limit=50&afterId="+id(8));
 assert.equal(f.calls[1]?.url,"/api/tos-learning/learning/staff-mission-assignments?centerId="+scope.centerId+"&limit=50");
 assert.deepEqual(f.calls[0]?.init,{method:"GET",headers:{"x-pino-expected-actor":scope.actorId,"x-pino-expected-staff":scope.staffMemberId},body:undefined,credentials:"same-origin",cache:"no-store",redirect:"error",signal:s});
});
test("scope drift and revocation deny reads before dispatch",async()=>{
 const f=fixture(),h=createStaffTrainingRuntimeCandidate(scope,f.ports);f.drift();await assert.rejects(h.reader.catalog(signal()));f.revoke();await assert.rejects(h.reader.assignments(signal()));assert.equal(f.calls.length,0);
});
test("scope drift during fetch discards response and historical qualifications stay self scoped",async()=>{
 const f=fixture(),h=createStaffTrainingRuntimeCandidate(scope,{...f.ports,fetcher:(async()=>{f.drift();return Response.json({data:{items:[],nextCursor:null}});}) as typeof fetch});
 await assert.rejects(h.reader.catalog(signal()));
 const q=fixture(),other=createStaffTrainingRuntimeCandidate(scope,{...q.ports,qualifications:async()=>[{id:id(4),staffMemberId:id(9),qualificationCode:"QA",sourceAssignmentId:id(5),status:"ACTIVE",grantedAt:"2026-12-02T00:00:00.000Z",expiresAt:null}]});
 await assert.rejects(other.qualifications(signal()));
});
