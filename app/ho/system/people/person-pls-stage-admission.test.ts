import {test} from "node:test";
import assert from "node:assert/strict";
import {admitPersonPlsReview} from "./person-pls-stage-admission";
import {fixtureDefinitions,fixtureForPerson,fixtureBalance,parseReviewIds} from "./person-pls-review-model";
import {READ} from "./schema";
import type {BoShellContext} from "@/lib/bo-shell-gate";
const ids=["11111111-1111-7111-8111-111111111111","22222222-2222-7222-8222-222222222222","33333333-3333-7333-8333-333333333333"];
const ctx={entitled:true,userId:"founder",permissionKeys:[READ]} as BoShellContext;
const host="ho.staging.pinohouse.art",raw=ids.join(",");
test("PAP-2170 actual Staging HO context and exact protected fixture list required",()=>{
 const a=admitPersonPlsReview("staging",host,"1",raw,ctx);
 assert.deepEqual(a,fixtureDefinitions.map((f,i)=>({...f,id:ids[i]})));
 for(const args of [
 ["production",host,"1",raw,ctx],["staging","ho.pinohouse.art","1",raw,ctx],["staging","bo.staging.pinohouse.art","1",raw,ctx],
 ["staging",host,undefined,raw,ctx],["staging",host,"1",raw,null],["staging",host,"1",raw,{...ctx,entitled:false}],["staging",host,"1",raw,{...ctx,permissionKeys:[]}],
 ["staging",host,"1",ids.slice(0,2).join(","),ctx],["staging",host,"1",[ids[0],ids[0],ids[1]].join(","),ctx]
 ] as const) assert.equal(admitPersonPlsReview(args[0],args[1],args[2],args[3],args[4] as unknown as BoShellContext|null),undefined);
});
test("PAP-2170 exact canonical Person identity and role; no synthetic projection for other records",()=>{
 const a=admitPersonPlsReview("staging",host,"1",raw,ctx)!;
 for(const f of a){
  assert.equal(fixtureForPerson(a,{id:f.id,name:f.name,roles:[f.role]})?.state,f.state);
  assert.equal(fixtureForPerson(a,{id:f.id,name:"Other Person",roles:[f.role]}),null);
  assert.equal(fixtureForPerson(a,{id:f.id,name:f.name,roles:[f.role,"Staff"]}),null);
  assert.equal(fixtureForPerson(a,{id:"different",name:f.name,roles:[f.role]}),null);
  assert.equal(fixtureForPerson(undefined,{id:f.id,name:f.name,roles:[f.role]}),null);
 }
 assert.deepEqual(a.map(f=>fixtureBalance(f.state)),[120,0,null]);
 assert.equal(parseReviewIds("00000000-0000-7000-8000-000000000001,"+ids[1]+","+ids[2]),null);
});
