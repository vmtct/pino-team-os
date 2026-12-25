import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import {runtimeFlag,runtimeIds,resolveShiftRuntimeBindings,assertDualCameraSupplierVersion,verifyDualCameraDeployment} from "./pap1431-shift-guarded-inputs.mjs";
const base=JSON.parse(fs.readFileSync(new URL("../wrangler.team-release.json",import.meta.url),"utf8"));
const ids=["11111111-1111-7111-8111-111111111111","22222222-2222-7222-8222-222222222222","33333333-3333-7333-8333-333333333333","44444444-4444-4444-8444-444444444444"];
const config={...base,vars:{...base.vars,TOS_CAMERA_M1_REVIEW:"enabled",TOS_CAMERA_M1_REVIEW_ACTOR_ID:ids[0],CAMERA_M1_REVIEW_CENTER_ID:ids[2],CHECKLIST_M1_REVIEW:"enabled",BO_CAMERA_M1_REVIEW:"enabled"}};
const valid=Object.fromEntries([[runtimeFlag,"enabled"],...runtimeIds.map((k,i)=>[k,ids[i]])]);
test("default off preserves every binding and TOS fixture",()=>{assert.equal(resolveShiftRuntimeBindings(config,{}),config);assert.throws(()=>resolveShiftRuntimeBindings(config,{[runtimeIds[0]]:ids[0]}));});
test("explicit exact activation switches only TOS fixture and adds trusted inputs",()=>{const before=structuredClone(config);const out=resolveShiftRuntimeBindings(config,valid);assert.deepEqual(config,before);assert.deepEqual(out,{...before,vars:{...before.vars,TOS_CAMERA_M1_REVIEW:"disabled",...valid}});});
test("reject partial, mismatched review scope, duplicates, malformed version and invalid flag",()=>{for(const patch of [{[runtimeIds[0]]:""},{[runtimeIds[1]]:ids[0]},{[runtimeIds[2]]:ids[1]},{[runtimeIds[3]]:"wrong"},{[runtimeFlag]:"true"}])assert.throws(()=>resolveShiftRuntimeBindings(config,{...valid,...patch}));});
test("reject production, preinjected runtime input, missing prior review and changed Center",()=>{for(const patch of [{name:"pino-team-os"},{keep_vars:true},{vars:{...config.vars,APP_ENV:"production"}},{vars:{...config.vars,[runtimeFlag]:"enabled"}},{vars:{...config.vars,TOS_CAMERA_M1_REVIEW:"disabled"}},{vars:{...config.vars,CAMERA_M1_REVIEW_CENTER_ID:ids[1]}}])assert.throws(()=>resolveShiftRuntimeBindings({...config,...patch},valid));});

test("PAP-1431 optional second Center requires joint scoped runtime and no third Center",()=>{
 const key="CAMERA_RUNTIME_ADDITIONAL_CENTER_ID",qa="55555555-5555-7555-8555-555555555555",bo="66666666-6666-7666-8666-666666666666";
 const scoped={...config,vars:{...config.vars,BO_CAMERA_M1_REVIEW_ACTOR_ID:bo}},both={...valid,BO_TIMEKEEPING_EVIDENCE_RUNTIME:"enabled",[key]:qa};
 assert.equal(resolveShiftRuntimeBindings(scoped,both).vars[key],qa);
 assert.throws(()=>resolveShiftRuntimeBindings(scoped,{...valid,[key]:qa}));
 assert.throws(()=>resolveShiftRuntimeBindings(scoped,{[key]:qa}));
 for(const invalid of [ids[0],ids[1],ids[2],bo,"00000000-0000-7000-8000-000000000002",qa+","+ids[2]])assert.throws(()=>resolveShiftRuntimeBindings(scoped,{...both,[key]:invalid}));
 assert.throws(()=>resolveShiftRuntimeBindings({...scoped,vars:{...scoped.vars,[key]:qa}},both));
});

test("PAP-1431 dual Center exact serving supplier and metadata; no dormant extra binding",()=>{
 const qa="55555555-5555-7555-8555-555555555555",bo="66666666-6666-7666-8666-666666666666";
 const key="CAMERA_RUNTIME_ADDITIONAL_CENTER_ID";
 const scoped={...config,vars:{...config.vars,BO_CAMERA_M1_REVIEW_ACTOR_ID:bo}},both={...valid,BO_TIMEKEEPING_EVIDENCE_RUNTIME:"enabled",[key]:qa};
 const joint=resolveShiftRuntimeBindings(scoped,both);joint.vars.BO_TIMEKEEPING_EVIDENCE_RUNTIME="enabled";joint.vars.BO_CAMERA_M1_REVIEW="disabled";
 const meta={success:true,result:{resources:{bindings:Object.entries(joint.vars).map(([name,text])=>({name,type:"plain_text",text}))}}};
 assert.doesNotThrow(()=>assertDualCameraSupplierVersion(joint,ids[3]));
 assert.throws(()=>assertDualCameraSupplierVersion(joint,"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"));
 assert.doesNotThrow(()=>verifyDualCameraDeployment(joint,meta));
 for(const name of [key,"CAMERA_M1_REVIEW_CENTER_ID","TOS_SHIFT_RUNTIME_CENTER_ID","TOS_SHIFT_RUNTIME_CORE_VERSION_ID","BO_CAMERA_M1_REVIEW_ACTOR_ID"]){
  for(const mutation of ["missing","changed","duplicate"]){const bad=structuredClone(meta),b=bad.result.resources.bindings,at=b.findIndex(x=>x.name===name);if(mutation==="missing")b.splice(at,1);else if(mutation==="changed")b[at].text="wrong";else b.push({...b[at]});assert.throws(()=>verifyDualCameraDeployment(joint,bad));}
 }
 assert.throws(()=>verifyDualCameraDeployment(config,meta));
 assert.doesNotThrow(()=>verifyDualCameraDeployment(config,{success:true,result:{resources:{bindings:[]}}}));
});
