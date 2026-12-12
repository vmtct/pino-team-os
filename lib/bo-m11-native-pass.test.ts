import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {M11_PASS_MARKER,M11_PASS_VERSION,M11_PASS_ACTOR,M11_PASS_PAGE,M11_PASS_API,M11_PASS_PERMISSION} from "./bo-m11-pass-contract";
import {handleBoOperationalReadRequest} from "./bo-read-handler";
import {handleBoWriteRequest} from "./bo-write-handler";
import {boProductionPassSession} from "./workspace-adapters/session";
import {walkinPassBoApi} from "./open-studio-walkin-bo-api";
import type {BoAccessRequest} from "./bo-core";
const id=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),other=id(2),pass=id(3),actor=id(4),staff=id(5),parent=id(6);
const host="bo.pinohouse.art",origin="https://"+host,q="?centerId="+center,inventory=M11_PASS_API+"/inventory"+q,assign=M11_PASS_API+"/assign",history=M11_PASS_API+"/history"+q+"&passId="+pass,parents="/api/bo/identity/parents/directory"+q+"&limit=100&offset=0";
const marker={[M11_PASS_MARKER]:M11_PASS_VERSION,[M11_PASS_ACTOR]:actor},key="pap2706-pass-synthetic-001",body={centerId:center,parentId:parent,path:"AC"},row={id:pass,code:"PINO-OS-ABC",status:"ASSIGNED",path_code:"AC",parent_user_id:parent,center_id:center};
const config={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",BO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
function req(p:string,method="GET",extra:Record<string,string>={},data:unknown=body){return new Request(origin+p,{method,headers:{host,cookie:"pino_staff_password_session=synthetic","sec-fetch-site":"same-origin",...marker,...(method==="POST"?{origin,"content-type":"application/json","idempotency-key":key}:{}),...extra},...(method==="POST"?{body:JSON.stringify(data)}:{})});}
test("PAP-2706 Pass native renderer admits exact existing scoped read and assign only",()=>{
 for(const p of [M11_PASS_PAGE,M11_PASS_PAGE+q,M11_PASS_PAGE+q+"&record="+pass])assert.equal(decideM11ShellRequest(req(p),config).kind,"bo-native");
 for(const p of [inventory,history,parents])assert.equal(decideM11ShellRequest(req(p),config).kind,"bo-native-api");
 assert.equal(decideM11ShellRequest(req(assign,"POST"),config).kind,"bo-native-api");
 for(const p of [M11_PASS_API+"/inventory",inventory+"&centerId="+other,inventory+"&limit=101",history+"&offset=0",M11_PASS_PAGE+q+"&fixture=1"])assert.equal(decideM11ShellRequest(req(p),config).kind,"deny",p);
 for(const p of [M11_PASS_API+"/parent-contact-lookup",M11_PASS_API+"/parent-center-proofs",M11_PASS_API+"/batches",M11_PASS_API+"/revoke",assign+q])assert.equal(decideM11ShellRequest(req(p,"POST"),config).kind,"deny",p);
 assert.equal(decideM11ShellRequest(req(assign,"POST",{origin:"https://foreign.invalid"}),config).kind,"deny");
 assert.equal(decideM11ShellRequest(req(inventory,"GET",{[M11_PASS_ACTOR]:"invalid"}),config).kind,"deny");
 assert.equal(decideM11ShellRequest(new Request(origin+inventory,{headers:{host}}),config).kind,"legacy");
});
test("PAP-2706 Pass BFF same actor/Center, exact minimal inventory, independent Parent directory grant and history",async()=>{
 let permissions=["team.bo.access",M11_PASS_PERMISSION,"identity.parent_directory.view"],payload:unknown=[{...row,child_name:"NEVER_ECHO"}],changed=false,read=false;
 const calls:BoAccessRequest[]=[];
 const env={...config,PINO_BO_CORE:{async executeWithStaffPassword(r:BoAccessRequest,t:string){
  calls.push(r);assert.equal(t,"synthetic");assert.equal(r.method,"GET");
  if(r.path==="context")return {status:200,requestId:"ctx",body:{data:{surface:"BO",entitled:true,userId:changed&&read?other:actor,email:"synthetic@example.invalid",staffMemberId:staff,displayName:"Synthetic",permissionKeys:permissions}}};
  if(r.path==="centers")return {status:200,requestId:"centers",body:{data:[{id:center,displayName:"Synthetic"}]}};
  read=true;return {status:200,requestId:"read",body:{data:payload}};
 }}};
 const get=(p:string,e=env)=>handleBoOperationalReadRequest(req(p),e,p.split("?")[0]!.slice(8));
 const a=await get(inventory);assert.equal(a.status,200);assert.deepEqual((await a.json()).data,[row]);
 payload=[{...row,center_id:other}];assert.equal((await get(inventory)).status,502);
 payload=[{id:id(7),actor_user_id:actor,center_id:center,action:"ASSIGNED",path_code:"AC",at:"2026-12-12T00:00:00Z"}];assert.equal((await get(history)).status,200);
 payload=[{...row,center_id:other}];assert.equal((await get(history)).status,502);
 payload={scopeCenterId:center,total:0,limit:100,offset:0,items:[]};assert.equal((await get(parents)).status,200);
 permissions=["team.bo.access",M11_PASS_PERMISSION];calls.length=0;assert.equal((await get(parents)).status,403);assert.equal(calls.some(r=>r.path.includes("identity/parents/directory")),false);
 payload=[row];changed=true;read=false;assert.equal((await get(inventory)).status,403);changed=false;
 calls.length=0;assert.equal((await get(inventory.replace(center,other))).status,403);assert.equal(calls.some(r=>r.path.includes("walkin/inventory")),false);
 calls.length=0;assert.equal((await get(inventory,{...env,BO_PRODUCTION_NATIVE_BE:"disabled"})).status,404);assert.equal(calls.length,0);
});
test("PAP-2706 existing atomic assign requires exact body and actual readback; failed verification does not retry",async()=>{
 let permissions=["team.bo.access",M11_PASS_PERMISSION],result:unknown=row,back:unknown=[row],late=false,dispatched=false;
 const calls:BoAccessRequest[]=[];
 const env={...config,PINO_BO_CORE:{async executeWithStaffPassword(r:BoAccessRequest,t:string){
  calls.push(r);assert.equal(t,"synthetic");
  if(r.path==="context")return {status:200,requestId:"ctx",body:{data:{surface:"BO",entitled:true,userId:actor,email:"synthetic@example.invalid",staffMemberId:staff,displayName:"Synthetic",permissionKeys:late&&dispatched?["team.bo.access"]:permissions}}};
  if(r.path==="centers")return {status:200,requestId:"centers",body:{data:[{id:center,displayName:"Synthetic"}]}};
  if(r.method==="POST"){dispatched=true;assert.deepEqual(r.body,body);assert.equal(r.idempotencyKey,key);return {status:200,requestId:"write",body:{data:result}};}
  assert.equal(r.path,"open-studio/walkin/inventory"+q);return {status:200,requestId:"readback",body:{data:back}};
 }}};
 const post=(data:unknown=body,e=env,p=assign)=>handleBoWriteRequest(req(p,"POST",{},data),e,p.slice(8));
 const success=await post();assert.equal(success.status,200);assert.deepEqual((await success.json()).data,row);assert.deepEqual(calls.filter(r=>r.path.startsWith("open-studio")).map(r=>r.method),["POST","GET"]);
 calls.length=0;back=[];assert.equal((await post()).status,503);assert.equal(calls.filter(r=>r.method==="POST").length,1);back=[row];
 result={...row,parent_user_id:other};calls.length=0;assert.equal((await post()).status,503);assert.equal(calls.filter(r=>r.method==="POST").length,1);result=row;
 late=true;dispatched=false;calls.length=0;assert.equal((await post()).status,503);assert.equal(calls.filter(r=>r.method==="POST").length,1);late=false;
 calls.length=0;assert.equal((await post({...body,actorId:actor})).status,400);assert.equal(calls.length,0);
 assert.equal((await post({...body,centerId:other})).status,403);assert.equal(calls.some(r=>r.method==="POST"),false);
 permissions=["team.bo.access"];calls.length=0;assert.equal((await post()).status,403);assert.equal(calls.some(r=>r.method==="POST"),false);
 calls.length=0;assert.equal((await post(body,{...env,BO_PRODUCTION_NATIVE_BE:"disabled"})).status,404);assert.equal(calls.length,0);
 assert.equal((await post(body,env,M11_PASS_API+"/parent-contact-lookup")).status,404);assert.equal(calls.length,0);
});
test("PAP-2706 native Pass session locks other Center and proof actions, same renderer and recovery storage",async()=>{
 const calls:string[]=[];let permissions=["team.bo.access",M11_PASS_PERMISSION,"identity.parent_directory.view"];
 const fetcher:typeof fetch=async(input,init)=>{const u=new URL(String(input));calls.push(u.pathname);
  if(u.pathname==="/api/bo/context")return Response.json({data:{surface:"BO",entitled:true,userId:actor,permissionKeys:permissions}});
  if(u.pathname==="/api/bo/centers")return Response.json({data:[{id:center,displayName:"Synthetic"}]});
  const h=new Headers(init?.headers);assert.equal(h.get(M11_PASS_MARKER),M11_PASS_VERSION);assert.equal(h.get(M11_PASS_ACTOR),actor);
  if(u.pathname===assign){assert.deepEqual(JSON.parse(String(init?.body)),body);return Response.json({data:row});}
  return Response.json({data:[row]});
 };
 const s=boProductionPassSession(origin,fetcher,{id:center,source:"centers"},actor),signal=new AbortController().signal;
 await assert.rejects(s.transport(inventory));assert.equal(calls.length,0);await s.refresh(signal);await s.transport(inventory);await s.transport(parents);
 assert.deepEqual(await walkinPassBoApi.assign(parent,center,"AC",s.transport),row);const before=calls.length;
 await assert.rejects(s.transport(inventory.replace(center,other)));
 await assert.rejects(s.transport(assign,{method:"POST",headers:{"content-type":"application/json","idempotency-key":key},body:JSON.stringify({...body,centerId:other})}));
 await assert.rejects(s.transport(M11_PASS_API+"/parent-contact-lookup",{method:"POST"}));assert.equal(calls.length,before);
 permissions=["team.bo.access",M11_PASS_PERMISSION];await s.refresh(signal);await assert.rejects(s.transport(parents));s.dispose();
 const page=readFileSync("app/bo/open-studio-passes/page.tsx","utf8"),view=readFileSync("app/bo/open-studio-passes/BoOpenStudioPassesTdd.tsx","utf8"),actions=readFileSync("app/bo/open-studio-passes/CenterPassActions.tsx","utf8");
 assert.match(page,/await authorizeM11BoOperations/);assert.match(view,/boProductionPassSession/);assert.match(actions,/sessionStorage.setItem/);assert.match(actions,/productionActor\|\|!contactValue/);assert.match(actions,/productionActor\|\|!candidate/);
});
