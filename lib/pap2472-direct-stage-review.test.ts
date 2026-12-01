import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {configuredPostStageReview,hasPostStagePermissions,validPostStageQuery,reviewPermissions} from "../app/bo/piner-posts/direct-stage-review";
const actor="01a00000-0000-7000-8000-000000000001",center="01a00000-0000-7000-8000-000000000002",host="bo.staging.pinohouse.art";
const env={APP_ENV:"staging",BO_POST_DIRECT_M1_REVIEW:"enabled",BO_POST_DIRECT_M1_ACTOR_ID:actor,BO_POST_DIRECT_M1_CENTER_ID:center};
test("PAP-2472 review default off, exact environment, actor and Center",()=>{
 assert.deepEqual(configuredPostStageReview(env,host),{actorId:actor,centerId:center});
 for(const e of [{},{...env,APP_ENV:"production"},{...env,BO_POST_DIRECT_M1_REVIEW:"disabled"},{...env,BO_POST_DIRECT_M1_ACTOR_ID:"x"},{...env,BO_POST_DIRECT_M1_CENTER_ID:"x"}])assert.equal(configuredPostStageReview(e,host),null);
 assert.equal(configuredPostStageReview(env,"other.invalid"),null);
 assert.equal(hasPostStagePermissions(reviewPermissions),true);
 for(const key of reviewPermissions)assert.equal(hasPostStagePermissions(reviewPermissions.filter(k=>k!==key)),false);
});
test("PAP-2472 review query exact scoped synthetic only",()=>{
 for(const q of ["","centerId="+center,"record=POST-MOCK-001","record=POST-MOCK-001&tab=media","centerId="+center+"&record=POST-MOCK-002&tab=history"])assert.equal(validPostStageQuery(new URLSearchParams(q),center),true,q);
 for(const q of ["centerId="+actor,"centerId="+center+"&centerId="+center,"record="+actor,"record=POST-MOCK-001&record=POST-MOCK-002","tab=media","record=POST-MOCK-001&tab=x","m1Preview=1","x=y"])assert.equal(validPostStageQuery(new URLSearchParams(q),center),false,q);
});
test("PAP-2472 server admission and client fixture boundaries",()=>{
 const read=(p:string)=>readFileSync(new URL(p,import.meta.url),"utf8");
 const server=read("../app/bo/piner-posts/direct-stage-review.server.ts"),client=read("../app/bo/piner-posts/DirectPostStageReview.tsx"),page=read("../app/bo/piner-posts/page.tsx");
 assert.match(server,/authorizeBoShell/);assert.match(server,/loadAuthorizedDirectoryCenters/);assert.match(server,/current.userId===actor.userId/);assert.match(server,/decideM1Preview/);
 assert.match(client,/surfaceSession\("BO"/);assert.match(client,/principal.userId!==proof.actorId/);assert.match(client,/center.selected!==proof.centerId/);assert.match(client,/createPostPreviewSession\(\)/);assert.match(client,/TddPreferencePolicy.Provider value="ephemeral"/);assert.doesNotMatch(client,/openNativeDraftSession|postWorkflowClient|sessionStorage|localStorage/);
 assert.match(page,/authorizePostStageReview/);assert.match(page,/BO_POST_DIRECT_M1_REVIEW==="enabled"/);assert.match(page,/<BoPostsTdd\/>/);
});


test("PAP-2472 bounded proof returns no live rows and denies bad scope, malformed or denied response",async()=>{
 const {verifyPostStageRead,isPostStageRead,POST_STAGE_ORIGIN}=await import("../app/bo/piner-posts/direct-stage-review");
 const signal=new AbortController().signal;
 let calls=0;
 const ok:typeof fetch=async(input,init)=>{
  calls++;const url=new URL(String(input));
  assert.equal(isPostStageRead(url,center),true);assert.equal(init?.method,"GET");assert.equal(new Headers(init?.headers).get("x-pino-expected-actor"),actor);assert.equal(init?.cache,"no-store");assert.equal(init?.body,undefined);
  return Response.json({data:{posts:[],nextBeforeId:null}});
 };
 assert.equal(await verifyPostStageRead(actor,center,signal,ok),undefined);assert.equal(calls,1);
 for(const value of [{data:{posts:[{}],nextBeforeId:null}},{data:{posts:[],nextBeforeId:actor}},{data:null}])await assert.rejects(verifyPostStageRead(actor,center,signal,async()=>Response.json(value)));
 for(const status of [401,403,404,503])await assert.rejects(verifyPostStageRead(actor,center,signal,async()=>Response.json({}, {status})));
 for(const suffix of ["?centerId="+actor+"&limit=1","?centerId="+center+"&limit=2","?centerId="+center+"&limit=1&limit=1","?centerId="+center+"&limit=1&x=1"])assert.equal(isPostStageRead(new URL("/api/bo/learning/piner-posts"+suffix,POST_STAGE_ORIGIN),center),false);
 const ctl=new AbortController();ctl.abort();await assert.rejects(verifyPostStageRead(actor,center,ctl.signal,ok));assert.equal(calls,1);
});
test("PAP-2472 actual server review uses existing scoped read and denies wrong scope or revoked permission",async()=>{
 const {authorizePostStageReview}=await import("../app/bo/piner-posts/direct-stage-review.server");
 type ReadEnv=import("./bo-read-handler").BoReadEnv;
 type AccessRequest=import("./bo-core").BoAccessRequest;
 const headers=new Headers({host,cookie:"pino_staff_password_session=synthetic-local-test"});
 const setup=(options:{outside?:boolean;scopeDenied?:boolean;badPage?:boolean;revoked?:boolean;noCenter?:boolean}={})=>{
  const calls:AccessRequest[]=[];let unscoped=0;
  const binding:ReadEnv["PINO_BO_CORE"]={async executeWithStaffPassword(request,session){
   assert.equal(session,"synthetic-local-test");calls.push(request);assert.equal(request.method,"GET");
   const result=(data:unknown,status=200)=>({status,body:{data},requestId:"local-test"});
   if(request.path==="context"){
    if(!request.resource)unscoped++;
    if(request.resource){assert.deepEqual(request.resource,{centerId:center});if(options.scopeDenied)return result(null,403);}
    const userId=options.outside?center:actor;
    return result({userId,email:"synthetic@example.invalid",surface:"BO",entitled:true,permissionKeys:options.revoked&&unscoped>1?reviewPermissions.filter(k=>k!=="piner.post.edit"):[...reviewPermissions]});
   }
   if(request.path==="centers")return result(options.noCenter?[]:[{id:center,displayName:"Synthetic Center"}]);
   assert.equal(request.path,"learning/piner-posts?centerId="+center+"&limit=1");assert.deepEqual(request.resource,{centerId:center});
   return result({posts:options.badPage?[{}]:[],nextBeforeId:null});
  }};
  return {calls,configured:{...env,PINO_BO_CORE:binding}};
 };
 const normal=setup();
 assert.deepEqual(await authorizePostStageReview(headers,normal.configured),{actorId:actor,centerId:center,centerSource:"centers"});
 assert.equal(normal.calls.filter(c=>c.path.startsWith("learning/piner-posts?")).length,1);
 const outside=setup({outside:true});assert.equal(await authorizePostStageReview(headers,outside.configured),null);assert.deepEqual(outside.calls.map(c=>c.path),["context"]);
 for(const options of [{scopeDenied:true},{badPage:true},{revoked:true},{noCenter:true}]){const denied=setup(options);await assert.rejects(authorizePostStageReview(headers,denied.configured));}
 const noAuth=setup();await assert.rejects(authorizePostStageReview(new Headers({host}),noAuth.configured));assert.equal(noAuth.calls.length,0);
 const support=setup();await assert.rejects(authorizePostStageReview(new Headers({host,cookie:"pino_staff_password_session=synthetic-local-test; pino_support_session=synthetic-denied"}),support.configured));assert.equal(support.calls.some(c=>c.path.startsWith("learning/piner-posts?")),false);
});
