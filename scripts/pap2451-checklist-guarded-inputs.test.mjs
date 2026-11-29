import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import {checklistFlag,checklistIds,resolveChecklistReviewBindings} from "./pap2451-checklist-guarded-inputs.mjs";
const base=JSON.parse(fs.readFileSync(new URL("../wrangler.ho-staging.json",import.meta.url),"utf8"));
const ids=["11111111-1111-7111-8111-111111111111","22222222-2222-7222-8222-222222222222","33333333-3333-7333-8333-333333333333"];
const valid=Object.fromEntries([[checklistFlag,"enabled"],...checklistIds.map((k,i)=>[k,ids[i]])]);
test("PAP-2451 guarded inputs absent or dormant: no activation and no changes",()=>{
 assert.equal(resolveChecklistReviewBindings(base,{}),base);
 assert.equal(resolveChecklistReviewBindings(base,{...valid,[checklistFlag]:""}),base);
});
test("PAP-2451 guarded inputs enable only exact four values and preserve Camera and every existing binding",()=>{
 const existing={...base,vars:{...base.vars,CAMERA_M1_REVIEW_CENTER_ID:ids[0],BO_CAMERA_M1_REVIEW_ACTOR_ID:ids[1],TOS_CAMERA_M1_REVIEW_ACTOR_ID:ids[2]}};
 const before=structuredClone(existing),out=resolveChecklistReviewBindings(existing,valid);
 assert.deepEqual(existing,before);
 assert.deepEqual(out,{...before,vars:{...before.vars,...valid}});
 assert.equal(out.keep_vars,false);
});
test("PAP-2451 fail closed for partial, malformed, aliased, synthetic or unapproved activation",()=>{
 for(const patch of [{[checklistIds[0]]:""},{[checklistIds[1]]:"INVALID"},{[checklistIds[2]]:ids[1]},{[checklistIds[0]]:"00000000-0000-7000-8000-000000000002"},{[checklistFlag]:"true"},{[checklistIds[2]]:ids[2].replace("-7333-","-4333-")}])assert.throws(()=>resolveChecklistReviewBindings(base,{...valid,...patch}));
 assert.throws(()=>resolveChecklistReviewBindings(base,{[checklistIds[0]]:ids[0]}));
});
test("PAP-2451 fail closed outside guarded config and reject tracked input",()=>{
 for(const patch of [{name:"pino-team-os"},{keep_vars:true},{vars:{...base.vars,APP_ENV:"production"}},{vars:{...base.vars,BO_UI_ONLY:"disabled"}},{vars:{...base.vars,[checklistFlag]:"enabled"}},{vars:{...base.vars,[checklistIds[0]]:ids[0]}}])assert.throws(()=>resolveChecklistReviewBindings({...base,...patch},valid));
});
