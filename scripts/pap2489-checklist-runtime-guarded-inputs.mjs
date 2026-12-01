/** PAP-2489 — isolated guarded Team Staging Checklist provider composition.
 * Pure config transformation only; never a deployment or permission grant.
 * The protected delivery caller must independently prove the exact Core
 * supplier is serving before passing the runtime input. */
import assert from "node:assert/strict";
import {checklistFlag,checklistIds} from "./pap2451-checklist-guarded-inputs.mjs";
export const checklistRuntimeFlag="CHECKLIST_M3_RUNTIME";
export const checklistHoBinding=Object.freeze({binding:"PINO_HO_CHECKLIST_CORE",service:"pino-core-staging",entrypoint:"HoChecklistControlPlane"});
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const fixture="00000000-0000-7000-8000-000000000002";
export function resolveChecklistRuntimeBindings(config,inputs){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.ho-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging"&&config.vars.BO_UI_ONLY==="enabled","Checklist runtime requires guarded Team Staging");
 assert.ok(!Object.hasOwn(config.vars,checklistRuntimeFlag),"Checklist runtime activation must come from guarded input");
 assert.ok(Array.isArray(config.services)&&config.services.every(s=>s&&typeof s.binding==="string"&&s.service==="pino-core-staging"&&typeof s.entrypoint==="string")&&new Set(config.services.map(s=>s.binding)).size===config.services.length,"Checklist runtime requires unique private Staging services");
 assert.ok(!config.services.some(s=>s.binding===checklistHoBinding.binding||s.entrypoint===checklistHoBinding.entrypoint),"Checklist HO binding must be generated only by guarded activation");
 const flag=inputs[checklistRuntimeFlag]??"";
 assert.ok(flag===""||flag==="enabled","Invalid Checklist runtime activation");
 if(flag==="")return config;
 const ids=checklistIds.map(k=>config.vars[k]);
 assert.ok(config.vars[checklistFlag]==="enabled"&&ids.every(v=>typeof v==="string"&&uuid7.test(v)&&v!==fixture)&&new Set(ids).size===3,"Checklist runtime may replace only the admitted scoped M1 review");
 assert.ok(config.services.some(s=>s.binding==="PINO_BO_CORE"&&s.entrypoint==="BoAccessControlPlane")&&config.services.some(s=>s.binding==="PINO_TOS_LEARNING_CORE"&&s.entrypoint==="TosLearningControlPlane"),"Checklist runtime requires canonical existing BO and TOS providers");
 return {...config,vars:{...config.vars,[checklistFlag]:"disabled",[checklistRuntimeFlag]:"enabled"},services:[...config.services,{...checklistHoBinding}]};
}
