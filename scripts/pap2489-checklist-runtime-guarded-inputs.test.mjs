import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import {checklistFlag,checklistIds,resolveChecklistReviewBindings} from "./pap2451-checklist-guarded-inputs.mjs";
import {checklistRuntimeFlag,checklistCoreVersion,checklistHoBinding,resolveChecklistRuntimeBindings,resolveChecklistGuardedBindings,assertChecklistSupplierVersion,verifyChecklistDeployment} from "./pap2489-checklist-runtime-guarded-inputs.mjs";
const base=JSON.parse(fs.readFileSync(new URL("../wrangler.ho-staging.json",import.meta.url),"utf8"));
const ids=["11111111-1111-7111-8111-111111111111","22222222-2222-7222-8222-222222222222","33333333-3333-7333-8333-333333333333"];
const review=Object.fromEntries([[checklistFlag,"enabled"],...checklistIds.map((k,i)=>[k,ids[i]])]);
const coreVersion="44444444-4444-4444-8444-444444444444";
const existing=resolveChecklistReviewBindings(base,review),enable={[checklistRuntimeFlag]:"enabled",[checklistCoreVersion]:coreVersion};
test("PAP-2489 guarded runtime defaults off; leaves existing review and providers untouched",()=>{
 for(const c of [base,existing]){
  const before=structuredClone(c);
  assert.equal(resolveChecklistRuntimeBindings(c,{}),c);
  assert.equal(resolveChecklistRuntimeBindings(c,{[checklistRuntimeFlag]:""}),c);
  assert.deepEqual(c,before);
 }
});
test("PAP-2489 exact guarded activation adds dedicated HO RPC, disables mock and preserves all unrelated config",()=>{
 const c={...existing,vars:{...existing.vars,BO_TIMEKEEPING_EVIDENCE_RUNTIME:"enabled",TOS_SHIFT_RUNTIME_ADMISSION:"enabled",BO_CAMERA_M1_REVIEW:"disabled",TOS_CAMERA_M1_REVIEW:"disabled"}};
 const before=structuredClone(c),out=resolveChecklistRuntimeBindings(c,enable);
 assert.deepEqual(c,before);
 assert.deepEqual(out,{...before,vars:{...before.vars,[checklistFlag]:"disabled",[checklistRuntimeFlag]:"enabled",[checklistCoreVersion]:coreVersion},services:[...before.services,checklistHoBinding]});
 assert.equal(out.keep_vars,false);
 assert.deepEqual(out.services.at(-1),{binding:"PINO_HO_CHECKLIST_CORE",service:"pino-core-staging",entrypoint:"HoChecklistControlPlane"});
 assert.throws(()=>resolveChecklistRuntimeBindings(out,enable));
});
test("PAP-2489 reject invalid, incomplete, aliased, fixture or unguarded activation",()=>{
 for(const flag of ["true","disabled",true,1," enabled"])assert.throws(()=>resolveChecklistRuntimeBindings(existing,{[checklistRuntimeFlag]:flag}));
 for(const c of [base,...[{[checklistFlag]:"disabled"},{[checklistIds[0]]:""},{[checklistIds[1]]:"bad"},{[checklistIds[2]]:ids[1]},{[checklistIds[0]]:"00000000-0000-7000-8000-000000000002"}].map(p=>({...existing,vars:{...existing.vars,...p}}))])assert.throws(()=>resolveChecklistRuntimeBindings(c,enable));
 for(const c of [{...existing,name:"pino-team-os"},{...existing,main:"worker.js"},{...existing,keep_vars:true},{...existing,vars:{...existing.vars,APP_ENV:"production"}},{...existing,vars:{...existing.vars,BO_UI_ONLY:"disabled"}},{...existing,vars:{...existing.vars,[checklistRuntimeFlag]:"enabled"}}])for(const input of [{},enable])assert.throws(()=>resolveChecklistRuntimeBindings(c,input));
});
test("PAP-2489 reject injected, duplicate, foreign or missing canonical private provider",()=>{
 for(const s of [{...checklistHoBinding},{...checklistHoBinding,binding:"OTHER"},{...checklistHoBinding,entrypoint:"FounderControlPlane"},{binding:"OTHER",service:"pino-core",entrypoint:"FounderControlPlane"},existing.services[0]]){
  const c={...existing,services:[...existing.services,s]};
  for(const input of [{},enable])assert.throws(()=>resolveChecklistRuntimeBindings(c,input));
 }
 for(const key of ["PINO_BO_CORE","PINO_TOS_LEARNING_CORE"]){
  assert.throws(()=>resolveChecklistRuntimeBindings({...existing,services:existing.services.filter(s=>s.binding!==key)},enable));
  assert.throws(()=>resolveChecklistRuntimeBindings({...existing,services:existing.services.map(s=>s.binding===key?{...s,entrypoint:"FounderControlPlane"}:s)},enable));
 }
});


test("PAP-2489 supplier proof requires exact current version from the protected workflow",()=>{
 const c=resolveChecklistGuardedBindings(base,{...review,...enable});
 assert.doesNotThrow(()=>assertChecklistSupplierVersion(c,coreVersion));
 for(const v of ["","bad","44444444-4444-4444-8444-444444444445"])assert.throws(()=>assertChecklistSupplierVersion(c,v));
 assert.throws(()=>resolveChecklistRuntimeBindings(existing,{[checklistRuntimeFlag]:"enabled"}));
 assert.throws(()=>resolveChecklistRuntimeBindings(existing,{[checklistCoreVersion]:coreVersion}));
 assert.throws(()=>resolveChecklistRuntimeBindings(existing,{...enable,[checklistCoreVersion]:"bad"}));
 assert.throws(()=>resolveChecklistRuntimeBindings({...existing,vars:{...existing.vars,[checklistCoreVersion]:coreVersion}},{}));
 assert.doesNotThrow(()=>assertChecklistSupplierVersion(base,"unneeded"));
});
test("PAP-2489 exact serving metadata rejects unexpected binding, fixture, version or wrong provider",()=>{
 const c=resolveChecklistGuardedBindings(base,{...review,...enable});
 const rows=[{name:"APP_ENV",type:"plain_text",text:"staging"},{name:checklistFlag,type:"plain_text",text:"disabled"},{name:checklistRuntimeFlag,type:"plain_text",text:"enabled"},{name:checklistCoreVersion,type:"plain_text",text:coreVersion},{name:checklistHoBinding.binding,type:"service",service:checklistHoBinding.service,entrypoint:checklistHoBinding.entrypoint}];
 const response=bindings=>({success:true,result:{resources:{bindings}}});
 assert.doesNotThrow(()=>verifyChecklistDeployment(c,response(rows)));
 for(const [i,value] of [[0,{text:"production"}],[1,{text:"enabled"}],[2,{type:"secret_text"}],[3,{text:"foreign"}],[4,{service:"pino-core"}],[4,{entrypoint:"FounderControlPlane"}]])assert.throws(()=>verifyChecklistDeployment(c,response(rows.map((r,j)=>j===i?{...r,...value}:r))));
 for(let i=0;i<rows.length;i++)assert.throws(()=>verifyChecklistDeployment(c,response(rows.filter((_,j)=>j!==i))));
 assert.throws(()=>verifyChecklistDeployment(c,response([...rows,rows[4]])));
 assert.throws(()=>verifyChecklistDeployment(c,{success:false}));
 assert.doesNotThrow(()=>verifyChecklistDeployment(base,response([rows[0]])));
 for(const r of rows.slice(2))assert.throws(()=>verifyChecklistDeployment(base,response([rows[0],r])));
});
