import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveLessonReviewBindings as resolve,verifyLessonReviewDeployment as verify,lessonReviewActivation as F,lessonReviewKeys as keys,fixture} from "./pap2524-lesson-review-guarded-inputs.mjs";
const base={name:"pino-team-os-staging",main:"worker.team-staging.mjs",keep_vars:false,vars:{APP_ENV:"staging",OTHER:"preserved"}};
const version=c=>({success:true,result:{resources:{bindings:Object.entries(c.vars).map(([name,text])=>({name,text,type:"plain_text"}))}}});
test("default off, Staging-only tracked config contains no review inputs",()=>{
 assert.equal(resolve(base),base);
 const actual=JSON.parse(readFileSync("wrangler.team-release.json","utf8"));
 assert.ok([...keys,F].every(k=>!Object.hasOwn(actual.vars,k)));
});
test("protected activation maps exactly the admitted synthetic assignment and preserves other config",()=>{
 const active=resolve(base,{[F]:"1"});
 assert.deepEqual(active.vars,{...base.vars,...fixture});
 assert.equal(Object.hasOwn(active.vars,F),false);
 assert.equal(Object.hasOwn(base.vars,keys[0]),false);
});
test("deny unsafe worker, override, bad flag, tracked review fields",()=>{
 for(const b of [{...base,name:"pino-team-os"},{...base,main:"worker.mjs"},{...base,keep_vars:true},{...base,vars:{APP_ENV:"production"}},...keys.map(k=>({...base,vars:{...base.vars,[k]:""}}))])assert.throws(()=>resolve(b,{[F]:"1"}));
 for(const i of [{[F]:"true"},{[F]:"1",[keys[0]]:"native-readonly"},{[keys[1]]:"foreign"}])assert.throws(()=>resolve(base,i));
});
test("exact served worker bindings including default off, reject drift and partial config",()=>{
 const c=resolve(base,{[F]:"1"});
 assert.doesNotThrow(()=>verify(base,version(base)));
 assert.doesNotThrow(()=>verify(c,version(c)));
 assert.throws(()=>verify(base,version(c)));
 for(const k of keys){
  const copy={...c,vars:{...c.vars,[k]:"wrong"}};
  assert.throws(()=>verify(c,version(copy)));
  assert.throws(()=>verify(copy,version(copy)));
 }
 assert.throws(()=>verify(c,{success:false}));
});

test('protected workflow injects only activation and verifies served readback',()=>{
 const cd=readFileSync('.github/workflows/candidate-staging-deploy.yml','utf8');
 const ci=readFileSync('.github/workflows/pr-validation.yml','utf8');
 assert.ok(cd.includes(F+': '+'$'+'{{ secrets.'+F+' }}'));
 assert.ok(cd.includes('resolveLessonReviewBindings(JSON.parse(fs.readFileSync('));
 assert.ok(cd.includes('verifyLessonReviewDeployment(JSON.parse(fs.readFileSync('));
 for(const w of [cd,ci])assert.ok(w.includes('node --test scripts/pap2524-lesson-review-guarded-inputs.test.mjs'));
});
test("private Reader only with protected M1 fixture, never provider credentials",()=>{
 const opt="LESSON_M2_QA_ACTIVATE",key="LESSON_M2_RUNTIME",active={[F]:"1",[opt]:"1"};
 const c=resolve(base,active);
 assert.deepEqual(c.vars,{...base.vars,...fixture,[key]:"qa-private"});
 verify(c,version(c));
 for(const i of [{[opt]:"1"},{...active,[opt]:"yes"},{...active,[key]:"qa-private"},{...active,LESSON_M2_NOTION_TOKEN:"synthetic"}])assert.throws(()=>resolve(base,i));
 assert.throws(()=>verify(c,version(resolve(base,{[F]:"1"}))));
 assert.throws(()=>verify(resolve(base,{[F]:"1"}),version(c)));
 assert.throws(()=>verify(c,version({...c,vars:{...c.vars,LESSON_M2_NOTION_TOKEN:"synthetic"}})));
 const workflow=readFileSync(".github/workflows/candidate-staging-deploy.yml","utf8");
 assert.ok(workflow.includes(opt+": $"+"{{ vars."+opt+" }}"));
 assert.ok(!workflow.includes("LESSON_M2_NOTION_TOKEN"));
});
