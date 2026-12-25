import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
import {resolvePathwayReviewBindings} from "./pap2917-pathway-review-guarded-inputs.mjs";
const base=JSON.parse(fs.readFileSync(new URL("../wrangler.team-release.json",import.meta.url),"utf8"));
const valid={PATHWAY_M1_REVIEW:"enabled",PATHWAY_M1_REVIEW_CENTER_ID:"11111111-1111-7111-8111-111111111111",TOS_PATHWAY_M1_REVIEW_ACTOR_ID:"22222222-2222-7222-8222-222222222222",PATHWAY_M1_REVIEW_CLASS_ID:"33333333-3333-7333-8333-333333333333",PATHWAY_M1_REVIEW_LOCAL_DATE:"2026-12-19"};
test("review disabled by default and active only protected exact scope",()=>{assert.equal(resolvePathwayReviewBindings(base,{}),base);assert.deepEqual(resolvePathwayReviewBindings(base,valid).vars,{...base.vars,...valid});assert.equal(resolvePathwayReviewBindings(base,{...valid,PATHWAY_M1_REVIEW:""}),base)});
test("reject partial, bad date, synthetic, duplicate and production scope",()=>{for(const c of [{PATHWAY_M1_REVIEW_CLASS_ID:""},{PATHWAY_M1_REVIEW_LOCAL_DATE:"2026-02-30"},{PATHWAY_M1_REVIEW:"true"},{TOS_PATHWAY_M1_REVIEW_ACTOR_ID:valid.PATHWAY_M1_REVIEW_CENTER_ID},{PATHWAY_M1_REVIEW_CENTER_ID:"00000000-0000-7000-8000-000000000001"}])assert.throws(()=>resolvePathwayReviewBindings(base,{...valid,...c}));assert.throws(()=>resolvePathwayReviewBindings({...base,vars:{...base.vars,APP_ENV:"production"}},valid));assert.throws(()=>resolvePathwayReviewBindings({...base,vars:{...base.vars,PATHWAY_M1_REVIEW:"enabled"}},valid))});

test("readback matches all exact guarded variables and rejects dormant or drifted bindings",async()=>{
 const {verifyPathwayReviewDeployment}=await import("./pap2917-pathway-review-guarded-inputs.mjs");
 const c=resolvePathwayReviewBindings(base,valid);
 const rows=Object.entries(valid).map(([name,text])=>({name,text,type:"plain_text"}));
 const response=bindings=>({success:true,result:{resources:{bindings}}});
 verifyPathwayReviewDeployment(c,response(rows));verifyPathwayReviewDeployment(base,response([]));
 for(const bad of [rows.slice(1),[...rows,rows[0]],rows.map((r,i)=>i===2?{...r,text:"bad"}:r),rows.map((r,i)=>i===2?{...r,type:"secret_text"}:r)])assert.throws(()=>verifyPathwayReviewDeployment(c,response(bad)));
 assert.throws(()=>verifyPathwayReviewDeployment(base,response(rows)));assert.throws(()=>verifyPathwayReviewDeployment(c,{}));
});
