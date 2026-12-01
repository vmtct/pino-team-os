import test from "node:test";
import assert from "node:assert/strict";
import {decodeEvidenceList,decodeEvidenceFacadePage} from "./bo-timekeeping-evidence-runtime";
const center="01912345-6789-7abc-8def-0123456789ad",session="01912345-6789-7abc-8def-0123456789ab",staff="01912345-6789-7abc-8def-0123456789ac",actor="01912345-6789-7abc-8def-0123456789ae";
const at="2026-11-30T01:00:00.000Z",corrected="2026-11-30T01:01:00.000Z";
const row={session:{id:session,staff:{id:staff,displayLabel:"Synthetic staff"},centerId:center,workDate:"2026-11-30",assignmentId:null,assignment:null,status:"OPEN",recorded:{checkInAt:at,checkOutAt:null},effective:{checkInAt:corrected,checkOutAt:null}},evidenceReceiptState:"BOUND_RECEIPT",missingReason:null,createdAt:at,createdBy:actor,updatedAt:at,updatedBy:null};
function page(rows:unknown[]=[row]){return {data:{data:rows,nextCursor:null,summary:{totalSessions:rows.length,openSessions:rows.length,closedSessions:0}}};}
test("exact scope and recorded/effective receipt semantics",()=>{const result=decodeEvidenceList(page(),center,25);assert.equal(result.rows[0]?.checkInAt,corrected);assert.equal(result.rows[0]?.recorded.checkInAt,at);assert.equal(result.rows[0]?.createdBy,actor);assert.equal(result.rows[0]?.updatedBy,null);assert.equal(result.rows[0]?.mediaPath,"/api/bo/workforce/timekeeping/"+session+"/photo/"+staff+"/media?centerId="+center);assert.equal(result.rows[0]?.state,"BOUND_RECEIPT");});
test("missing/expired/deletion never construct media path",()=>{for(const state of ["MISSING_EVIDENCE","DELETED","RETENTION_EXPIRED","DELETE_PENDING"]){const r=decodeEvidenceList(page([{...row,evidenceReceiptState:state,missingReason:state==="MISSING_EVIDENCE"?"CAMERA_DENIED":null}]),center,25);assert.equal(r.rows[0]?.mediaPath,null);}assert.deepEqual(decodeEvidenceList(page([]),center,25).rows,[]);});
test("foreign scope duplicate IDs malformed audit clocks or unknown state fail",()=>{for(const data of [page([{...row,session:{...row.session,centerId:staff}}]),page([row,row]),page([{...row,createdBy:"fake"}]),page([{...row,evidenceReceiptState:"BOUND"}]),page([{...row,session:{...row.session,workDate:"2026-02-30"}}]),page([{...row,session:{...row.session,status:"CLOSED"}}]),page([{...row,missingReason:"unexpected"}])])assert.throws(()=>decodeEvidenceList(data,center,25));});

const outAt="2026-11-30T05:00:00.000Z",bound="2026-11-30T05:01:00.000Z";
const closedRow={...row,session:{...row.session,status:"CLOSED",recorded:{checkInAt:at,checkOutAt:outAt},effective:{checkInAt:corrected,checkOutAt:outAt}},checkInBoundAt:at,checkoutEvidence:{evidenceReceiptState:"BOUND_RECEIPT",missingReason:null,boundAt:bound,objectKey:"private-not-for-browser"}};
const closedPage=(r:unknown)=>({data:{data:[r],nextCursor:null,summary:{totalSessions:1,openSessions:0,closedSessions:1}}});
test("PAP-2495 dual phase preserves recorded/effective clocks and sanitizes exact checkout evidence",()=>{
 const result=decodeEvidenceList(closedPage(closedRow),center,25);
 const r=result.rows[0]!;
 assert.equal(r.checkInBoundAt,at);assert.equal(r.checkOutAt,outAt);
 assert.equal(r.checkoutEvidence?.boundAt,bound);
 assert.equal(r.checkoutEvidence?.mediaPath,"/api/bo/workforce/timekeeping/"+session+"/photo/"+staff+"/media?centerId="+center+"&phase=CHECK_OUT");
 assert.equal(r.mediaPath,"/api/bo/workforce/timekeeping/"+session+"/photo/"+staff+"/media?centerId="+center);
 assert(!JSON.stringify(result).includes("private-not-for-browser"));
 const scope={centerId:center,workDate:"2026-11-30",page:1,limit:25};
 assert.deepEqual(decodeEvidenceFacadePage({data:result},scope),result);
 for(const mediaPath of [r.mediaPath,"https://foreign.example",r.checkoutEvidence!.mediaPath!.replace(center,staff)]){
  assert.throws(()=>decodeEvidenceFacadePage({data:{...result,rows:[{...r,checkoutEvidence:{...r.checkoutEvidence,mediaPath}}]}},scope));
 }
});
test("PAP-2495 distinguishes legacy, OPEN, missing and expired checkout",()=>{
 assert.equal("checkoutEvidence" in decodeEvidenceList(page(),center,25).rows[0]!,false);
 const open={...row,checkInBoundAt:at,checkoutEvidence:null};
 assert.equal(decodeEvidenceList(page([open]),center,25).rows[0]?.checkoutEvidence,null);
 for(const state of ["MISSING_EVIDENCE","DELETED","RETENTION_EXPIRED","DELETE_PENDING"]){
  const r={...closedRow,checkoutEvidence:{evidenceReceiptState:state,missingReason:state==="MISSING_EVIDENCE"?"CAPTURE_PENDING":null,boundAt:state==="MISSING_EVIDENCE"?null:bound}};
  const out=decodeEvidenceList(closedPage(r),center,25).rows[0]?.checkoutEvidence;
  assert.equal(out?.state,state);assert.equal(out?.mediaPath,null);
 }
 for(const invalid of [{...closedRow,checkoutEvidence:null},{...closedRow,checkoutEvidence:undefined},{...closedRow,checkInBoundAt:undefined},{...closedRow,checkoutEvidence:{...closedRow.checkoutEvidence,boundAt:null}},{...closedRow,checkoutEvidence:{...closedRow.checkoutEvidence,missingReason:"unexpected"}}])assert.throws(()=>decodeEvidenceList(closedPage(invalid),center,25));
 assert.throws(()=>decodeEvidenceList(page([{...open,checkoutEvidence:closedRow.checkoutEvidence}]),center,25));
 assert.throws(()=>decodeEvidenceList(page([{...row,checkInBoundAt:at}]),center,25));
});
