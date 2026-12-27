/** PAP-2472: fictional Core binding, no network or mounted route. */
import {test} from "node:test";
import assert from "node:assert/strict";
import {handleBoDirectPublicationRequest as handle} from "./bo-post-direct-publication-handler";
import type {BoAccessRequest} from "./bo-core";
import type {BoPostDraftEnv} from "./bo-post-draft-handler";
const id=(n:number)=>"01900000-0000-7000-8000-"+String(n).padStart(12,"0");
const centerId=id(1),postId=id(2),actorId=id(3),root="learning/piner-posts/"+postId,host="https://bo.staging.pinohouse.art",key="synthetic-direct-123";
const body={expectedVersion:4,attachmentIds:[id(5),id(4)]};
const receipt={action:"DIRECT_PUBLISH",postId,centerId,submittedVersion:5,committedVersion:6,replayed:false};
const state={status:"HIDDEN",editorialVersion:7,submittedVersion:5,returnReason:null};
function setup(permissions=["piner.post.view","piner.post.publish"],override?:unknown){
 const calls:BoAccessRequest[]=[];
 const env:BoPostDraftEnv={APP_ENV:"staging",PINO_BO_CORE:{async executeWithStaffPassword(r,t){
  assert.equal(t,"synthetic-session");calls.push(r);
  return {status:200,body:{data:r.path==="context"?{userId:actorId,surface:"BO",entitled:true,permissionKeys:permissions}:override??(r.method==="POST"?{...receipt,objectKey:"synthetic-private"}:{...state,storageKey:"synthetic-private"})},requestId:"qa"};
 }}};
 return {env,calls};
}
function req(action="publish",opts:{method?:string;origin?:string;host?:string;query?:string;actor?:string;cookie?:string;body?:unknown;key?:string}={}){
 const method=opts.method??(action==="publish"?"POST":"GET");
 return new Request((opts.host??host)+"/api/bo/"+root+"/"+action+(opts.query??"?centerId="+centerId),{method,headers:{origin:opts.origin??host,cookie:opts.cookie??"pino_staff_password_session=synthetic-session","x-pino-expected-actor":opts.actor??actorId,...(method==="POST"?{"content-type":"application/json","idempotency-key":opts.key??key}:{})},...(method==="POST"?{body:JSON.stringify(opts.body??body)}:{})});
}
test("PAP-2472 publication uses exact BO context, permission and ordered command; receipt is allowlisted",async()=>{
 const h=setup();const r=await handle(req(),h.env,root+"/publish");
 assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"no-store");assert.deepEqual(await r.json(),{data:receipt});
 assert.deepEqual(h.calls,[{method:"GET",path:"context",resource:{centerId}},{method:"POST",path:root+"/publish?centerId="+centerId,resource:{centerId},body,idempotencyKey:key}]);
});
test("PAP-2472 read remains distinct, view-only permission is sufficient",async()=>{
 const h=setup(["piner.post.view"]);const r=await handle(req("editorial-state"),h.env,root+"/editorial-state");
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{data:state});assert.equal(h.calls[1]?.method,"GET");
});
test("PAP-2472 missing publish grant, legacy submit-only or actor mismatch cannot dispatch",async()=>{
 for(const perms of [["piner.post.view"],["piner.post.view","piner.post.submit"]]){
  const h=setup(perms);assert.equal((await handle(req(),h.env,root+"/publish")).status,403);assert.equal(h.calls.length,1);
 }
 const h=setup();assert.equal((await handle(req("publish",{actor:id(8)}),h.env,root+"/publish")).status,403);assert.equal(h.calls.length,1);
});
test("PAP-2472 host, environment, origin, query, method and support denial before command",async()=>{
 const h=setup();
 for(const [request,status] of [[req("publish",{host:"https://bo.pinohouse.art"}),404],[req("publish",{origin:"https://other.invalid"}),403],[req("publish",{query:"?centerId="+centerId+"&centerId="+centerId}),400],[req("publish",{method:"GET"}),405],[req("publish",{cookie:"pino_staff_password_session=synthetic-session; pino_support_session=synthetic-support"}),403]] as const)assert.equal((await handle(request,h.env,root+"/publish")).status,status);
 assert.equal((await handle(req(),{...h.env,APP_ENV:"production"},root+"/publish")).status,404);assert.equal(h.calls.length,0);
});
test("PAP-2472 rejects extra fields, invalid key, incomplete order, oversized payload",async()=>{
 const h=setup();
 for(const input of [{...body,actorId},{...body,attachmentIds:[]},{...body,attachmentIds:[id(5),id(5)]},{...body,expectedVersion:Number.MAX_SAFE_INTEGER},{...body,caption:"x".repeat(9000)}])assert.equal((await handle(req("publish",{body:input}),h.env,root+"/publish")).status,400);
 assert.equal((await handle(req("publish",{key:"short"}),h.env,root+"/publish")).status,400);assert.equal(h.calls.length,0);
});
test("PAP-2472 wrong receipt or editorial version fails closed with no retry",async()=>{
 for(const bad of [{...receipt,centerId:id(9)},{...receipt,committedVersion:5}]){
  const h=setup(undefined,bad);assert.equal((await handle(req(),h.env,root+"/publish")).status,502);assert.equal(h.calls.length,2);
 }
 const h=setup(undefined,{...state,editorialVersion:4});assert.equal((await handle(req("editorial-state"),h.env,root+"/editorial-state")).status,502);assert.equal(h.calls.length,2);
});

import {postDraftHostDecision} from "./bo-post-draft-host-contract";
test("PAP-2472 direct routes require BO Staging and exact methods",()=>{
 const host="bo.staging.pinohouse.art",base="/api/bo/"+root;
 for(const [action,method] of [["publish","POST"],["editorial-state","GET"]] as const){
  const path=base+"/"+action;
  assert.equal(postDraftHostDecision(host,path,method),"next");
  assert.equal(postDraftHostDecision(host,path,method==="POST"?"GET":"POST"),"not_found");
  assert.equal(postDraftHostDecision("bo.pinohouse.art",path,method),"not_found");
 }
});

test("PAP-2960 Center recall, reason, scope and new revision",async()=>{
 for(const op of ["hide","republish"]){
  const expectedVersion=op==="hide"?6:7;
  const command=op==="hide"?{expectedVersion,reason:"Sai ảnh"}:{expectedVersion,caption:"Bản sửa",attachmentIds:[id(5)]};
  const {env}=setup(undefined,{...receipt,action:op.toUpperCase(),committedVersion:expectedVersion+1});
  const send=(body:unknown,e=env)=>handle(req(op,{method:"POST",body}),e,root+"/"+op);
  assert.equal((await send(command)).status,200);
  assert.equal((await send({...command,centerId})).status,400);
  assert.equal((await send(command,setup(["piner.post.view"]).env)).status,403);
  assert.equal((await send(command,setup().env)).status,502);
  assert.equal((await send(op==="hide"?{expectedVersion,reason:" "}:{...command,attachmentIds:[]})).status,400);
 }
});

test("PAP-2960 recall preview is private, scoped and requires publication rights",async()=>{
 const path=root+"/recall-state";
 const snapshot={postId,centerId,hidden:false,version:6,submittedVersion:5,caption:"Ảnh",attachmentIds:[id(4)]};
 const read=(data:unknown,rights?:string[])=>handle(req("recall-state"),setup(rights,data).env,path);
 const ok=await read({...snapshot,objectKey:"private"});
 assert.equal(ok.status,200);
 assert.equal(ok.headers.get("cache-control"),"no-store");
 assert.equal(JSON.stringify(await ok.json()).includes("objectKey"),false);
 assert.equal((await read(snapshot,["piner.post.view"])).status,403);
 for(const patch of [{postId:id(8)},{centerId:id(8)},{version:5},{attachmentIds:[]},{hidden:1}]){
  assert.equal((await read({...snapshot,...patch})).status,502);
 }
});
