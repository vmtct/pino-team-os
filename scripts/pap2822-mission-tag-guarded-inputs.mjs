/** PAP-2822: protected canonical HO Mission Tag M1B inputs, default off.
 * This only resolves delivery configuration; never provisions credentials,
 * admits ACL, checks a live database or persists association state.
 * The operator must independently verify the named QA baseline before activation.
 */
import assert from "node:assert/strict";
export const missionTagReviewFlag="HO_MISSION_TAG_STAGE_REVIEW";
export const missionTagBaseline="HO_MISSION_TAG_REVIEW_EMPTY_BASELINE";
export const missionTagArchiveFlag="HO_MISSION_TAG_REVIEW_ARCHIVED_DETACH";
export const missionTagReviewKeys=Object.freeze([missionTagReviewFlag,missionTagBaseline,missionTagArchiveFlag]);
const fixtures=Object.freeze(["01a27008-94ea-760b-a781-02caee54fc9c","01a27aae-c88f-7570-8b48-be465bddadce"]);
export function resolveMissionTagReviewBindings(config,inputs={}){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.team-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging","Mission Tag review requires guarded Team Staging");
 assert.ok(missionTagReviewKeys.every(k=>!Object.hasOwn(config.vars,k)),"Mission Tag review must come from protected inputs");
 const flag=inputs[missionTagReviewFlag]??"",baseline=inputs[missionTagBaseline]??"",archive=inputs[missionTagArchiveFlag]??"";
 assert.ok(["","1"].includes(flag)&&["","1"].includes(archive),"Invalid Mission Tag review activation");
 // Default-off must not carry a partial or stale review baseline into the worker.
 if(flag===""){
  assert.equal(baseline,"","Disabled review cannot retain a baseline");
  assert.equal(archive,"","Disabled review cannot admit archived detach");
  return config;
 }
 assert.equal(typeof baseline,"string","Exact synthetic baseline required");
 let ids;try{ids=JSON.parse(baseline)}catch{throw Error("Invalid Mission Tag review baseline")}
 assert.ok(Array.isArray(ids)&&ids.length===fixtures.length&&new Set(ids).size===fixtures.length&&fixtures.every(id=>ids.includes(id)),"Exact admitted QA baseline required");
 const vars={...config.vars,[missionTagReviewFlag]:"1",[missionTagBaseline]:JSON.stringify(fixtures)};
 if(archive==="1")vars[missionTagArchiveFlag]="1";
 return {...config,vars};
}

/** Compare scoped plain-text bindings against actual served metadata. */
export function verifyMissionTagReviewDeployment(config,versionResponse){
 const bindings=versionResponse?.result?.resources?.bindings;
 assert.ok(versionResponse?.success===true&&Array.isArray(bindings),"Mission Tag Worker metadata unavailable");
 const expected=(name,value)=>{
  const rows=bindings.filter(b=>b.name===name);
  if(value===undefined){assert.equal(rows.length,0,"Unexpected dormant Mission Tag binding");return;}
  assert.ok(rows.length===1&&rows[0].type==="plain_text"&&rows[0].text===value,"Mission Tag binding readback mismatch");
 };
 assert.equal(config?.vars?.APP_ENV,"staging");
 const input=Object.fromEntries(missionTagReviewKeys.filter(k=>Object.hasOwn(config.vars,k)).map(k=>[k,config.vars[k]]));
 const clean={...config,vars:Object.fromEntries(Object.entries(config.vars).filter(([k])=>!missionTagReviewKeys.includes(k)))};
 const verified=resolveMissionTagReviewBindings(clean,input);
 expected("APP_ENV","staging");
 for(const k of missionTagReviewKeys){assert.equal(config.vars[k],verified.vars[k]);expected(k,verified.vars[k]);}
}
