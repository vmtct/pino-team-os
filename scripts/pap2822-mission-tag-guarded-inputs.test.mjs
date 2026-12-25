import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveMissionTagReviewBindings as resolve,missionTagReviewFlag as F,missionTagBaseline as B,missionTagArchiveFlag as A,missionTagReviewKeys as keys,verifyMissionTagReviewDeployment as verify } from "./pap2822-mission-tag-guarded-inputs.mjs";
const fixtures=["01a27008-94ea-760b-a781-02caee54fc9c","01a27aae-c88f-7570-8b48-be465bddadce"];
const base={name:"pino-team-os-staging",main:"worker.team-staging.mjs",keep_vars:false,vars:{APP_ENV:"staging",HO_MISSION_MEDIA_STAGE_REVIEW:"1",CHECKLIST_M1_REVIEW:"enabled"}};
const inputs={[F]:"1",[B]:JSON.stringify(fixtures)};
test("default-off exact base untouched; no review vars in tracked Staging configuration",()=>{
 assert.equal(resolve(base),base);
 const config=JSON.parse(readFileSync("wrangler.team-release.json","utf8"));
 assert.ok(keys.every(k=>!Object.hasOwn(config.vars,k)));
});
test("exact protected inputs canonicalize fixture order and preserve unrelated bindings",()=>{
 const value=resolve(base,{...inputs,[B]:JSON.stringify([...fixtures].reverse())});
 assert.deepEqual(value.vars,{...base.vars,...inputs});
 assert.equal(Object.hasOwn(base.vars,F),false);
});
test("archive detach explicit opt-in; default does not add binding",()=>{
 assert.equal(Object.hasOwn(resolve(base,inputs).vars,A),false);
 assert.deepEqual(resolve(base,{...inputs,[A]:"1"}).vars,{...base.vars,...inputs,[A]:"1"});
});
test("fail closed on wrong worker, production, keep_vars or tracked review inputs",()=>{
 for(const config of [{...base,name:"pino-team-os"},{...base,main:"worker.mjs"},{...base,keep_vars:true},{...base,vars:{APP_ENV:"production"}},...keys.map(k=>({...base,vars:{...base.vars,[k]:""}}))])assert.throws(()=>resolve(config,inputs));
});
test("reject partial, stale, malformed, duplicate or foreign fixture scope",()=>{
 for(const v of [{[F]:"1"},{[B]:inputs[B]},{[A]:"1"},{...inputs,[F]:"true"},{...inputs,[A]:"0"},...[null,"", "bad","null","{}",JSON.stringify([fixtures[0]]),JSON.stringify([fixtures[0],fixtures[0]]),JSON.stringify([...fixtures,"extra"]),JSON.stringify([fixtures[0],"01a27008-94ea-760b-a781-02caee54fc9d"])].map(x=>({...inputs,[B]:x}))])assert.throws(()=>resolve(base,v));
});
test("guarded input names and fixture identities stay aligned with the native admission contract",()=>{
 const page=readFileSync("app/ho/learning/missions/page.tsx","utf8"),review=readFileSync("lib/mission-tag-association-review.ts","utf8");
 for(const k of keys)assert.ok(page.includes(k));
 for(const id of fixtures)assert.ok(review.includes(id));
});

const version=config=>({success:true,result:{resources:{bindings:Object.entries(config.vars).map(([name,text])=>({name,type:"plain_text",text}))}}});
test("served version metadata matches exact active or default-off inputs",()=>{
 for(const config of [base,resolve(base,inputs),resolve(base,{...inputs,[A]:"1"})])assert.doesNotThrow(()=>verify(config,version(config)));
 const config=resolve(base,inputs),good=version(config);
 assert.throws(()=>verify(config,{success:false}));
 for(const k of keys.slice(0,2)){
  assert.throws(()=>verify(config,{success:true,result:{resources:{bindings:good.result.resources.bindings.filter(b=>b.name!==k)}}}));
  assert.throws(()=>verify(config,{success:true,result:{resources:{bindings:good.result.resources.bindings.map(b=>b.name===k?{...b,text:"wrong"}:b)}}}));
 }
 assert.throws(()=>verify(base,good));
 assert.throws(()=>verify(config,version(resolve(base,{...inputs,[A]:"1"}))));
});
test("guarded CD and PR validation integrate local resolver tests and served readback",()=>{
 const workflow=readFileSync(".github/workflows/candidate-staging-deploy.yml","utf8"),ci=readFileSync(".github/workflows/pr-validation.yml","utf8");
 for(const k of keys)assert.ok(!workflow.includes(k+": "+"$"+"{{ secrets."+k+" }}"));
 assert.ok(workflow.includes("JSON.stringify(resolveMissionTagReviewBindings(resolveStudentHouseReviewBindings("));
 assert.ok(workflow.includes("verifyMissionTagReviewDeployment(JSON.parse(fs.readFileSync("));
 for(const text of [workflow,ci])assert.ok(text.includes("node --test scripts/pap2822-mission-tag-guarded-inputs.test.mjs"));
});
