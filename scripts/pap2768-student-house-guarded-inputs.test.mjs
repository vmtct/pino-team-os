import test from "node:test";import assert from "node:assert/strict";import {resolveStudentHouseReviewBindings as resolve,studentHouseReviewFlag as F,studentHouseReviewIds as IDs} from "./pap2768-student-house-guarded-inputs.mjs";
const base={name:"pino-team-os-staging",main:"worker.team-staging.mjs",keep_vars:false,vars:{APP_ENV:"staging",CHECKLIST_M1_REVIEW:"enabled",TOS_SHIFT_RUNTIME_ADMISSION:"existing"}};
const inputs={[F]:"enabled",[IDs[0]]:"12345678-abcd-7000-8000-123456789abc",[IDs[1]]:"12345678-abcd-7000-8000-123456789abd"};
test("default disabled; valid protected inputs add only three keys without mutating Camera/Checklist or base",()=>{assert.equal(resolve(base,{}),base);const v=resolve(base,inputs);assert.deepEqual(v.vars,{...base.vars,...inputs});assert.equal(Object.hasOwn(base.vars,F),false);});
test("deny wrong worker, production, tracked flags, partial, fixture and duplicate IDs",()=>{for(const b of [{...base,name:"pino-team-os"},{...base,keep_vars:true},{...base,vars:{APP_ENV:"production"}},{...base,vars:{...base.vars,[F]:"enabled"}}])assert.throws(()=>resolve(b,inputs));for(const i of [{[F]:"enabled"},{...inputs,[F]:"true"},{...inputs,[IDs[0]]:inputs[IDs[1]]},{...inputs,[IDs[1]]:"00000000-0000-7000-8000-000000000081"}])assert.throws(()=>resolve(base,i));});

test("native async mode requires all four distinct protected real pins and preserves existing config",()=>{
 const native={...inputs,[F]:"native-async",STUDENT_HOUSE_M1_REVIEW_STUDENT_PROFILE_ID:"12345678-abcd-7000-8000-123456789abe",STUDENT_HOUSE_M1_REVIEW_SELF_ID:"12345678-abcd-7000-8000-123456789abf"};
 assert.deepEqual(resolve(base,native).vars,{...base.vars,...native});
 assert.equal(resolve(base,{...native,[F]:""}),base);
 for(const bad of [{...native,STUDENT_HOUSE_M1_REVIEW_SELF_ID:""},{...native,STUDENT_HOUSE_M1_REVIEW_SELF_ID:native[IDs[0]]},{...native,[F]:"enabled"}])assert.throws(()=>resolve(base,bad));
});
