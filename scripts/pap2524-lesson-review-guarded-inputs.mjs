/** PAP-2524: a single protected, default-off opt-in to the exact read-only
 * synthetic Center QA assignment carrier. No Core/catalogue write or ACL grant. */
import assert from "node:assert/strict";
export const lessonReviewActivation="LESSON_M1_REVIEW_STAGING_ACTIVATE";
export const fixture=Object.freeze({
 LESSON_M1_REVIEW:"native-readonly",
 LESSON_M1_REVIEW_ACTOR_ID:"01a21b6c-af68-774c-9007-3f9b964ca440",
 LESSON_M1_REVIEW_CENTER_ID:"01a2724a-8c36-7c8f-ad95-d9e3521fff6d",
 LESSON_M1_REVIEW_STUDENT_ID:"01a277a6-91f7-76ff-ba63-c6f6830a6a59",
 LESSON_M1_REVIEW_CLASS_ID:"01a27766-520e-76e7-8652-a3bba4d3de07",
 LESSON_M1_REVIEW_MISSION_ID:"01a27008-94ea-760b-a781-02caee54fc9c",
 LESSON_M1_REVIEW_MISSION_NAME:"QA PAP1195 Synthetic Mission C1",
 LESSON_M1_REVIEW_ASSIGNMENT_ID:"01a27886-4c5d-7df2-9585-11cdfbc6d930",
 LESSON_M1_REVIEW_DATE:"2026-12-15",
});
export const lessonReviewKeys=Object.freeze(Object.keys(fixture));
const runtime="LESSON_M2_RUNTIME",opt="LESSON_M2_QA_ACTIVATE";
export function resolveLessonReviewBindings(config,inputs={}){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.team-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging","Lesson review requires guarded Team Staging");
 assert.ok([...lessonReviewKeys,lessonReviewActivation,runtime,opt].every(k=>!Object.hasOwn(config.vars,k)),"Lesson review must come from protected activation only");
 const activation=inputs[lessonReviewActivation]??"";
 assert.ok(activation===""||activation==="1","Invalid Lesson review activation");
 assert.ok(lessonReviewKeys.every(k=>!inputs[k]),"Do not override the exact QA fixture");
 const enabled=inputs[opt]??"";
 assert.ok(enabled===""||(enabled==="1"&&activation==="1"),"Private Reader requires exact M1 QA fixture");
 assert.ok(!inputs[runtime]&&!inputs.LESSON_M2_NOTION_TOKEN,"No direct runtime or provider credential in Team");
 return activation==="1"?{...config,vars:{...config.vars,...fixture,...(enabled==="1"?{[runtime]:"qa-private"}:{})}}:config;
}
export function verifyLessonReviewDeployment(config,versionResponse){
 const bindings=versionResponse?.result?.resources?.bindings;
 assert.ok(versionResponse?.success===true&&Array.isArray(bindings),"Lesson review Worker metadata unavailable");
 const present=lessonReviewKeys.some(k=>Object.hasOwn(config.vars,k));
 const base={...config,vars:Object.fromEntries(Object.entries(config.vars).filter(([k])=>!lessonReviewKeys.includes(k)&&k!==runtime))};
 const expected=resolveLessonReviewBindings(base,{[lessonReviewActivation]:present?"1":"",[opt]:Object.hasOwn(config.vars,runtime)?"1":""});
 for(const k of ["APP_ENV",...lessonReviewKeys,lessonReviewActivation,opt,runtime,"LESSON_M2_NOTION_TOKEN"]){
  const value=expected.vars[k],rows=bindings.filter(b=>b.name===k);
  assert.equal(config.vars[k],value,"Unexpected or partial lesson review config");
  if(value===undefined){assert.equal(rows.length,0,"Unexpected dormant Lesson review binding");continue;}
  assert.ok(rows.length===1&&rows[0].type==="plain_text"&&rows[0].text===value,"Lesson review binding readback mismatch");
 }
}
