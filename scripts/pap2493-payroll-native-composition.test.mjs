import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
test("PAP-2493 actual canonical Payroll page and native renderer remain admitted",()=>{
 const page=read("app/bo/payroll-periods/page.tsx"),native=read("app/bo/payroll-periods/BoNativePayrollPeriods.tsx");
 assert.match(page,/return stagingUser \? <BoNativePayrollPeriods\/> : <BoWorkforceRoute moduleKey="payroll-periods" adapter=\{moduleAdapter\}\/>;/);
 assert.doesNotMatch(page,/fixture|ReviewProvider|PayrollPeriodRuntime/);
 assert.match(native,/export default function BoNativePayrollPeriods\(\)\{\s*const localReview=usePayrollPiiReview\(\)/);
 assert.match(native,/const read=localReview\?\.periodApi\?\?periodApi/);
});
test("PAP-2493 Staging provider must prove actual actor and Center before native descendants",()=>{
 const layout=read("app/bo/payroll-periods/layout.tsx"),boundary=read("app/bo/payroll-periods/PayrollPiiStagingEntry.tsx");
 assert.match(layout,/env\.APP_ENV!=="staging"\|\|host!==PAYROLL_PII_STAGE_HOST\|\|env\.PAP2487_PAYROLL_PII_M1_FIXTURE!=="1"\)return children/);
 assert.ok(layout.indexOf("await authorizeBoShell")<layout.indexOf("<PayrollPiiStagingEntry"));
 assert.match(boundary,/parsePayrollPiiStageLocation\(url,selected\)!==null/);
 assert.match(boundary,/verifyPayrollPiiStageRead\(\{session:active,actorId,centerId:selected,isCurrentRoute,signal:ctl.signal\}\)/);
 assert.ok(boundary.indexOf("await verify()")<boundary.indexOf("port??=createPayrollPiiM1Fixture"));
 assert.match(boundary,/verifyRead:verify/);
 assert.match(boundary,/state\?\.key!==key\|\|!state\.port/);
 assert.match(boundary,/ctl\.abort\(\);active\?\.dispose\(\)/);
 assert.doesNotMatch(boundary,/localStorage|sessionStorage|method:"POST"|method:"PATCH"/);
});
test("PAP-2481 no synthetic write path is enabled by native review context",()=>{
 const n=read("app/bo/payroll-periods/BoNativePayrollPeriods.tsx"),d=read("app/bo/payroll-periods/SettlementIncomeDrawer.tsx");
 assert.match(n,/!localReview&&creating&&current\?\.canCreate/);
 assert.match(n,/submitAdjustment=\{!localReview&&canSubmitPayrollAdjustmentScope/);
 assert.match(d,/if\(localReview\|\|!source\|\|!confirmation/);
 assert.match(d,/if\(localReview\|\|!source\|\|!adjustmentDraft/);
});
