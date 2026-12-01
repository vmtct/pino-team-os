import assert from "node:assert/strict";
import test from "node:test";
import {defaultTable,display} from "./bo-registration";
import {checkInEvidenceModule,createCheckInEvidenceFixture,evidenceRecord} from "../app/bo/workforce/timekeeping/check-in-evidence-presentation";
test("PAP-1612 approved 11 read-only fields retain exact order",()=>{
 const fields=checkInEvidenceModule.fields;
 assert.deepEqual(fields.map(f=>f.label),["Ngày công","Nhân viên","Ca phân công","Check-in Time","Check-out Time","Bằng chứng ảnh","Lý do thiếu ảnh","Created Time","Created by (User)","Last Modified Time","Last Modified By (User)"]);
 assert.equal(fields.every(f=>f.readonly),true);
 assert.deepEqual(defaultTable(fields).visible,fields.map(f=>f.key));
 const row=evidenceRecord(createCheckInEvidenceFixture());assert.equal(fields.every(f=>f.key in row),true);
});
test("PAP-1612 fixture and unknown audit facts remain isolated and truthful",()=>{
 const a=createCheckInEvidenceFixture(),b=createCheckInEvidenceFixture();a.staffName="changed";assert.equal(b.staffName,"Nhân viên mẫu");
 const both=evidenceRecord(b);assert.equal(both.evidence,"Vào: Đã có ảnh · Ra: Đã có ảnh");assert.equal(both.missingReason,null);assert.equal(both.checkOutAt,"28/11/2026 · 21:00");
 const missing=evidenceRecord({...b,state:"MISSING_EVIDENCE",missingReason:"Camera vào ca lỗi",checkoutEvidence:{state:"MISSING_EVIDENCE",capturedAt:null,missingReason:"Camera ra ca lỗi"}});assert.equal(missing.evidence,"Vào: Thiếu ảnh · Ra: Thiếu ảnh");assert.equal(missing.missingReason,"Vào: Camera vào ca lỗi · Ra: Camera ra ca lỗi");
 for(const key of ["createdAt","createdBy","updatedAt","updatedBy"])assert.equal(display(missing[key]),"—");
 for(const state of ["BOUND","DELETED"] as const){const row=evidenceRecord({...b,state,checkoutEvidence:undefined});assert.equal(row.evidence,state==="BOUND"?"Đã có ảnh":"Đã xóa ảnh");assert.equal(row.missingReason,null);assert.equal("photoUrl" in row,false);}
});
