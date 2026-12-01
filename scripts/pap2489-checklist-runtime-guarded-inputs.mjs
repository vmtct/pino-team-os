/** PAP-2489 — isolated guarded Team Staging Checklist provider composition.
 * Pure config transformation only; never a deployment or permission grant.
 * The protected delivery caller must independently prove the exact Core
 * supplier is serving before passing the runtime input. */
import assert from "node:assert/strict";
import {checklistFlag,checklistIds,resolveChecklistReviewBindings} from "./pap2451-checklist-guarded-inputs.mjs";
export const checklistRuntimeFlag="CHECKLIST_M3_RUNTIME";
export const checklistCoreVersion="CHECKLIST_M3_CORE_VERSION_ID";
const versionId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const checklistHoBinding=Object.freeze({binding:"PINO_HO_CHECKLIST_CORE",service:"pino-core-staging",entrypoint:"HoChecklistControlPlane"});
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const fixture="00000000-0000-7000-8000-000000000002";
export function resolveChecklistRuntimeBindings(config,inputs){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.ho-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging"&&config.vars.BO_UI_ONLY==="enabled","Checklist runtime requires guarded Team Staging");
 assert.ok([checklistRuntimeFlag,checklistCoreVersion].every(k=>!Object.hasOwn(config.vars,k)),"Checklist runtime activation must come from guarded input");
 assert.ok(Array.isArray(config.services)&&config.services.every(s=>s&&typeof s.binding==="string"&&s.service==="pino-core-staging"&&typeof s.entrypoint==="string")&&new Set(config.services.map(s=>s.binding)).size===config.services.length,"Checklist runtime requires unique private Staging services");
 assert.ok(!config.services.some(s=>s.binding===checklistHoBinding.binding||s.entrypoint===checklistHoBinding.entrypoint),"Checklist HO binding must be generated only by guarded activation");
 const flag=inputs[checklistRuntimeFlag]??"",coreVersion=inputs[checklistCoreVersion]??"";
 assert.ok(flag===""||flag==="enabled","Invalid Checklist runtime activation");
 if(flag===""){assert.equal(coreVersion,"","Dormant Checklist runtime requires no supplier pin");return config;}
 assert.ok(typeof coreVersion==="string"&&versionId.test(coreVersion),"Checklist runtime requires exact Core version pin");
 const ids=checklistIds.map(k=>config.vars[k]);
 assert.ok(config.vars[checklistFlag]==="enabled"&&ids.every(v=>typeof v==="string"&&uuid7.test(v)&&v!==fixture)&&new Set(ids).size===3,"Checklist runtime may replace only the admitted scoped M1 review");
 assert.ok(config.services.some(s=>s.binding==="PINO_BO_CORE"&&s.entrypoint==="BoAccessControlPlane")&&config.services.some(s=>s.binding==="PINO_TOS_LEARNING_CORE"&&s.entrypoint==="TosLearningControlPlane"),"Checklist runtime requires canonical existing BO and TOS providers");
 return {...config,vars:{...config.vars,[checklistFlag]:"disabled",[checklistRuntimeFlag]:"enabled",[checklistCoreVersion]:coreVersion},services:[...config.services,{...checklistHoBinding}]};
}


/** Preserve the existing review slot in the shared guarded resolver chain. */
export function resolveChecklistGuardedBindings(config,inputs){
 return resolveChecklistRuntimeBindings(resolveChecklistReviewBindings(config,inputs),inputs);
}
export function assertChecklistSupplierVersion(config,servingVersion){
 if(config.vars[checklistRuntimeFlag]==="enabled"){
  assert.ok(versionId.test(config.vars[checklistCoreVersion]??"")&&config.vars[checklistCoreVersion]===servingVersion,"Checklist requires exact independently admitted serving Core version");
 }else assert.ok(!Object.hasOwn(config.vars,checklistRuntimeFlag)&&!Object.hasOwn(config.vars,checklistCoreVersion),"Unexpected dormant Checklist activation");
}
/** Verify metadata of the actual 100%-serving Worker, never source alone. */
export function verifyChecklistDeployment(config,versionResponse){
 const bindings=versionResponse?.result?.resources?.bindings;
 assert.ok(versionResponse?.success===true&&Array.isArray(bindings),"Checklist Worker metadata unavailable");
 const named=name=>bindings.filter(b=>b.name===name);
 const text=(name,value)=>{const rows=named(name);assert.ok(rows.length===1&&rows[0].type==="plain_text"&&rows[0].text===value,"Checklist runtime flag readback mismatch");};
 text("APP_ENV","staging");
 const ho=named(checklistHoBinding.binding);
 if(config.vars[checklistRuntimeFlag]==="enabled"){
  text(checklistRuntimeFlag,"enabled");text(checklistFlag,"disabled");text(checklistCoreVersion,config.vars[checklistCoreVersion]);
  assert.ok(ho.length===1&&ho[0].type==="service"&&ho[0].service===checklistHoBinding.service&&ho[0].entrypoint===checklistHoBinding.entrypoint,"Checklist HO service readback mismatch");
 }else assert.ok(!ho.length&&!named(checklistRuntimeFlag).length&&!named(checklistCoreVersion).length,"Unexpected dormant Checklist binding");
}
