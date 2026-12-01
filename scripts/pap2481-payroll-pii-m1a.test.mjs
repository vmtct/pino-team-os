import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
const b=await build({stdin:{contents:'export * from "./lib/payroll-pii-m1-fixture.ts"; export {loadIncomeHistory,scopedIncomeDay,historicalDayRate,verifiedCompensationRows} from "./lib/bo-payroll-income-read.ts"; export {nativePeriodRow} from "./lib/bo-payroll-native-period-model.ts";',resolveDir:process.cwd(),sourcefile:"pap2481-test.ts",loader:"ts"},bundle:true,write:false,platform:"node",format:"esm",logLevel:"silent"});
const {createPayrollPiiM1Fixture,PAYROLL_PII_CENTER:C,PAYROLL_PII_PERIOD:P,PAYROLL_PII_STAFF:S,PAYROLL_PII_DAY:D,isLocalPayrollPiiReview,loadIncomeHistory,scopedIncomeDay,historicalDayRate,verifiedCompensationRows,nativePeriodRow}=await import("data:text/javascript;base64,"+Buffer.from(b.outputFiles[0].text).toString("base64"));
test("PAP-2481 one canonical fictional period and Staff snapshot across native views",async()=>{
 const f=createPayrollPiiM1Fixture(),list=(await f.periodApi.list(C)).data,detail=(await f.periodApi.get(C,P)).data,rollup=(await f.periodApi.staff(C,P)).data;
 assert.deepEqual(list.data[0],detail);assert.equal(nativePeriodRow(detail,rollup,C,"Cần Thơ · Mẫu").finalized,36000);
 const income=await loadIncomeHistory(C,P,S,0,f.periodApi);
 assert.equal(income.current.staff.staffName,"Nhân sự mẫu");assert.equal(income.current.staff.amountMinor,36000);assert.equal(income.current.staff.preview.amountMinor,36000);
 assert.equal(income.financialCapabilities.canManageSettlement,false);assert.equal(list.canCreate,false);assert.equal(detail.canEdit,false);
});
test("PAP-2481 full fictional private rates require distinct authorized read and exact snapshot",async()=>{
 const f=createPayrollPiiM1Fixture(),income=await loadIncomeHistory(C,P,S,0,f.periodApi),day=scopedIncomeDay(income.current,D);
 assert.equal(historicalDayRate(day,null),null);const rates=verifiedCompensationRows(await f.compensation(S,C),S);assert.equal(historicalDayRate(day,rates),36000);
 assert.equal(historicalDayRate(day,[{...rates[0],version:2}]),null);
 const denied=createPayrollPiiM1Fixture("denied");assert.equal((await loadIncomeHistory(C,P,S,0,denied.periodApi)).current.staff.amountMinor,36000);await assert.rejects(denied.compensation(S,C),/denied/);
});
test("PAP-2481 fixture rejects foreign Center/record/Staff/paging and has no writer",async()=>{
 const f=createPayrollPiiM1Fixture();
 await assert.rejects(f.periodApi.list("FOREIGN"),/scope mismatch/);
 await assert.rejects(f.periodApi.get(C,"FOREIGN"),/scope mismatch/);
 await assert.rejects(f.periodApi.incomeHistory(C,P,"FOREIGN"),/scope mismatch/);
 await assert.rejects(f.periodApi.staff(C,P,1),/scope mismatch/);
 await assert.rejects(f.compensation(S,"FOREIGN"),/scope mismatch/);
 await assert.rejects(f.compensation("FOREIGN",C),/scope mismatch/);
 await assert.rejects(f.periodApi.preview(C,P,S),/read-only/);
 assert.deepEqual(Object.keys(f.periodApi).sort(),["get","history","incomeHistory","list","preview","staff"]);
});
test("PAP-2481 exact local opaque route only",()=>{
 const o="http://desktop-isrdren:8800",r="/bo/payroll-periods";
 assert.equal(isLocalPayrollPiiReview(o,r,"","","null"),true);
 assert.equal(isLocalPayrollPiiReview(o,r,"?record=PAYROLL-PII-MOCK-001","","null"),true);
 assert.equal(isLocalPayrollPiiReview(o,r,"?record="+P,"","null"),false);
 for(const q of ["?record=foreign","?record="+P+"&record="+P,"?centerId="+C,"?incomeStaff="+S])assert.equal(isLocalPayrollPiiReview(o,r,q,"","null"),false);
 assert.equal(isLocalPayrollPiiReview("https://bo.staging.pinohouse.art",r,"","","null"),false);
 assert.equal(isLocalPayrollPiiReview(o,r,"","",o),false);assert.equal(isLocalPayrollPiiReview(o,r,"","#foreign","null"),false);
});
