import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildSync} from "esbuild";
const {outputFiles}=buildSync({entryPoints:["lib/bill-pii-stage-route.ts"],bundle:true,platform:"node",format:"esm",write:false});
const {billPiiStageLocation,billPiiStageQuery}=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].text).toString("base64"));
test("exact BO and HO staging routes, mock bill only",()=>{
 const bo="https://bo.staging.pinohouse.art",ho="https://ho.staging.pinohouse.art",c="00000000-0000-7000-8000-000000000001";
 assert.equal(billPiiStageLocation("BO",bo,"/bo/bills","?centerId="+c,"",c),true);
 assert.equal(billPiiStageLocation("HO",ho,"/ho/billing/bills","?record=BILL-PII-MOCK-001",""),true);
 for(const q of ["?preview=1","?record=foreign","?record=BILL-PII-MOCK-001&record=BILL-PII-MOCK-001","?centerId=unknown"])assert.equal(billPiiStageLocation("BO",bo,"/bo/bills",q,"",c),false);
 assert.equal(billPiiStageLocation("BO",bo,"/bo/bills","?centerId=00000000-0000-7000-8000-000000000002","",c),false);
 assert.equal(billPiiStageLocation("HO",ho,"/ho/billing/bills","?centerId="+c,""),false);
 assert.equal(billPiiStageLocation("HO",bo,"/ho/billing/bills","",""),false);assert.equal(billPiiStageQuery({record:["a"]}),null);
});
test("server admission, scoped Core list proof and read-only synthetic adapter",()=>{
 const bo=readFileSync("app/bo/bills/page.tsx","utf8"),ho=readFileSync("app/ho/billing/bills/page.tsx","utf8"),boEntry=readFileSync("app/bo/bills/BillPiiStagingEntry.tsx","utf8"),hoEntry=readFileSync("app/ho/billing/bills/HoBillPiiStagingEntry.tsx","utf8"),entry=readFileSync("lib/use-bill-pii-stage.ts","utf8"),ready=readFileSync("lib/bill-pii-m1-ready.ts","utf8");
 assert.match(bo,/await authorizeBoShell/);assert.match(bo,/permissionKeys\.includes\("billing.view"\)/);assert.match(ho,/await authorizeHoShell/);
 for(const page of [bo,ho]){assert.match(page,/PAP2487_BILLS_PII_M1_FIXTURE!=="1"/);assert.match(page,/env\.APP_ENV!=="staging"/);}
 assert.match(entry,/await live\.list\(binding.query,signal\)/);assert.match(entry,/principal\.userId!==actorId/);assert.match(entry,/current\.userId!==actorId/);assert.match(boEntry,/selection\?\.centers\.some/);assert.match(hoEntry,/localPreview=\{preview\}/);assert.match(boEntry,/useBillStage\(actorId,"BO"/);assert.match(hoEntry,/useBillStage\(actorId,"HO"/);assert.doesNotMatch(boEntry,/app\/ho\/billing\/bills/);assert.doesNotMatch(hoEntry,/app\/bo\/bills/);assert.doesNotMatch(entry,/app\/(?:bo|ho)\/.*bills/);assert.match(ho,/from "\.\/HoBillPiiStagingEntry"/);
 assert.match(ready,/await proof\?\.verifyRead\(signal\)/);assert.match(ready,/edit:false,create:false,delete:false,reveal:false,audit:false/);assert.doesNotMatch(ready,/fetch\(|mutation:/);
});
