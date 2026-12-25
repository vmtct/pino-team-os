import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import {boEvidenceFlag,resolveBoEvidenceRuntimeBindings} from "./pap1432-bo-guarded-inputs.mjs";
const base=JSON.parse(fs.readFileSync(new URL("../wrangler.team-release.json",import.meta.url),"utf8"));
const actor="11111111-1111-7111-8111-111111111111",center="22222222-2222-7222-8222-222222222222";
const config={...base,vars:{...base.vars,BO_CAMERA_M1_REVIEW:"enabled",BO_CAMERA_M1_REVIEW_ACTOR_ID:actor,CAMERA_M1_REVIEW_CENTER_ID:center,TOS_CAMERA_M1_REVIEW:"disabled",TOS_SHIFT_RUNTIME_ADMISSION:"enabled",CHECKLIST_M1_REVIEW:"enabled"}};
const input={[boEvidenceFlag]:"enabled"};
test("PAP-1432 absent flag preserves every existing binding",()=>{assert.equal(resolveBoEvidenceRuntimeBindings(config,{}),config);assert.equal(resolveBoEvidenceRuntimeBindings(base,{}),base);});
test("PAP-1432 exact opt-in disables only BO mock and preserves TOS/Checklist",()=>{const before=structuredClone(config);assert.deepEqual(resolveBoEvidenceRuntimeBindings(config,input),{...before,vars:{...before.vars,BO_CAMERA_M1_REVIEW:"disabled",...input}});assert.deepEqual(config,before);});
test("PAP-1432 reject invalid flag, tracked flag, wrong environment or missing/invalid scope",()=>{for(const patch of [{name:"pino-team-os"},{keep_vars:true},{vars:{...config.vars,APP_ENV:"production"}},{vars:{...config.vars,BO_UI_ONLY:"disabled"}},{vars:{...config.vars,[boEvidenceFlag]:"enabled"}},{vars:{...config.vars,BO_CAMERA_M1_REVIEW:"disabled"}},{vars:{...config.vars,BO_CAMERA_M1_REVIEW_ACTOR_ID:""}},{vars:{...config.vars,CAMERA_M1_REVIEW_CENTER_ID:actor}},{vars:{...config.vars,CAMERA_M1_REVIEW_CENTER_ID:"00000000-0000-7000-8000-000000000002"}}])assert.throws(()=>resolveBoEvidenceRuntimeBindings({...config,...patch},input));assert.throws(()=>resolveBoEvidenceRuntimeBindings(config,{[boEvidenceFlag]:"true"}));});

test("PAP-1432 additional Center cannot enter outside guarded joint runtime",()=>{
 const key="CAMERA_RUNTIME_ADDITIONAL_CENTER_ID",qa="33333333-3333-7333-8333-333333333333";
 const joint={...config,vars:{...config.vars,[key]:qa}};
 assert.equal(resolveBoEvidenceRuntimeBindings(joint,{...input,[key]:qa}).vars[key],qa);
 assert.throws(()=>resolveBoEvidenceRuntimeBindings(config,{...input,[key]:qa}));
 assert.throws(()=>resolveBoEvidenceRuntimeBindings(joint,input));
 assert.throws(()=>resolveBoEvidenceRuntimeBindings(joint,{[key]:qa}));
});
