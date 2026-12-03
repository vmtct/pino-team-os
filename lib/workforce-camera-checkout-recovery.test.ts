import assert from "node:assert/strict";
import test from "node:test";
import {CameraCheckoutRecapture,selectCheckoutRecovery} from "./workforce-camera-checkout-recovery";
import type {TimekeepingSession} from "./workforce-api";
import type {PhotoState} from "./workforce-camera-recapture";
const row:TimekeepingSession={id:"019d9881-1025-7000-8000-000000000003",centerId:"019d9881-1025-7000-8000-000000000001",assignmentId:"019d9881-1025-7000-8000-000000000002",workDate:"2026-11-29",status:"CLOSED",checkInAt:"2026-11-29T01:00:00Z",checkOutAt:"2026-11-29T05:00:00Z"};
const second={...row,id:"019d9881-1025-7000-8000-000000000004"};
const photo={kind:"photo" as const,mimeType:"image/jpeg" as const,bytes:new ArrayBuffer(128)};
const keys={upload:"checkout-recovery-0001",missing:"checkout-missing-0001"};
function fixture(){
 const calls:string[]=[];let rows=[row];let state:PhotoState={sessionId:row.id,photoEvidenceStatus:"MISSING_EVIDENCE",missingReason:"CAPTURE_PENDING"};
 const deps={history:async()=>rows,status:async(id:string)=>{assert.equal(id,row.id);return state;},upload:async(id:string,_p:typeof photo,key:string)=>{assert.equal(id,row.id);assert.equal(key,keys.upload);calls.push("upload:"+key);state={sessionId:id,photoEvidenceStatus:"BOUND",missingReason:null};return {sessionId:id,status:"BOUND" as const};},missing:async(id:string,reason:string,key:string)=>{assert.equal(id,row.id);assert.equal(key,keys.missing);calls.push("missing:"+key);state={sessionId:id,photoEvidenceStatus:"MISSING_EVIDENCE",missingReason:reason};return {sessionId:id,status:"MISSING_EVIDENCE" as const};}};
 return {calls,deps,setRows:(next:TimekeepingSession[])=>{rows=next},setState:(next:PhotoState)=>{state=next}};
}
test("PAP-2495 exact explicit history or unique current-day checkout only",()=>{
 assert.equal(selectCheckoutRecovery([row],row.centerId,{workDate:row.workDate}),row);
 assert.equal(selectCheckoutRecovery([row,second],row.centerId,{workDate:row.workDate}),null);
 assert.equal(selectCheckoutRecovery([row,second],row.centerId,{id:second.id}),second);
 assert.equal(selectCheckoutRecovery([row,row],row.centerId,{id:row.id}),null);
 assert.equal(selectCheckoutRecovery([{...row,status:"OPEN",checkOutAt:null}],row.centerId,{id:row.id}),null);
 assert.equal(selectCheckoutRecovery([row],second.id,{id:row.id}),null);
});
test("PAP-2495 reload recovery performs evidence only with exact closed history and coalesced retry",async()=>{
 const f=fixture();const a=new CameraCheckoutRecapture(row,photo,keys,f.deps);
 const p=a.submit(),q=a.submit();assert.equal(p,q);assert.equal((await p).outcome,"BOUND");assert.equal((await a.submit()).outcome,"BOUND");assert.deepEqual(f.calls,["upload:"+keys.upload]);
});
test("PAP-2495 absent duplicate foreign or changed closed history fails before evidence write",async()=>{
 for(const rows of [[],[row,row],[second],[{...row,centerId:second.id}],[{...row,checkOutAt:"2026-11-29T06:00:00Z"}],[{...row,assignmentId:second.id}],[{...row,status:"OPEN" as const,checkOutAt:null}]]){
  const f=fixture();f.setRows(rows);const a=new CameraCheckoutRecapture(row,photo,keys,f.deps);await assert.rejects(a.submit(),/changed/);assert.equal(a.mayHaveSent,false);assert.deepEqual(f.calls,[]);
 }
});
test("PAP-2495 bound/deleted and malformed status never writes",async()=>{
 for(const status of ["BOUND","DELETED"] as const){const f=fixture();f.setState({sessionId:row.id,photoEvidenceStatus:status,missingReason:null});assert.equal((await new CameraCheckoutRecapture(row,photo,keys,f.deps).submit()).outcome,status);assert.deepEqual(f.calls,[]);}
 const f=fixture();f.setState({sessionId:second.id,photoEvidenceStatus:"BOUND",missingReason:null});await assert.rejects(new CameraCheckoutRecapture(row,photo,keys,f.deps).submit(),/scope/);assert.deepEqual(f.calls,[]);
});
test("PAP-2495 failed upload is audited and retry never changes keys",async()=>{
 const f=fixture();const upload=f.deps.upload;let first=true;f.deps.upload=async(...args)=>{if(first){first=false;f.calls.push("upload:"+args[2]);throw Error("failed");}return upload(...args)};
 const a=new CameraCheckoutRecapture(row,photo,keys,f.deps);assert.equal((await a.submit()).outcome,"MISSING_EVIDENCE");assert.equal((await a.submit()).outcome,"BOUND");assert.deepEqual(f.calls,["upload:"+keys.upload,"missing:"+keys.missing,"upload:"+keys.upload]);
});
test("PAP-2495 lost receipt reconciles BOUND; changed scope after failure cannot audit or retry",async()=>{
 const f=fixture();const upload=f.deps.upload;f.deps.upload=async(...args)=>{await upload(...args);throw Error("lost");};assert.equal((await new CameraCheckoutRecapture(row,photo,keys,f.deps).submit()).outcome,"BOUND");assert.deepEqual(f.calls,["upload:"+keys.upload]);
 const g=fixture();g.deps.upload=async()=>{g.calls.push("upload");g.setRows([]);throw Error("failed");};const a=new CameraCheckoutRecapture(row,photo,keys,g.deps);await assert.rejects(a.submit(),/changed/);assert.equal(a.mayHaveSent,true);await assert.rejects(a.submit(),/changed/);assert.deepEqual(g.calls,["upload"]);
});
