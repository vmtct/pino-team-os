import assert from "node:assert/strict";
import test from "node:test";
import {NextRequest} from "next/server";
import {middleware} from "../middleware";
import {safeBoStagingReturnTo,boStagingReturnFromSearch} from "./bo-staging-return-to";
import {CHECKLIST_STAGE_PATH,type ChecklistStageEnv} from "./pap2451-checklist-stage-route";
import {verifyChecklistStageClient} from "./pap2451-checklist-stage-client";

const center="11111111-1111-7111-8111-111111111111",bo="22222222-2222-7222-8222-222222222222",tos="33333333-3333-7333-8333-333333333333";
const env:ChecklistStageEnv={APP_ENV:"staging",BO_UI_ONLY:"enabled",CHECKLIST_M1_REVIEW:"enabled",CHECKLIST_M1_REVIEW_CENTER_ID:center,BO_CHECKLIST_M1_REVIEW_ACTOR_ID:bo,TOS_CHECKLIST_M1_REVIEW_ACTOR_ID:tos};
const origin="https://bo.staging.pinohouse.art",path=CHECKLIST_STAGE_PATH.class+"?centerId="+center+"&record=RUNNING-CLASS-MOCK-001&surface=detail&tab=checklist";
const headers={cookie:"pino_staff_password_session=fixture-only"};
test("PAP-2451 pre-stream navigation is conditional on trusted server context, not a header or a session hint",()=>{
 const key=Symbol.for("__cloudflare-context__"),prior=Object.getOwnPropertyDescriptor(globalThis,key);
 const set=(value:unknown)=>Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
 try{
  set(undefined);
  assert.equal(middleware(new NextRequest(origin+path,{headers:{...headers,"x-pino-checklist-review":"enabled"}})).status,404);
  assert.equal(safeBoStagingReturnTo(path),null);
  set({env});
  const req=middleware(new NextRequest(origin+path,{headers}));
  assert.equal(req.headers.get("x-middleware-next"),"1");
  const login=middleware(new NextRequest(origin+path));
  assert.equal(login.status,307);
  assert.equal(boStagingReturnFromSearch(new URL(login.headers.get("location")!).search),path);
  for(const invalid of [path.replace(center,tos),path+"&tab=history",path+"&m1Preview=1",path.replace("RUNNING-CLASS-MOCK-001","RUNNING-CLASS-MOCK-002")]){
   assert.equal(middleware(new NextRequest(origin+invalid,{headers})).status,404,invalid);
  }
  set({env:{...env,APP_ENV:"production"}});
  assert.equal(middleware(new NextRequest(origin+path,{headers})).status,404);
 }finally{if(prior)Object.defineProperty(globalThis,key,prior);else Reflect.deleteProperty(globalThis,key);}
});
test("PAP-2451 client scope proof uses only read requests and rejects stale actor, foreign Center or missing feature permissions",async()=>{
 const proof={surface:"BO" as const,module:"evidence" as const,actorId:bo,centerId:center};
 const permissions=["team.bo.access","delivery.opening_evidence.view","delivery.opening_evidence.review"];
 const transport=(opts:{actor?:string;centers?:string[];permissions?:string[];status?:number;changed?:boolean}={})=>{
  const calls:string[]=[];let contexts=0;
  const fetcher:typeof fetch=async(input,init)=>{
   const url=new URL(String(input));assert.equal(url.origin,origin);assert.equal(init?.method,"GET");calls.push(url.pathname);
   if(url.pathname==="/api/bo/context"){contexts++;return Response.json({data:{userId:opts.changed&&contexts>1?tos:opts.actor??bo,surface:"BO",entitled:true,permissionKeys:opts.permissions??permissions}});}
   if(url.pathname==="/api/bo/centers")return Response.json({data:(opts.centers??[center]).map(id=>({id}))});
   assert.equal(url.pathname,"/api/bo/opening-evidence");assert.equal(url.searchParams.get("centerId"),center);assert.equal(url.searchParams.get("limit"),"1");assert.equal(url.searchParams.get("subjectType"),"CLASS");
   return Response.json({data:{rows:[],total:0}},{status:opts.status??200});
  };
  return {fetcher,calls};
 };
 const valid=transport();
 assert.deepEqual(await verifyChecklistStageClient(proof,origin,new AbortController().signal,valid.fetcher),proof);
 assert.ok(valid.calls.includes("/api/bo/opening-evidence"));
 for(const opts of [{actor:tos},{centers:[tos]},{permissions:permissions.slice(0,2)},{status:403},{changed:true}]){
  await assert.rejects(verifyChecklistStageClient(proof,origin,new AbortController().signal,transport(opts).fetcher));
 }
 await assert.rejects(verifyChecklistStageClient(proof,"https://bo.pinohouse.art",new AbortController().signal,valid.fetcher));
});
