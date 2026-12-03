import test from "node:test";
import assert from "node:assert/strict";
import {runtimeEvidenceMediaPath,runtimeEvidenceRecord,selectedRuntimeEvidence,type RuntimeEvidenceRow} from "../app/bo/workforce/timekeeping/check-in-evidence-runtime-presentation";
const center="01912345-6789-7abc-8def-0123456789ad",id="01912345-6789-7abc-8def-0123456789ab",staff="01912345-6789-7abc-8def-0123456789ac",at="2026-11-30T01:00:00.000Z";
const path="/api/bo/workforce/timekeeping/"+id+"/photo/"+staff+"/media?centerId="+center;
const row:RuntimeEvidenceRow={id,staffId:staff,centerId:center,workDate:"2026-11-30",name:"Synthetic",assignment:null,checkInAt:at,checkOutAt:null,recorded:{checkInAt:at,checkOutAt:null},effective:{checkInAt:at,checkOutAt:null},state:"BOUND_RECEIPT",evidence:"Receipt",missingReason:null,createdAt:at,createdBy:null,updatedAt:at,updatedBy:null,mediaPath:path};
const page={rows:[row],nextCursor:null,total:1,open:1,closed:0};
test("runtime record uses approved 11 fields without media locator",()=>{const r=runtimeEvidenceRecord(row);assert.deepEqual(Object.keys(r),["id","name","workDate","assignment","checkInAt","checkOutAt","evidence","missingReason","createdAt","createdBy","updatedAt","updatedBy"]);assert.equal(r.evidence,"Receipt");assert(!JSON.stringify(r).includes("/api/"));});
test("selected row and media are exact Center/session scoped",()=>{assert.equal(selectedRuntimeEvidence(page,center,id),row);assert.equal(selectedRuntimeEvidence(page,staff,id),null);assert.equal(selectedRuntimeEvidence({...page,rows:[row,row]},center,id),null);assert.equal(runtimeEvidenceMediaPath(row,center),path);assert.equal(runtimeEvidenceMediaPath({...row,mediaPath:"https://evil.example"},center),null);assert.equal(runtimeEvidenceMediaPath({...row,state:"RETENTION_EXPIRED"},center),null);assert.equal(runtimeEvidenceMediaPath(row,staff),null);});

test("PAP-2495 runtime two-phase evidence keeps 11 fields and never aliases the other phase",()=>{
 const end="2026-11-30T05:00:00.000Z",bound="2026-11-30T05:01:00.000Z";
 const both:RuntimeEvidenceRow={...row,checkOutAt:end,recorded:{...row.recorded,checkOutAt:end},effective:{...row.effective,checkOutAt:end},checkInBoundAt:at,checkoutEvidence:{state:"BOUND_RECEIPT",evidence:"Đã ghi nhận ảnh",missingReason:null,boundAt:bound,mediaPath:path+"&phase=CHECK_OUT"}};
 assert.equal(runtimeEvidenceMediaPath(both,center,"CHECK_OUT"),path+"&phase=CHECK_OUT");
 assert.equal(runtimeEvidenceMediaPath(both,center),path);
 assert.equal(runtimeEvidenceMediaPath(row,center,"CHECK_OUT"),null);
 assert.equal(runtimeEvidenceMediaPath({...both,checkoutEvidence:{...both.checkoutEvidence!,mediaPath:path}},center,"CHECK_OUT"),null);
 assert.equal(runtimeEvidenceMediaPath({...both,checkoutEvidence:{...both.checkoutEvidence!,state:"DELETED"}},center,"CHECK_OUT"),null);
 assert.equal(runtimeEvidenceMediaPath(both,staff,"CHECK_OUT"),null);
 const r=runtimeEvidenceRecord(both);assert.equal(r.evidence,"Vào: Receipt · Ra: Đã ghi nhận ảnh");assert.deepEqual(Object.keys(r),Object.keys(runtimeEvidenceRecord(row)));
 assert(!JSON.stringify(r).includes("/api/"));
 const missing=runtimeEvidenceRecord({...both,missingReason:"CAMERA_DENIED",checkoutEvidence:{state:"MISSING_EVIDENCE",evidence:"Thiếu ảnh",missingReason:"UPLOAD_FAILED",boundAt:null,mediaPath:null}});
 assert.equal(missing.missingReason,"Vào: CAMERA_DENIED · Ra: UPLOAD_FAILED");
});
