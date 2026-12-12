import test from "node:test";
import assert from "node:assert/strict";
import {bindStaffEntitlementSample,subjectId} from "./staff-v2-local-entitlement-fixture.ts";
import {canDraft,propose,presentProjection} from "./staff-surface-entitlement-preview-model.ts";
const roles=[{id:"r",label:"Manager mẫu",active:true,protected:false,scopes:["GLOBAL","CENTER"]}];
const seed={staffId:subjectId,accountId:"M1-HYPOTHETICAL-ACCOUNT:"+subjectId,revision:1,employment:"inactive",accountStatus:"inactive",affiliationIds:["m1-staff-center"],assignments:[]};
test("native seed inactive: no projection, no proposal",()=>{
 const b=bindStaffEntitlementSample(seed,roles);assert.ok(b);assert.equal(b.fixture.activeAccount,false);
 assert.equal(b.projection,null);assert.equal(canDraft(b.fixture),false);assert.equal(propose(b.fixture,b.fixture.current),null);
});
test("activation alone never issues entitlement; fixed empty V2 synthetic projection",()=>{
 const next={...seed,revision:2,employment:"active",accountStatus:"active",assignments:[{id:"a",roleId:"r",scope:{type:"GLOBAL",id:null},protected:false}]};
 const before=JSON.stringify(next),b=bindStaffEntitlementSample(next,roles);assert.ok(b);assert.equal(b.fixture.subjectId,"M1-"+subjectId);
 assert.equal(b.fixture.revision,2);assert.equal(b.fixture.activeStaff,true);assert.equal(canDraft(b.fixture),true);
 assert.deepEqual(b.fixture.current,{boCenters:[],tosEntry:false,tosCenters:[]});
 assert.deepEqual(presentProjection(b.fixture,b.projection,b.at).boCenters,[]);assert.equal(b.projection.tos,false);
 const p=propose(b.fixture,{boCenters:["M1-B"],tosEntry:true,tosCenters:["M1-A"]});assert.ok(p);assert.equal(p.runtimeAuthority,false);assert.equal(p.legacyRetained,true);
 assert.equal(JSON.stringify(next),before);
});
test("unknown, foreign, protected, missing and other-account bindings never editable",()=>{
 for(const patch of [{staffId:"STAFF-MOCK-002"},{accountId:null},{accountId:"real-account"},{revision:0},{revision:1.5},{assignments:[{id:"a",roleId:"r",scope:{type:"GLOBAL",id:null},protected:true}]}])assert.equal(bindStaffEntitlementSample({...seed,...patch},roles),null);
 const s={...seed,assignments:[{id:"a",roleId:"r",scope:{type:"GLOBAL",id:null},protected:false}]};
 assert.equal(bindStaffEntitlementSample(s,[{...roles[0],protected:true}]),null);
 const b=bindStaffEntitlementSample({...seed,accountStatus:"unknown"},roles);assert.ok(b);assert.equal(b.projection,null);assert.equal(canDraft(b.fixture),false);
});
test("active account without active employment may propose BO only; TOS denied",()=>{
 const b=bindStaffEntitlementSample({...seed,accountStatus:"active"},roles);assert.ok(b);assert.equal(b.fixture.activeStaff,false);
 assert.ok(propose(b.fixture,{boCenters:["M1-A"],tosEntry:false,tosCenters:[]}));
 assert.equal(propose(b.fixture,{boCenters:["M1-A"],tosEntry:true,tosCenters:["M1-A"]}),null);
});
test("revision changes isolate previous proposal and projection",()=>{
 const a=bindStaffEntitlementSample({...seed,revision:2,accountStatus:"active",employment:"active"},roles),b=bindStaffEntitlementSample({...seed,revision:3,accountStatus:"active",employment:"active"},roles);assert.ok(a&&b);
 assert.equal(presentProjection(b.fixture,a.projection,b.at).known,false);
});
