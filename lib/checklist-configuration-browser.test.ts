import test from "node:test";
import assert from "node:assert/strict";
import {browserChecklistPorts,checklistExpectedPrincipalHeader} from "./checklist-configuration-browser";
import {configurationRoute,configurationCommand} from "./checklist-configuration-port";
import {catalogView,catalogManage,assignmentView} from "./checklist-configuration-session";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const ho={surface:"HO",environment:"staging",actorId:id(1),epoch:2} as const;
const scope={centerId:id(2),runningClassId:id(3)};
const bo={...ho,surface:"BO",scope} as const;
const capability={surface:"HO",actorId:ho.actorId,environment:"staging",mode:"CHECKLIST_V1",permissionKeys:[catalogView,catalogManage]};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json; charset=utf-8"}});
const signal=new AbortController().signal;
test("PAP-2489 exact authenticated same-origin HO capability and create replay key without credential in URL/body",async()=>{
 const seen:{url:string;init:RequestInit}[]=[];
 const f:typeof fetch=async(input,init)=>{seen.push({url:String(input),init:init!});return json({data:seen.length===1?capability:{itemId:id(4)}},seen.length===1?200:201);};
 const ports=browserChecklistPorts(ho,f);
 assert.equal((await ports.verify(signal) as {surface:string}).surface,"HO");
 const route=configurationRoute("HO","/api/ho/checklist","POST")!;
 const body={label:"Desk",mode:"CHECK",status:"DRAFT"};
 const command=configurationCommand(route,body,"request-123");
 assert.equal((await ports.request({route,command},signal)).status,201);
 assert.deepEqual(seen.map(x=>x.url),["/api/ho/checklist/capabilities","/api/ho/checklist"]);
 for(const {init} of seen){
  assert.equal(init.credentials,"same-origin");assert.equal(init.mode,"same-origin");assert.equal(init.cache,"no-store");assert.equal(init.redirect,"error");assert.equal(init.signal,signal);
  assert.equal(new Headers(init.headers).get(checklistExpectedPrincipalHeader),ho.actorId);
  assert.equal(new Headers(init.headers).has("authorization"),false);
 }
 assert.equal(seen[0]!.init.body,undefined);
 assert.equal(new Headers(seen[0]!.init.headers).has("idempotency-key"),false);
 assert.deepEqual(JSON.parse(String(seen[1]!.init.body)),body);
 assert.equal(new Headers(seen[1]!.init.headers).get("idempotency-key"),"request-123");
});
test("PAP-2489 exact BO scope and canonical request rejection before fetch",async()=>{
 let calls=0;
 const ports=browserChecklistPorts(bo,async()=>{calls++;return json({data:{...capability,surface:"BO",scope,permissionKeys:[assignmentView]}});});
 const base="/api/bo/delivery/running-classes/"+scope.runningClassId+"/checklist";
 const route=configurationRoute("BO",base+"?centerId="+scope.centerId,"GET")!;
 const command=configurationCommand(route);
 await ports.verify(signal);await ports.request({route,command},signal);
 assert.equal(calls,2);
 await assert.rejects(ports.request({route:{...route,url:"https://evil.invalid"+route.url},command},signal));
 await assert.rejects(ports.request({route,command:{...command,resource:{centerId:id(9)}}},signal));
 const other=configurationRoute("BO",base+"?centerId="+id(9),"GET")!;
 await assert.rejects(ports.request({route:other,command:configurationCommand(other)},signal));
 assert.equal(calls,2);
});
test("PAP-2489 reject wrong actor, non-JSON, redirects and abort; denial is never a fixture",async()=>{
 await assert.rejects(browserChecklistPorts(ho,async()=>json({data:{...capability,actorId:id(9)}})).verify(signal));
 await assert.rejects(browserChecklistPorts(ho,async()=>new Response("<html/>",{status:200,headers:{"content-type":"text/html"}})).verify(signal));
 await assert.rejects(browserChecklistPorts(ho,async()=>new Response(null,{status:302,headers:{location:"/login"}})).verify(signal));
 await assert.rejects(browserChecklistPorts(ho,async()=>json({data:capability},403)).verify(signal));
 const controller=new AbortController();
 await assert.rejects(browserChecklistPorts(ho,async()=>{controller.abort();return json({data:capability});}).verify(controller.signal),/abort/i);
 let called=false;
 await assert.rejects(browserChecklistPorts(ho,async()=>{called=true;return json({data:capability});}).verify(controller.signal),/abort/i);
 assert.equal(called,false);
});
