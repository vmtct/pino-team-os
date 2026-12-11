import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {M11_STAFF_MARKER,M11_STAFF_VERSION} from "./bo-m11-staff-contract";
import {handleBoOperationalReadRequest} from "./bo-read-handler";
import {boProductionStaffSession,surfaceSession} from "./workspace-adapters/session";
import {readNativeStaffDirectory,readM11StaffCompensation} from "./staff-directory-native-read";
import type {BoAccessRequest} from "./bo-core";
const id=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),other=id(2),staff=id(3),actor=id(4),manager=id(5),rate=id(6);
const config={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",BO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const host="bo.pinohouse.art",origin="https://"+host,page="/bo/workforce/staffs",list="/api/bo/workforce/staff-records",comp=list+"/"+staff+"/private/compensation",q="?centerId="+center;
const row={id:staff,displayLabel:"Synthetic",status:"active",department:null,roleLabel:"Synthetic"};
const salary={id:rate,staffMemberId:staff,effectiveFrom:"2026-12-01",periodUntilExclusive:null,state:"CURRENT",amountMinor:100,currency:"VND",note:null,version:1,updatedAt:"2026-12-01T00:00:00Z"};
function req(p:string,method="GET",headers:Record<string,string>={}){return new Request(origin+p,{method,headers:{host,cookie:"pino_staff_password_session=synthetic","sec-fetch-site":"same-origin",...headers}});}
const marker={[M11_STAFF_MARKER]:M11_STAFF_VERSION};
test("PAP-2706 exact native Staff TDD pages and marked scoped readers; ordinary legacy traffic unchanged",()=>{
 for(const p of [page,page+q,page+q+"&view=register",page+q+"&view=active&record="+staff,page+q+"&record="+staff+"&surface=detail"])assert.equal(decideM11ShellRequest(req(p),config).kind,"bo-native",p);
 for(const p of [page+"/extra",page+q+"&centerId="+center,page+q+"&record=bad",page+q+"&view=register&record="+staff,page+q+"&surface=detail",page+q+"&view=admin",page+q+"&fixture=1"])assert.equal(decideM11ShellRequest(req(p),config).kind,"deny",p);
 for(const p of [list+q,comp+q]){
  assert.equal(decideM11ShellRequest(req(p,"GET",marker),config).kind,"bo-native-api");
  assert.equal(decideM11ShellRequest(req(p),config).kind,"legacy");
  assert.equal(decideM11ShellRequest(req(p,"GET",{...marker,"sec-fetch-site":"cross-site"}),config).kind,"deny");
  for(const method of ["POST","HEAD","PATCH","DELETE"])assert.equal(decideM11ShellRequest(req(p,method,marker),config).kind,"deny");
 }
 for(const p of [list,comp,list+q+"&centerId="+center,comp+q+"&staffId="+staff,list+"/"+staff+"/current-profile"+q,list+"/"+staff+"/private/registration-link"+q,list+"/"+staff+"/current-bank-profile"+q])assert.equal(decideM11ShellRequest(req(p,"GET",marker),config).kind,"deny",p);
 assert.equal(decideM11ShellRequest(req(comp+q,"GET",{[M11_STAFF_MARKER]:"wrong"}),config).kind,"deny");
 assert.equal(decideM11ShellRequest(req(page+q),{...config,BO_PRODUCTION_NATIVE_BE:"disabled"}).kind,"bo");
});
test("PAP-2706 native Staff BFF rechecks current actor and Center, preserves private permission and target membership",async()=>{
 const calls:BoAccessRequest[]=[];
 let grant=["team.bo.access","staff.record.view","staff.record.private.view"],rows:unknown=[row],rates:unknown=[salary],revoke=false,read=false;
 const env={...config,PINO_BO_CORE:{async executeWithStaffPassword(r:BoAccessRequest,t:string){
  calls.push(r);assert.equal(t,"synthetic");assert.equal(r.method,"GET");
  if(r.path==="context")return {status:200,requestId:"ctx",body:{data:{surface:"BO",entitled:true,userId:actor,email:"synthetic@example.invalid",staffMemberId:manager,displayName:"Synthetic",permissionKeys:revoke&&read?["team.bo.access","staff.record.view"]:grant}}};
  if(r.path==="centers")return {status:200,requestId:"centers",body:{data:[{id:center,displayName:"Synthetic"}]}};
  assert.deepEqual(r.resource,{centerId:center});
  if(r.path===list.slice(8))return {status:200,requestId:"list",body:{data:rows}};
  assert.equal(r.path,comp.slice(8));read=true;
  return {status:200,requestId:"comp",body:{data:rates}};
 }}};
 const get=(p:string,headers:Record<string,string>=marker,e=env)=>handleBoOperationalReadRequest(req(p,"GET",headers),e,p.split("?")[0].slice(8));
 const a=await get(list+q);assert.equal(a.status,200);assert.deepEqual((await a.json()).data,[row]);
 assert.deepEqual(calls.filter(c=>c.path.startsWith("workforce/")),[{method:"GET",path:list.slice(8),resource:{centerId:center}}]);
 calls.length=0;const b=await get(comp+q);assert.equal(b.status,200);assert.deepEqual((await b.json()).data,[salary]);assert.deepEqual(calls.filter(c=>c.path.startsWith("workforce/")).map(c=>c.path),[comp.slice(8),list.slice(8)]);
 calls.length=0;assert.equal((await get(comp+q.replace(center,other))).status,403);assert.equal(calls.some(c=>c.path===comp.slice(8)),false);
 calls.length=0;grant=["team.bo.access","staff.record.view"];assert.equal((await get(comp+q)).status,403);assert.equal(calls.some(c=>c.path===comp.slice(8)),false);
 grant=["team.bo.access","staff.record.view","staff.record.private.view"];revoke=true;read=false;assert.equal((await get(comp+q)).status,403);revoke=false;
 rows=[{...row,id:other}];assert.equal((await get(comp+q)).status,403);rows=[row];
 for(const invalid of [[{...salary,staffMemberId:other}],[{...salary,bankAccountNumber:"NEVER_ECHO_EXTRA"}],[salary,salary],[{...salary,version:0}]]){
  rates=invalid;const r=await get(comp+q);assert.equal(r.status,502);assert.doesNotMatch(await r.text(),/NEVER_ECHO_EXTRA/);
 }
 rates=[salary];calls.length=0;assert.equal((await get(comp+q,marker,{...env,BO_PRODUCTION_NATIVE_BE:"disabled"})).status,404);assert.equal(calls.some(c=>c.path===comp.slice(8)),false);
 calls.length=0;assert.equal((await get(comp+q,{})).status,200);assert.deepEqual(calls.map(c=>c.path),[comp.slice(8)]);
});
test("PAP-2706 production Staff session is actor-bound, scoped, and never mounts private dossier ports",async()=>{
 const calls:string[]=[];let late=false,read=false;
 const fetcher:typeof fetch=async(input,init)=>{const u=new URL(String(input));calls.push(u.pathname+u.search);
  if(u.pathname==="/api/bo/context")return Response.json({data:{surface:"BO",entitled:true,userId:actor,permissionKeys:["team.bo.access","staff.record.view",...(late&&read?[]:["staff.record.private.view"])]}});
  if(u.pathname==="/api/bo/centers")return Response.json({data:[{id:center,displayName:"Synthetic"}]});
  assert.equal(new Headers(init?.headers).get(M11_STAFF_MARKER),M11_STAFF_VERSION);
  assert.equal(u.search,q);read=true;return Response.json({data:u.pathname===list?[row]:[salary]});
 };
 const s=boProductionStaffSession(origin,fetcher,{id:center,source:"centers"},actor),signal=new AbortController().signal;
 await assert.rejects(s.transport(list+q));assert.equal(calls.length,0);
 assert.equal((await readNativeStaffDirectory({session:s,actorId:actor,centerId:center,signal,productionRead:true}))[0]?.id,staff);
 assert.equal(calls.includes(comp+q),false);
 assert.deepEqual(await readM11StaffCompensation({session:s,actorId:actor,centerId:center,staffMemberId:staff,signal}),[salary]);
 const before=calls.length;
 for(const p of [list,comp,list+q.replace(center,other),list+"/"+staff+"/current-profile"+q,list+"/"+staff+"/private/registration-link"+q])await assert.rejects(s.transport(p));
 assert.equal(calls.length,before);
 read=false;late=true;await assert.rejects(readM11StaffCompensation({session:s,actorId:actor,centerId:center,staffMemberId:staff,signal}));s.dispose();
 const stage=surfaceSession("BO","https://bo.staging.pinohouse.art",fetcher,{id:center,source:"centers"});
 await assert.rejects(readNativeStaffDirectory({session:stage,actorId:actor,centerId:center,signal,productionRead:true}));stage.dispose();
});
test("PAP-2706 existing Staff native TDD, locked noncompatible dossier, scoped reveal only",()=>{
 const read=(p:string)=>readFileSync(p,"utf8");
 const p=read("app/bo/workforce/staffs/page.tsx"),entry=read("app/bo/workforce/staffs/StaffDirectoryLiveEntry.tsx"),detail=read("app/bo/components/registration/BoFullDetail.tsx");
 assert.match(p,/await authorizeM11BoOperations/);assert.match(p,/<StaffDirectoryLiveEntry[^>]*productionRead\/>/);
 assert.match(entry,/productionRead\?<section/);assert.match(entry,/registration=\{productionRead\?<p role="status"/);
 assert.match(entry,/boProductionStaffSession/);assert.match(entry,/readM11StaffCompensation/);
 assert.match(detail,/load=\{staffReviewOnly \? async \(\) => \[\] : staffIncomeLoad\}/);
});
