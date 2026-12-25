import {test} from "node:test";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {activation,flag,qa,resolveUnscheduledReviewBindings as resolve,verifyUnscheduledReviewDeployment as verify} from "./pap2906-unscheduled-review-guarded-inputs.mjs";
const base={name:"pino-team-os-staging",main:"worker.team-staging.mjs",keep_vars:false,vars:{APP_ENV:"staging",BO_UI_ONLY:"enabled",TOS_SHIFT_RUNTIME_ADMISSION:"enabled",BO_TIMEKEEPING_EVIDENCE_RUNTIME:"enabled",TOS_CAMERA_M1_REVIEW:"disabled",BO_CAMERA_M1_REVIEW:"disabled",CAMERA_RUNTIME_ADDITIONAL_CENTER_ID:qa}};
const enabled={[activation]:"1"};
test("default off, exact QA only, no other binding changed",()=>{
 assert.equal(resolve(base,{}),base);
 const result=resolve(base,enabled);
 assert.deepEqual(result.vars,{...base.vars,[flag]:"enabled"});
 assert.throws(()=>resolve({...base,vars:{...base.vars,CAMERA_RUNTIME_ADDITIONAL_CENTER_ID:"pilot"}},enabled));
 assert.throws(()=>resolve({...base,vars:{...base.vars,APP_ENV:"production"}},enabled));
 assert.throws(()=>resolve({...base,vars:{...base.vars,BO_TIMEKEEPING_EVIDENCE_RUNTIME:"disabled"}},enabled));
 assert.throws(()=>resolve(base,{[flag]:"enabled"}));
 assert.throws(()=>resolve(base,{[activation]:"yes"}));
});
test("version metadata must match enabled or absent flag",()=>{
 const response=bindings=>({success:true,result:{resources:{bindings}}});
 verify(base,response([]));
 const c=resolve(base,enabled),row={name:flag,type:"plain_text",text:"enabled"};
 verify(c,response([row]));
 assert.throws(()=>verify(c,response([])));
 assert.throws(()=>verify(base,response([row])));
 assert.throws(()=>verify(c,response([row,row])));
});

test("protected resolver composes after BO runtime without breaking existing resolver chains",()=>{
 const cd=readFileSync(".github/workflows/candidate-staging-deploy.yml","utf8"),ci=readFileSync(".github/workflows/pr-validation.yml","utf8");
 assert.ok(cd.includes("JSON.stringify(resolveMissionTagReviewBindings(resolveStudentHouseReviewBindings(resolveGuestHouseBindings(resolvePostReviewBindings(resolveBoEvidenceRuntimeBindings("));
 assert.ok(cd.includes("resolveUnscheduledReviewBindings(JSON.parse(guardedJson), process.env)"));
 assert.ok(cd.includes("verifyUnscheduledReviewDeployment(JSON.parse(fs.readFileSync("));
 for(const w of [cd,ci])assert.ok(w.includes("scripts/pap2906-unscheduled-review-guarded-inputs.test.mjs"));
});
