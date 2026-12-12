import test from "node:test";
import assert from "node:assert/strict";
import {surfaceSession} from "./workspace-adapters/session";
const origin="https://ho.staging.pinohouse.art",root="/api/ho/staff/directory",id="019a0000-0000-7000-8000-000000000003";
test("PAP-2395 exact HO directory GET list/detail, no sibling, query, wrong host or mutation",async()=>{
 const calls:string[]=[];const session=surfaceSession("HO",origin,async(url,init)=>{calls.push(String(url));assert.equal(init?.method,"GET");return Response.json({data:null});});
 try{
  await session.transport(root,{method:"GET"});await session.transport(root+"/"+id,{method:"GET"});
  for(const [path,method] of [[root,"POST"],[root,"HEAD"],[root+"/","GET"],[root+"?centerId="+id,"GET"],[root+"/"+id+"?x=1","GET"],[root+"/"+id+"/extra","GET"],[root+"/invalid","GET"],[root+"/019a0000-0000-4000-8000-000000000003","GET"],["/api/ho/staff/create","POST"],["/api/ho/staff/create/receipt","POST"],["https://bo.staging.pinohouse.art"+root,"GET"]])await assert.rejects(session.transport(path,{method}),{status:404});
  assert.deepEqual(calls,[origin+root,origin+root+"/"+id]);
 }finally{session.dispose();}
});
import {hoProductionStaffSession} from "./workspace-adapters/session";
test("PAP-2715 production Staff session refreshes current Founder and admits exact directory only",async()=>{
 const prod="https://ho.pinohouse.art",calls:string[]=[];let actual=id;
 const s=hoProductionStaffSession(prod,id,async(input,init)=>{
  const path=new URL(String(input)).pathname;calls.push(path);
  if(path===root||path.startsWith(root+"/"))assert.equal(new Headers(init?.headers).get("x-pino-expected-staff-principal"),id);
  return Response.json({data:path==="/api/bo/context"?{userId:actual,surface:"BO",entitled:true,permissionKeys:["team.bo.access"]}:[]});
 });
 const signal=new AbortController().signal;
 try{
  await assert.rejects(s.transport(root),{status:403});assert.equal(calls.length,0);
  await s.refresh(signal);await s.transport(root);await s.transport(root+"/"+id);await s.transport("/api/bo/centers");
  for(const [path,method] of [[root+"?centerId="+id,"GET"],[root+"/"+id+"/extra","GET"],["/api/ho/staff/create","POST"],["/api/ho/staff/create/receipt","POST"],["/api/bo/staffs","GET"],["/api/ho/staff/activation","POST"],["https://bo.pinohouse.art"+root,"GET"]])await assert.rejects(s.transport(path,{method}),{status:404});
  await assert.rejects(s.transport(root,{headers:{"x-pino-expected-staff-principal":id}}),{status:403});
  actual="019a0000-0000-7000-8000-000000000004";
  await assert.rejects(s.refresh(signal),{status:401});await assert.rejects(s.transport(root),{status:403});
  assert.deepEqual(calls,["/api/bo/context",root,root+"/"+id,"/api/bo/centers","/api/bo/context"]);
 }finally{s.dispose()}
});
