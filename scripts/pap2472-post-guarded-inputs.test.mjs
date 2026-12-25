import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import {postReviewFlag,postReviewIds,resolvePostReviewBindings} from "./pap2472-post-guarded-inputs.mjs";
const base=JSON.parse(fs.readFileSync(new URL("../wrangler.team-release.json",import.meta.url),"utf8"));
const ids=["11111111-1111-7111-8111-111111111111","22222222-2222-7222-8222-222222222222"];
const valid={ [postReviewFlag]:"enabled",[postReviewIds[0]]:ids[0],[postReviewIds[1]]:ids[1]};
test("PAP-2472 default off and complete dormant scope leave configuration unchanged",()=>{
 assert.equal(resolvePostReviewBindings(base,{}),base);
 assert.equal(resolvePostReviewBindings(base,{...valid,[postReviewFlag]:""}),base);
});
test("PAP-2472 exact optional inputs preserve every existing binding and do not mutate base",()=>{
 const before=structuredClone(base);
 assert.deepEqual(resolvePostReviewBindings(base,valid),{...before,vars:{...before.vars,...valid}});
 assert.deepEqual(base,before);
});
test("PAP-2472 reject incomplete, noncanonical, fixture, duplicate or invalid activation",()=>{
 for(const patch of [{[postReviewIds[0]]:""},{[postReviewIds[1]]:""},{[postReviewIds[0]]:ids[1]},{[postReviewIds[0]]:"00000000-0000-7000-8000-000000000002"},{[postReviewIds[1]]:"00000000-0000-7000-8000-000000000002"},{[postReviewIds[1]]:"bad"},{[postReviewIds[0]]:ids[0].replace("-7111-","-4111-")},{[postReviewIds[0]]:"AAAAAAAA-AAAA-7AAA-8AAA-AAAAAAAAAAAA"},{[postReviewFlag]:"true"},{[postReviewFlag]:"disabled"}])assert.throws(()=>resolvePostReviewBindings(base,{...valid,...patch}));
 assert.throws(()=>resolvePostReviewBindings(base,{[postReviewIds[0]]:ids[0]}));
 assert.throws(()=>resolvePostReviewBindings(base,{[postReviewFlag]:"enabled"}));
});
test("PAP-2472 reject other target, retained vars, or tracked review inputs",()=>{
 for(const patch of [{name:"pino-team-os"},{main:"other.mjs"},{keep_vars:true},{vars:{...base.vars,APP_ENV:"production"}},{vars:{...base.vars,BO_UI_ONLY:"disabled"}},...Object.keys(valid).map(k=>({vars:{...base.vars,[k]:valid[k]}}))])assert.throws(()=>resolvePostReviewBindings({...base,...patch},valid));
});
