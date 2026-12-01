import test from "node:test";
import assert from "node:assert/strict";
import {surfaceSession} from "./workspace-adapters/session";
import {createPayrollPiiStageFence,verifyPayrollPiiStageRead} from "./payroll-pii-stage-proof";
const A="0199f001-0000-7000-8000-000000000001";
const B="0199f001-0000-7000-8000-000000000002";
const ACTOR="synthetic-payroll-review-actor";
const O="https://bo.staging.pinohouse.art";
const REQUIRED=["team.bo.access","payroll.period.view","payroll.settlement.view"];
function setup(opts:{origin?:string;privateRead?:boolean;foreignActor?:boolean;foreignCenter?:boolean;revokeAfterRead?:boolean;swapAfterRead?:boolean;wrongRow?:boolean;wrongPage?:boolean;badCount?:boolean;empty?:boolean;status?:number;route?:boolean;routeDrift?:boolean;abortAfterRead?:boolean;missingSettlement?:boolean}={}){
 const calls:string[]=[];let reads=0,route=opts.route!==false;
 const controller=new AbortController();
 const json=(data:unknown,status=200)=>new Response(JSON.stringify({data}),{status});
 const fetcher=(async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=new URL(String(input)); calls.push(url.pathname+url.search);
  assert.equal(init?.method,"GET");assert.equal(init?.credentials,"same-origin");
  if(url.pathname==="/api/bo/context")return json({surface:"BO",entitled:true,userId:opts.foreignActor||(opts.swapAfterRead&&reads)?"other-synthetic-actor":ACTOR,permissionKeys:[...REQUIRED.filter(p=>!((opts.missingSettlement||opts.revokeAfterRead&&reads)&&p==="payroll.settlement.view")),...(opts.privateRead?["staff.record.private.view"]:[])]});
  if(url.pathname==="/api/bo/centers")return json([{id:opts.foreignCenter?B:A}]);
  assert.equal(url.pathname,"/api/bo/workforce/payroll/periods");
  assert.equal(url.searchParams.toString(),new URLSearchParams({centerId:A,limit:"1",offset:"0"}).toString());
  reads++; if(opts.routeDrift)route=false;if(opts.abortAfterRead)controller.abort();
  return json({data:opts.empty?[]:[{centerId:opts.wrongRow?B:A}],total:opts.badCount?2:opts.empty?0:1,...(opts.wrongPage?{centerId:B}:{})},opts.status??200);
 }) as typeof fetch;
 const session=surfaceSession("BO",opts.origin??O,fetcher,{id:A,source:"centers"});
 return {calls,session,run:()=>verifyPayrollPiiStageRead({session,actorId:ACTOR,centerId:A,isCurrentRoute:()=>route,signal:controller.signal}),reads:()=>reads};
}
test("current actor and Center proved both before and after exact GET; private rate remains separate",async()=>{
 for(const privateRead of [false,true]){
  const s=setup({privateRead});assert.equal(await s.run(),privateRead);
  assert.deepEqual(s.calls,["/api/bo/context","/api/bo/centers","/api/bo/workforce/payroll/periods?centerId="+A+"&limit=1&offset=0","/api/bo/context","/api/bo/centers"]);
 }
});
test("empty authorized scoped list with legacy omitted outer Center is accepted",async()=>{
 const s=setup({empty:true});assert.equal(await s.run(),false);
});
test("foreign actor, unassigned Center, missing read grant or wrong route stop before payroll GET",async()=>{
 for(const opts of [{foreignActor:true},{foreignCenter:true},{missingSettlement:true},{route:false}]){
  const s=setup(opts);await assert.rejects(s.run());assert.equal(s.reads(),0);
 }
});
test("foreign row, foreign outer Center, invalid page and denied GET fail closed",async()=>{
 for(const opts of [{wrongRow:true},{wrongPage:true},{empty:true,badCount:true},{status:403}]){
  const s=setup(opts);await assert.rejects(s.run());assert.equal(s.reads(),1);
 }
});
test("actor swap, grant revocation, navigation and abort during read fail closed",async()=>{
 for(const opts of [{swapAfterRead:true},{revokeAfterRead:true},{routeDrift:true},{abortAfterRead:true}]){
  const s=setup(opts);await assert.rejects(s.run());assert.equal(s.reads(),1);
 }
});

test("mounted review fence revokes once, denies pending and future reads",async()=>{
 let calls=0,revocations=0,resolvePending!:(value:boolean)=>void;
 const pending=new Promise<boolean>(resolve=>{resolvePending=resolve;});
 const fence=createPayrollPiiStageFence(async()=>{
  calls++;
  if(calls===1)return false;
  if(calls===2)return pending;
  throw Error("read grant lost");
 },()=>{revocations++;});
 assert.equal(await fence(),false);
 const late=fence();const lateRejected=assert.rejects(late);
 await assert.rejects(fence(),/read grant lost/);
 resolvePending(true);await lateRejected;
 await assert.rejects(fence());
 assert.equal(revocations,1);assert.equal(calls,3);
});
test("private-rate downgrade revokes mounted preview without treating initial missing private grant as denial",async()=>{
 let privateRead=false,revocations=0;
 const fence=createPayrollPiiStageFence(async()=>privateRead,()=>{revocations++;});
 assert.equal(await fence(),false);
 privateRead=true;assert.equal(await fence(),true);
 privateRead=false;await assert.rejects(fence());
 privateRead=true;await assert.rejects(fence());
 assert.equal(revocations,1);
});
