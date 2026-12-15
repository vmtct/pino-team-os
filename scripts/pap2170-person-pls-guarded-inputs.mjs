/** PAP-2170: only additive protected Staging review inputs. No tracked activation. */
import assert from "node:assert/strict";
export const flag="PAP2170_PERSON_PLS_M1B",fixtureIds="PAP2170_QA_PERSON_IDS";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function valid(value){if(typeof value!=="string")return false;const ids=value.split(",");return ids.length===3&&new Set(ids).size===3&&ids.every(id=>uuid.test(id)&&!id.startsWith("00000000-0000-7000-8000-000000000"));}
export function resolvePersonPlsReviewBindings(config,inputs){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.ho-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging","Person PLS requires guarded Team Staging");
 assert.ok(!Object.hasOwn(config.vars,flag)&&!Object.hasOwn(config.vars,fixtureIds),"Person PLS review must use protected inputs");
 const mode=inputs[flag]??"",ids=inputs[fixtureIds]??"";
 assert.ok(mode===""||mode==="1","Invalid Person PLS activation");
 if(mode===""){assert.ok(ids===""||valid(ids),"Malformed dormant fixture pins");return config}
 assert.ok(valid(ids),"Exact three Person QA pins required");
 return {...config,vars:{...config.vars,[flag]:mode,[fixtureIds]:ids}};
}
export function verifyPersonPlsReviewDeployment(config,response){
 const bindings=response?.result?.resources?.bindings;assert.ok(response?.success===true&&Array.isArray(bindings),"Worker metadata unavailable");
 for(const name of [flag,fixtureIds]){
  const matches=bindings.filter(x=>x.name===name);
  if(!Object.hasOwn(config.vars,name))assert.equal(matches.length,0,"Unexpected Person PLS review binding");
  else assert.ok(matches.length===1&&matches[0].type==="plain_text"&&matches[0].text===config.vars[name],"Person PLS review binding mismatch");
 }
}
