import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {staffCombinedM1BEnabled,staffCombinedM1BUrl,staffCombinedM1BProofUrl,staffCombinedM1BRecoveryPath,staffReviewDirectoryView} from "../app/ho/staff/staff-combined-m1b-route";
import {parseStaffStageReview,staffStageReviewUrl} from "../app/ho/staff/staff-stage-review-route";
import {parseStaffLocalRoute,staffLocalRouteSearch} from "../app/ho/staff/staff-local-route-state";
import {invalidStaffPhaseOneRequest} from "../app/ho/staff/staff-phase-one-route";
import {safeHoReturnTo} from "./ho-routes";
const host="ho.staging.pinohouse.art", origin="https://"+host,path="/ho/staff",real="0198d050-56c1-7ac5-b9ab-b0e45d912345";
const env={APP_ENV:"staging",STAFF_M1_REVIEW:"enabled",STAFF_COMBINED_M1B_REVIEW:"enabled"};
const url=(q:string)=>staffCombinedM1BUrl(new URLSearchParams(q));
test("combined mode defaults off; exact existing staging HO switch plus new server flag",()=>{
 assert.equal(staffCombinedM1BEnabled(env,host),true);
 for(const e of [{},{...env,APP_ENV:"production"},{...env,APP_ENV:"development"},{...env,STAFF_M1_REVIEW:"disabled"},{...env,STAFF_COMBINED_M1B_REVIEW:undefined},{...env,STAFF_COMBINED_M1B_REVIEW:"true"}])assert.equal(staffCombinedM1BEnabled(e,host),false);
 for(const h of ["bo.staging.pinohouse.art","ho.pinohouse.art","ho.staging.pinohouse.art.evil.test","ho.staging.pinohouse.art:443"])assert.equal(staffCombinedM1BEnabled(env,h),false);
 const vars=JSON.parse(readFileSync("wrangler.ho-staging.json","utf8")).vars;assert.notEqual(vars.STAFF_COMBINED_M1B_REVIEW,"enabled");
});
test("canonical table/drawer/detail and all pinned tabs use the same local grammar",()=>{
 const states=["","record=STAFF-MOCK-001","record=STAFF-MOCK-001&surface=detail",...["overview","access","staff-rate","history"].map(tab=>"record=STAFF-MOCK-001&surface=detail&tab="+tab)];
 for(const q of states){const canonical=url(q);assert.ok(canonical);assert.equal(canonical.origin,origin);assert.equal(canonical.pathname,path);assert.equal(canonical.searchParams.has("staffReview"),false);
  const expected=parseStaffLocalRoute(new URLSearchParams(q));assert.deepEqual(parseStaffLocalRoute(canonical.searchParams),expected);assert.equal(canonical.search,staffLocalRouteSearch(expected!));
  const proof=staffCombinedM1BProofUrl(canonical);assert.ok(proof);assert.deepEqual(parseStaffStageReview(proof),{surface:"HO",state:expected});
  const recovery=staffCombinedM1BRecoveryPath(canonical);assert.equal(safeHoReturnTo(recovery),recovery);
  assert.equal(url(proof.search)?.href,canonical.href);
 }
});
test("old review alias normalizes only valid local syntax; no caller mode selector",()=>{
 assert.equal(url("staffReview=1")?.href,origin+path);
 assert.equal(url("staffReview=1&record=STAFF-MOCK-001&surface=detail&tab=access")?.href,origin+path+"?record=STAFF-MOCK-001&surface=detail&tab=access");
 for(const q of ["staffReview=0","staffReview=1&staffReview=1","m1Preview=1","STAFF_COMBINED_M1B_REVIEW=enabled","record="+real,"record=STAFF-MOCK-002","record=STAFF-MOCK-001&record=STAFF-MOCK-001","record=STAFF-MOCK-001&surface=drawer","record=STAFF-MOCK-001&surface=detail&tab=unknown","record=STAFF-MOCK-001&tab=access","tab=access","redirect=//evil.test","centerId="+real,"record=STAFF-MOCK-001&surface=detail&tab=access&tab=history","_rsc=forged"])assert.equal(url(q),null,q);
});
test("proof translator accepts only canonical HO fixture URL; no real IDs, cross host/path or credentials",()=>{
 for(const raw of ["https://bo.staging.pinohouse.art/ho/staff","https://ho.pinohouse.art/ho/staff","http://"+host+path,origin+path+"/extra",origin+path+"?record="+real,origin+path+"?staffReview=1",origin+path+"#fragment","https://user:pass@"+host+path,origin+path+"?record=STAFF-MOCK-001&record=STAFF-MOCK-001"]){assert.equal(staffCombinedM1BProofUrl(new URL(raw)),null,raw);}
});
test("combined view excludes legacy registration while disabled view preserves it",()=>{
 assert.equal(staffReviewDirectoryView("register",true),"all");
 assert.equal(staffReviewDirectoryView("register",false),"register");
 for(const view of ["all","active","deactivated"])assert.equal(staffReviewDirectoryView(view,true),view);
});
test("disabled legacy pre-stream and return-to behavior remain intact",()=>{
 const q=new URLSearchParams("record=STAFF-MOCK-001");
 assert.equal(invalidStaffPhaseOneRequest(host,path,"GET",q,null),true);assert.equal(safeHoReturnTo(path+"?"+q),null);
 assert.equal(invalidStaffPhaseOneRequest(host,path,"GET",new URLSearchParams("record="+real),null),false);
 assert.equal(safeHoReturnTo(path+"?record="+real),path+"?record="+real);
 assert.ok(staffStageReviewUrl("HO",new URLSearchParams("staffReview=1")));
});
test("mount uses exact approved component and existing auth proof, not a live adapter or command",()=>{
 const page=readFileSync("app/ho/staff/page.tsx","utf8"),stage=readFileSync("app/ho/staff/StaffStageReview.tsx","utf8"),server=readFileSync("app/ho/staff/staff-stage-review-admission.server.ts","utf8"),middleware=readFileSync("middleware.ts","utf8"),content=readFileSync("app/ho/staff/StaffReviewContent.tsx","utf8");
 assert.match(page,/if\(staffCombinedM1BEnabled\(env,host\)\)/);
 assert.match(page,/authorizeStaffStageReview\(\{url:proofUrl,headers:incoming,env\}\)/);
 assert.match(page,/if\(proof.surface!=="HO"\)forbidden\(\)/);
 assert.match(page,/if\(params.has\(STAFF_REVIEW_QUERY\)\)redirect\(canonical.pathname\+canonical.search\)/);
 assert.match(page,/<HoStaffStageReview key=\{"combined:"\+proof.actorId\} proof=\{proof\} combined\/>/);
 assert.match(server,/authorizeHoShell\(headers,env\)/);
 assert.match(stage,/await verifyStaffStageReview\(\{url,proof:/);
 assert.match(stage,/combined\?staffLocalRouteSearch:staffHoStageSearch/);
 assert.match(stage,/combined\?<HoStaffReviewContent controller=\{ready\.controller\} localAccessExtension=\{\(snapshot:Snapshot,roles:readonly RoleChoice\[\]\)=><NativeStaffEntitlementSample snapshot=\{snapshot\} roles=\{roles\}\/>\}\/>:<HoStaffReviewContent controller=\{ready\.controller\}\/>/);
 assert.doesNotMatch(stage,/\{\.\.\./);
 assert.match(content,/includeRegistration=\{!combined\}/);
 assert.match(content,/!combined&&view==="register"\?<StaffRegistrationQueue/);
 assert.match(content,/combined\?localAccessExtension\?\.\(snapshot,accessRoles\):null/);
 assert.ok(middleware.indexOf("return handleHoProductionMiddleware(request, env);")>=0);
 assert.ok(middleware.indexOf("return handleHoProductionMiddleware(request, env);")<middleware.indexOf("let staffCombinedEnabled="));
 assert.match(middleware,/staffCombinedEnabled\?!staffCombinedSyntax:invalidStaffPhaseOneRequest/);
 assert.doesNotMatch(stage,/StaffNativeWorkspace|fetch\(|method:\s*["'](?:POST|PATCH|PUT|DELETE)["']/);
});

test("registered Staff TDD contract owns the exact combined M1B dependencies and its regression",()=>{
 const registry=JSON.parse(readFileSync("config/tdd-admission.json","utf8"));
 const entries=registry.modules.filter((m:{route:string})=>m.route==="/ho/staff");
 assert.equal(entries.length,1);
 const e=entries[0];
 assert.equal(e.profile,"TDD_DEFAULT");
 for(const f of ["app/ho/staff/StaffSurfaceEntitlementPreview.tsx","app/ho/staff/StaffSurfaceEntitlementSample.tsx","app/ho/staff/staff-combined-m1b-route.ts","app/ho/staff/staff-surface-entitlement-preview-model.ts","app/ho/staff/staff-v2-local-entitlement-fixture.ts"]){
  assert.equal(e.files.filter((p:string)=>p===f).length,1);
  assert.ok(!e.externalReferences.some((r:{file:string})=>r.file===f));
 }
 assert.equal(e.tests.filter((p:string)=>p==="lib/pap2676-combined-staff-m1b.test.ts").length,1);
 const sample=readFileSync("app/ho/staff/StaffSurfaceEntitlementSample.tsx","utf8");
 assert.match(sample,/fixture=\{bound\.fixture\} projection=\{bound\.projection\} at=\{bound\.at\}/);
 assert.doesNotMatch(sample,/\{\.\.\./);
});

test("reconciled M11 production and ACL review stay disjoint across exact hosts",async()=>{
 const {decideM11ShellRequest,M11_SHELL_FLAG}=await import("./team-m11-shell-admission");
 const {decideHoProductionIngress,HO_PRODUCTION_ORIGIN}=await import("./ho-production-admission");
 const production={...env,APP_ENV:"production",TEAM_M11_SHELL_ONLY:M11_SHELL_FLAG,TOS_PRODUCTION_ADMISSION:"m11-shell-only-v1",HO_PRODUCTION_ADMISSION:"enabled",HO_PRODUCTION_FOUNDER_USER_IDS:real,HO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
 const request=(h:string,p:string,method="GET")=>new Request("https://"+h+p,{method,headers:{host:h}});
 for(const [h,p,kind] of [["bo.pinohouse.art","/bo","bo"],["tos.pinohouse.art","/tos","tos"]] as const){
  assert.equal(staffCombinedM1BEnabled(production,h),false);
  assert.equal(decideM11ShellRequest(request(h,p),production).kind,kind);
  assert.equal(decideM11ShellRequest(request(h,p,"POST"),production).kind,"deny");
 }
 assert.equal(staffCombinedM1BEnabled(production,"ho.pinohouse.art"),false);
 assert.equal(decideHoProductionIngress(new Request(HO_PRODUCTION_ORIGIN+path+"?record=STAFF-MOCK-001",{headers:{host:"ho.pinohouse.art"}}),production),"deny");
 const stage={...production,APP_ENV:"staging"};
 assert.equal(staffCombinedM1BEnabled(stage,host),true);
 assert.equal(decideM11ShellRequest(request(host,path+"?record=STAFF-MOCK-001"),stage).kind,"legacy");
 const page=readFileSync("app/ho/staff/page.tsx","utf8"),mw=readFileSync("middleware.ts","utf8");
 const guard=page.indexOf('if(incoming.get("host")===HO_PRODUCTION_HOSTNAME)'),preview=page.indexOf("if(staffCombinedM1BEnabled(env,host))");
 assert.ok(guard>=0&&preview>guard);
 assert.ok(page.indexOf('createAdmission="record-only"')>guard&&page.indexOf('createAdmission="record-only"')<preview);
 const prod=mw.indexOf("return handleHoProductionMiddleware(request, env);"),shell=mw.indexOf("const shell=decideM11ShellRequest(request,shellEnv);"),acl=mw.indexOf("let staffCombinedEnabled=");
 assert.ok(prod>=0&&shell>prod&&acl>shell);
 const entry=JSON.parse(readFileSync("config/tdd-admission.json","utf8")).modules.find((m:{route:string})=>m.route==="/ho/staff");
 assert.equal(entry.externalReferences.filter((r:{file:string;owner:string})=>r.file==="lib/ho-m11-staff-contract.ts"&&r.owner==="PAP-2715").length,1);
});
