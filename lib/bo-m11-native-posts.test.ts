import test from "node:test";
import assert from "node:assert/strict";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {handleHoProductionWorkerRequest} from "./ho-production-worker-routing";
import {handleBoPostDraftRequest,type BoPostDraftEnv} from "./bo-post-draft-handler";
import {handleBoPostWorkflowRequest} from "./bo-post-workflow-handler";
import {handleBoPostWorkflowRead} from "./bo-post-workflow-read-handler";
import {handleBoPostMediaRequest} from "./bo-post-media-handler";
import {boProductionPostSession} from "./workspace-adapters/session";
import type {BoAccessRequest} from "./bo-core";
const host="bo.pinohouse.art",origin="https://"+host,base="learning/piner-posts",api="/api/bo/"+base,page="/bo/piner-posts",id="01900000-0000-7000-8000-000000000001",post="01900000-0000-7000-8000-000000000002",other="01900000-0000-7000-8000-000000000003";
const flags={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",BO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const req=(p:string,method="GET",body?:object,headers:Record<string,string>={})=>new Request(origin+p,{method,headers:{host,origin,cookie:"pino_staff_password_session=synthetic","x-pino-expected-actor":id,"content-type":"application/json","idempotency-key":"synthetic-post-key-2706",...headers},...(body?{body:JSON.stringify(body)}:{})});
const url=(suffix="")=>api+suffix+"?centerId="+id;
test("PAP-2706 native Posts page and exact API grammar, no publish or fixture aperture",async()=>{
 const paths=[req(page+"?centerId="+id+"&record="+post+"&tab=media"),req(url()),req(url(),"POST",{personId:id}),req(url("/"+post),"PATCH",{expectedVersion:1,caption:"x"}),req(url("/"+post+"/submit"),"POST",{expectedVersion:1,attachmentIds:[other]}),req(url("/"+post+"/diaries")),req(url("/"+post+"/attachments/"+other+"/preview"))];
 const calls:string[]=[];
 const env={...flags,ASSETS:{async fetch(){calls.push("asset");return new Response("asset")}}};
 const app=async()=>{calls.push("app");return new Response("app")},legacy=async()=>{calls.push("legacy");return new Response("legacy")};
 for(const r of paths)assert.equal(await (await handleHoProductionWorkerRequest(r,env,app,legacy)).text(),"app");
 for(const r of [req(page+"?m1Preview=1"),req(page+"/extra"),req(url("/"+post+"/publish"),"POST"),req(url("/"+post+"/attachments/"+other+"/preview"),"POST"),req(url("/"+post+"/submit"),"POST",undefined,{origin:"https://evil.invalid"}),req(url()+"&centerId="+other),req(api)])assert.equal((await handleHoProductionWorkerRequest(r,env,app,legacy)).status,404);
 assert.deepEqual(calls,paths.map(()=>"app"));
 assert.equal(decideM11ShellRequest(req(page),{...flags,BO_PRODUCTION_NATIVE_BE:"disabled"}).kind,"bo");
});
test("PAP-2706 four Production Post BFF families retain selected-Center permissions and exact actor",async()=>{
 const calls:BoAccessRequest[]=[];let grants=["piner.post.view","piner.post.create","piner.post.edit","piner.post.submit","piner.post.diary.compose"],staff:unknown=id;
 const env:BoPostDraftEnv={...flags,PINO_BO_CORE:{async executeWithStaffPassword(r,t){
  assert.equal(t,"synthetic");
  if(r.path==="context"){assert.deepEqual(r.resource,{centerId:id});return {status:200,requestId:"context",body:{data:{surface:"BO",entitled:true,userId:id,staffMemberId:staff,permissionKeys:grants}}}}
  calls.push(r);assert.deepEqual(r.resource,{centerId:id});return {status:200,requestId:"synthetic",body:{data:{}}};
 }}};
 const cases=[
  [handleBoPostDraftRequest,req(url()),base],
  [handleBoPostDraftRequest,req(url("/"+post),"PATCH",{expectedVersion:1,caption:"x"}),base+"/"+post],
  [handleBoPostWorkflowRequest,req(url("/"+post+"/submit"),"POST",{expectedVersion:1,attachmentIds:[other]}),base+"/"+post+"/submit"],
  [handleBoPostWorkflowRead,req(url("/"+post+"/diaries"),"GET",undefined,{"idempotency-key":""}),base+"/"+post+"/diaries"],
  [handleBoPostMediaRequest,req(url("/"+post+"/attachments")),base+"/"+post+"/attachments"],
 ] as const;
 for(const [handle,r,p] of cases){
  const clean=r.clone();if(handle===handleBoPostWorkflowRead)clean.headers.delete("idempotency-key");
  assert.equal((await handle(clean,env,p)).status,200);
 }
 const n=calls.length;
 for(const [handle,r,p] of cases){const copy=r.clone();copy.headers.delete("idempotency-key");assert.equal((await handle(copy,{...env,BO_PRODUCTION_NATIVE_BE:"disabled"},p)).status,404);}
 grants=["piner.post.view"];assert.equal((await handleBoPostWorkflowRequest(req(url("/"+post+"/submit"),"POST",{expectedVersion:1,attachmentIds:[other]}),env,base+"/"+post+"/submit")).status,403);
 staff=null;assert.equal((await handleBoPostDraftRequest(req(url()),env,base)).status,403);
 assert.equal(calls.length,n);
});
test("PAP-2706 Posts-only client cannot transport unrelated BO API or foreign Center",async()=>{
 const calls:string[]=[];
 const s=boProductionPostSession(origin,async(input)=>{calls.push(String(input));return Response.json({data:{}})},{id,source:"centers"});
 await assert.rejects(s.transport("/api/bo/acquisition/households/search",{method:"POST"}));
 await assert.rejects(s.transport(api+"?centerId="+other,{method:"GET"}));
 await assert.rejects(s.transport(url("/"+post+"/publish"),{method:"POST"}));
 assert.equal(calls.length,0);
 assert.equal((await s.transport(url(),{method:"GET"})).status,200);
 s.dispose();assert.equal(calls.length,1);
});
