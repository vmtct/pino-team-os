import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
const b=await build({stdin:{contents:'export * from "./lib/bill-pii-m1-fixture.ts"; export {projectBillTable} from "./app/bo/bills/schema.ts"; export {billRow} from "./app/ho/billing/bills/schema.ts"; export {canVoidBill} from "./lib/ho-bills-contract.ts";',resolveDir:process.cwd(),sourcefile:"pap2477-test.ts",loader:"ts"},bundle:true,write:false,platform:"node",format:"esm",logLevel:"silent"});
const {createBillPiiM1Fixture,BILL_PII_MOCK_ID,isLocalBillPiiReview,projectBillTable,billRow,canVoidBill}=await import("data:text/javascript;base64,"+Buffer.from(b.outputFiles[0].text).toString("base64"));
test("PAP-2477 BO and HO sample same explicit payer/student and paid ledger",()=>{
 const raw=createBillPiiM1Fixture();const f={...raw,bo:{...projectBillTable(raw.table),...raw.boOverrides},ho:{...billRow(raw.bill),...raw.hoOverrides}};assert.equal(f.bo.id,BILL_PII_MOCK_ID);assert.equal(f.ho.id,BILL_PII_MOCK_ID);
 assert.equal(f.bo.parent,f.ho.payer);assert.equal(f.bo.students,f.ho.students);assert.equal(f.bo.parent,"Nguyễn Phụ Huynh Mẫu");assert.equal(f.bo.students,"Học viên mẫu");
 assert.equal(f.bo.total,f.bill.netAmountMinor);assert.equal(f.bo.collected,f.bill.collectedAmountMinor);assert.equal(f.bo.balance,0);assert.equal(f.bill.paymentState,"PAID");assert.equal(canVoidBill(f.bill),false);
 assert.equal(f.studentLabel(f.bill.items[0].studentProfileId),f.ho.students);assert.equal(f.studentLabel("FOREIGN"),null);
});
test("PAP-2477 runtime projection and existing redaction remain unchanged before gates",()=>{
 const raw=createBillPiiM1Fixture();const f={...raw,bo:{...projectBillTable(raw.table),...raw.boOverrides},ho:{...billRow(raw.bill),...raw.hoOverrides}};
 assert.equal(projectBillTable(f.table).parent,"Đã ẩn");assert.equal(projectBillTable(f.table).students,"Đã ẩn");assert.equal(billRow(f.bill).payer,"Đã ẩn");
 assert.equal(f.table.payerDisplay.state,"REDACTED");assert.equal(f.table.students[0].display.label,null);
});
test("PAP-2477 review route and exact synthetic record only",()=>{
 const origin="http://desktop-isrdren:8800";
 for(const route of ["/bo/bills","/ho/billing/bills"]){assert.equal(isLocalBillPiiReview(origin,route,"","","null"),true);assert.equal(isLocalBillPiiReview(origin,route,"?record="+BILL_PII_MOCK_ID,"","null"),true);assert.equal(isLocalBillPiiReview(origin,route,"?record=foreign","","null"),false);assert.equal(isLocalBillPiiReview(origin,route,"?record="+BILL_PII_MOCK_ID+"&record="+BILL_PII_MOCK_ID,"","null"),false);}
 assert.equal(isLocalBillPiiReview("https://bo.staging.pinohouse.art","/bo/bills","","","null"),false);assert.equal(isLocalBillPiiReview(origin,"/bo/bills","","",origin),false);
});
