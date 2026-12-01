import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import {checklistFlag,checklistIds,resolveChecklistReviewBindings} from "./pap2451-checklist-guarded-inputs.mjs";
import {checklistRuntimeFlag,checklistHoBinding,resolveChecklistRuntimeBindings} from "./pap2489-checklist-runtime-guarded-inputs.mjs";
const base=JSON.parse(fs.readFileSync(new URL("../wrangler.ho-staging.json",import.meta.url),"utf8"));
const ids=["11111111-1111-7111-8111-111111111111","22222222-2222-7222-8222-222222222222","33333333-3333-7333-8333-333333333333"];
const review=Object.fromEntries([[checklistFlag,"enabled"],...checklistIds.map((k,i)=>[k,ids[i]])]);
const existing=resolveChecklistReviewBindings(base,review),enable={[checklistRuntimeFlag]:"enabled"};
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
 assert.deepEqual(out,{...before,vars:{...before.vars,[checklistFlag]:"disabled",[checklistRuntimeFlag]:"enabled"},services:[...before.services,checklistHoBinding]});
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
