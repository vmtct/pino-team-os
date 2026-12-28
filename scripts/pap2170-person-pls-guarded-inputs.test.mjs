import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
import {flag,fixtureIds,resolvePersonPlsReviewBindings,verifyPersonPlsReviewDeployment} from "./pap2170-person-pls-guarded-inputs.mjs";
const base=JSON.parse(fs.readFileSync(new URL("../wrangler.ho-staging.json",import.meta.url),"utf8"));
const ids=["11111111-1111-7111-8111-111111111111","22222222-2222-7222-8222-222222222222","33333333-3333-7333-8333-333333333333"].join(",");
test("dormant default and exact additive protected config",()=>{
 assert.equal(resolvePersonPlsReviewBindings(base,{}),base);const before=structuredClone(base);
 const cfg=resolvePersonPlsReviewBindings(base,{[flag]:"1",[fixtureIds]:ids});assert.deepEqual(base,before);
 assert.deepEqual(cfg,{...base,vars:{...base.vars,[flag]:"1",[fixtureIds]:ids}});
 for(const patch of [{[flag]:"true"},{[fixtureIds]:""},{[fixtureIds]:"invalid"}])assert.throws(()=>resolvePersonPlsReviewBindings(base,{[flag]:"1",[fixtureIds]:ids,...patch}));
 assert.throws(()=>resolvePersonPlsReviewBindings({...base,vars:{...base.vars,APP_ENV:"production"}},{[flag]:"1",[fixtureIds]:ids}));
 assert.throws(()=>resolvePersonPlsReviewBindings({...base,vars:{...base.vars,[flag]:"1"}},{}));
 const metadata={success:true,result:{resources:{bindings:[{name:flag,type:"plain_text",text:"1"},{name:fixtureIds,type:"plain_text",text:ids}]}}};
 verifyPersonPlsReviewDeployment(cfg,metadata);assert.throws(()=>verifyPersonPlsReviewDeployment(base,metadata));assert.throws(()=>verifyPersonPlsReviewDeployment(cfg,{success:true,result:{resources:{bindings:[]}}}));
});
