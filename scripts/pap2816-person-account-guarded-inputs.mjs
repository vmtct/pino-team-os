/** PAP-2816: protected, default-off Person Account M1B admission.
 * Only guarded Team Staging may receive the exact separately qualified QA Person.
 * This module never writes to the provider or changes auth/ACL. */
import assert from "node:assert/strict";
export const flag="PAP2816_PERSON_ACCOUNT_M1B",fixture="PAP2816_QA_FIXTURE_PERSON_ID";
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const service={binding:"PINO_BO_CORE",service:"pino-core-staging",entrypoint:"BoAccessControlPlane"};
function valid(id){return typeof id==="string"&&uuid7.test(id)&&!id.startsWith("00000000-0000-7000-8000-000000000");}
function fence(c){
 assert.ok(c?.name==="pino-team-os-staging"&&c.main==="worker.ho-staging.mjs"&&c.keep_vars===false&&c.preview_urls===false&&c.vars?.APP_ENV==="staging"&&c.vars.BO_UI_ONLY==="enabled","Person Account review requires guarded Team Staging");
 assert.ok(Array.isArray(c.services)&&c.services.every(s=>s.service==="pino-core-staging"));
 assert.deepEqual(c.services.filter(s=>s.binding===service.binding),[service]);
}
export function resolvePersonAccountReviewBindings(c,inputs){
 fence(c);assert.ok(!Object.hasOwn(c.vars,flag)&&!Object.hasOwn(c.vars,fixture),"Person Account review inputs must be protected, not tracked");
 const mode=inputs[flag]??"",id=inputs[fixture]??"";
 assert.ok(mode===""||mode==="1","Invalid Person Account review activation");
 if(mode===""){assert.ok(id===""||valid(id),"Invalid dormant QA Person pin");return c;}
 assert.ok(valid(id),"Exact qualified QA Person pin required");
 return {...c,vars:{...c.vars,[flag]:mode,[fixture]:id}};
}
export function verifyPersonAccountReviewDeployment(c,version){
 fence(c);
 const b=version?.result?.resources?.bindings;
 assert.ok(version?.success===true&&Array.isArray(b),"Exact serving version metadata required");
 function one(name,type,expected){const r=b.filter(x=>x.name===name);assert.ok(r.length===1&&r[0].type===type&&Object.entries(expected).every(([k,v])=>r[0][k]===v),"Person Account deployment binding mismatch: "+name);}
 one("APP_ENV","plain_text",{text:"staging"});
 one(service.binding,"service",{service:service.service,entrypoint:service.entrypoint});
 if(Object.hasOwn(c.vars,flag)){
  assert.equal(c.vars[flag],"1");assert.ok(valid(c.vars[fixture]));
  one(flag,"plain_text",{text:"1"});one(fixture,"plain_text",{text:c.vars[fixture]});
 }else{assert.ok(!Object.hasOwn(c.vars,fixture));assert.ok(!b.some(x=>x.name===flag||x.name===fixture),"Unexpected Person Account review activation");}
}
