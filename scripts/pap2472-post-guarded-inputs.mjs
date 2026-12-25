/** PAP-2472: optional, default-off guarded Post review inputs. Pure configuration, no activation or permission grant. */
import assert from "node:assert/strict";
export const postReviewFlag="BO_POST_DIRECT_M1_REVIEW";
export const postReviewIds=Object.freeze(["BO_POST_DIRECT_M1_ACTOR_ID","BO_POST_DIRECT_M1_CENTER_ID"]);
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const fixture="00000000-0000-7000-8000-000000000002";
export function resolvePostReviewBindings(config,inputs){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.team-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging"&&config.vars.BO_UI_ONLY==="enabled","Post review requires guarded Team Staging");
 assert.ok([postReviewFlag,...postReviewIds].every(k=>!Object.hasOwn(config.vars,k)),"Post review inputs must not be tracked configuration");
 const flag=inputs[postReviewFlag]??"";
 assert.ok(flag===""||flag==="enabled","Invalid Post review activation");
 const ids=postReviewIds.map(k=>inputs[k]??"");
 if(flag==="enabled"||ids.some(v=>v!=="")){
  assert.ok(ids.every(v=>typeof v==="string"&&uuid7.test(v)&&v!==fixture)&&ids[0]!==ids[1],"Post review requires distinct non-fixture UUIDv7 scope");
 }
 if(flag==="")return config;
 return {...config,vars:{...config.vars,[postReviewFlag]:"enabled",...Object.fromEntries(postReviewIds.map((k,i)=>[k,ids[i]]))}};
}
