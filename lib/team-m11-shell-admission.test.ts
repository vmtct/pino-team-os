import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {M11_BO_SHELL_MODULES,M11_BO_RENDER_PATH,M11_SHELL_FLAG,M11_TOS_SHELL_TABS,decideM11ShellRequest,validateM11ShellCenters,m11SelectCenter,m11ShellCenterQuery} from "./team-m11-shell-admission";
import {boStagingAdmittedRoutes} from "../app/bo/architecture/bo-staging-route-policy";
import {TOS_VNEXT_DEFAULT_PATH} from "./tos-vnext-pathnames";
import {authorizeM11BoShell} from "./team-m11-bo-shell-auth";
import {authorizeTosV4Production} from "./tos-v4-staging-gate";
import {handleHoProductionWorkerRequest} from "./ho-production-worker-routing";
import type {BoShellGateEnv} from "./bo-shell-gate";
import type {TosV4GateEnv} from "./tos-v4-staging-gate";
const env={APP_ENV:"production",TEAM_M11_SHELL_ONLY:M11_SHELL_FLAG,TOS_PRODUCTION_ADMISSION:"m11-shell-only-v1"};
const center="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002";
const centers=[{id:center,displayName:"Authorized Center",privateField:"do not expose"}];
const req=(path:string,host="bo.pinohouse.art",method="GET",extra:Record<string,string>={})=>new Request("https://"+host+path,{method,headers:{host,cookie:"pino_staff_password_session=synthetic-session",...extra}});
test("M11 shell route inventory exactly matches Stage policy plus Home; default off",()=>{
 assert.deepEqual(M11_BO_SHELL_MODULES.map(x=>x[0]).filter(p=>p!=="/bo").sort(),[...boStagingAdmittedRoutes].sort());
 for(const [path] of M11_BO_SHELL_MODULES){
  assert.deepEqual(decideM11ShellRequest(req(path),{}),{kind:"legacy"});
  assert.deepEqual(decideM11ShellRequest(req(path+"?centerId="+center),env),{kind:"bo",path,centerId:center});
  assert.equal(decideM11ShellRequest(req(path,"bo.staging.pinohouse.art"),env).kind,"legacy");
  assert.equal(decideM11ShellRequest(req(path,"bo.pinohouse.art","POST"),env).kind,"deny");
 }
 for(const p of ["/bo/content","/bo/system/policies","/bo/training/builder","/api/bo/centers","/api/bo/workforce/planning/shift-plan","/bo/workforce/staffs/extra"])assert.equal(decideM11ShellRequest(req(p),env).kind,"legacy");
});
test("M11 preserves the existing explicitly enabled BO read pilot; no new API admission",()=>{
 const pilot={...env,BO_PRODUCTION_NATIVE_READS:"workforce-read-v1"};
 for(const p of ["/bo/workforce-availability","/bo/workforce-assignments"])assert.equal(decideM11ShellRequest(req(p+"?centerId="+center),pilot).kind,"legacy");
 assert.equal(decideM11ShellRequest(req("/bo/parents"),pilot).kind,"bo");
 assert.equal(decideM11ShellRequest(req("/api/bo/workforce/planning/shift-plan","bo.pinohouse.art","POST"),pilot).kind,"legacy");
});
test("M11 TOS Home and all six exact app shells, no new operation or occurrence route",()=>{
 const host="tos.pinohouse.art";
 assert.deepEqual(decideM11ShellRequest(req("/tos",host),env),{kind:"tos",path:"/tos",centerId:null});
 for(const p of ["/","/dashboard"])assert.deepEqual(decideM11ShellRequest(req(p,host),env),{kind:"redirect",path:"/tos"});
 assert.equal(decideM11ShellRequest(req("/dashboard?centerId="+center,host),env).kind,"deny");
 for(const [app,p] of Object.entries(TOS_VNEXT_DEFAULT_PATH)){
  assert.deepEqual(decideM11ShellRequest(req(p+"?centerId="+center,host),env),{kind:"tos",path:p,centerId:center});
  assert.equal(decideM11ShellRequest(req(p+"?centerId="+center,host),{...env,TOS_PRODUCTION_ADMISSION:"disabled"}).kind,"legacy");
  for(const [tab] of M11_TOS_SHELL_TABS[app as keyof typeof M11_TOS_SHELL_TABS]){
   assert.equal(decideM11ShellRequest(req(tab+"?centerId="+center,host),env).kind,"tos");
   assert.equal(decideM11ShellRequest(req(tab,host,"PATCH"),env).kind,"deny");
  }
 }
 assert.equal(decideM11ShellRequest(req("/tos/station/tv",host),env).kind,"deny");
 assert.equal(decideM11ShellRequest(req("/api/tos/workforce/context",host),env).kind,"legacy");
 assert.equal(decideM11ShellRequest(req("/tos/classroom/"+center+"/2026-12-11/opening?centerId="+center,host),env).kind,"legacy");
});
test("M11 deny malformed target Host, query, aliases and action requests",()=>{
 for(const [path,host] of [["/bo/parents","bo.pinohouse.art"],["/tos/shift/today","tos.pinohouse.art"]]){
  for(const h of ["wrong.invalid",host+".",host+":443"])assert.equal(decideM11ShellRequest(req(path,host,"GET",{host:h}),env).kind,"deny");
  assert.equal(decideM11ShellRequest(new Request("https://wrong.invalid"+path,{headers:{host}}),env).kind,"deny");
  for(const q of ["?centerId=bad","?centerId="+center+"&centerId="+other,"?fixture=1","?returnTo=/bo","?_rsc=abc"])assert.equal(decideM11ShellRequest(req(path+q,host),env).kind,"deny");
  assert.equal(decideM11ShellRequest(req(path+"?_rsc=abc&centerId="+center,host,"GET",{rsc:"1"}),env).kind,host.startsWith("bo")?"bo":"tos");
  assert.equal(decideM11ShellRequest(req(path,host,"GET",{"next-action":"synthetic"}),env).kind,"deny");
  assert.equal(decideM11ShellRequest(req(path+"/",host),env).kind,"deny");
 }
 for(const p of [M11_BO_RENDER_PATH,M11_BO_RENDER_PATH+"/","/BO/M11-SHELL-RENDER","/bo%2fm11-shell-render"])assert.equal(decideM11ShellRequest(req(p),{}).kind,"deny");
});
test("M11 Center proof rejects empty, duplicate, malformed and forged scope; strips other fields",()=>{
 assert.deepEqual(validateM11ShellCenters(centers),[{id:center,displayName:"Authorized Center"}]);
 for(const raw of [[],[...centers,...centers],[{id:"bad",displayName:"X"}],[{id:center,displayName:""}],null])assert.equal(validateM11ShellCenters(raw),null);
 assert.equal(m11SelectCenter(centers,other),null);assert.equal(m11SelectCenter(centers,null)?.id,center);
});
function boFixture(context:Record<string,unknown>={},centerStatus=200,raw:unknown=centers){
 const calls:string[]=[];
 const e:BoShellGateEnv&typeof env={...env,PINO_BO_CORE:{async executeWithStaffPassword(r,t){
  assert.equal(t,"synthetic-session");assert.equal(r.method,"GET");calls.push(r.path);
  if(r.path==="context")return {status:200,requestId:"synthetic",body:{data:{surface:"BO",entitled:true,userId:"test",email:"test@example.invalid",staffMemberId:"staff",permissionKeys:[],...context}}};
  if(r.path==="centers")return {status:centerStatus,requestId:"synthetic",body:{data:raw}};
  throw Error("Unexpected domain operation");
 }}};
 return {e,calls};
}
test("M11 BO locked shell performs only native BO context and authorized Center GET",async()=>{
 const f=boFixture();
 const r=await authorizeM11BoShell(req("/bo/parents").headers,f.e,"/bo/parents",center);
 assert.deepEqual(r,{centers:[{id:center,displayName:"Authorized Center"}],selected:{id:center,displayName:"Authorized Center"}});
 assert.deepEqual(f.calls,["context","centers"]);
});
test("M11 BO shell rejects missing staff, wrong role, wrong Center and denied Center discovery",async()=>{
 for(const context of [{surface:"TOS"},{entitled:false},{staffMemberId:null}]){
  const f=boFixture(context);await assert.rejects(authorizeM11BoShell(req("/bo/parents").headers,f.e,"/bo/parents",center));assert.deepEqual(f.calls,["context"]);
 }
 for(const [status,raw,id] of [[403,centers,center],[200,centers,other],[200,[],center]] as const){
  const f=boFixture({},status,raw);await assert.rejects(authorizeM11BoShell(req("/bo/parents").headers,f.e,"/bo/parents",id));assert.deepEqual(f.calls,["context","centers"]);
 }
 const f=boFixture();await assert.rejects(authorizeM11BoShell(new Headers({host:"bo.pinohouse.art"}),f.e,"/bo/parents",center));assert.deepEqual(f.calls,[]);
});
test("M11 TOS shell admission keeps native password Staff/Center contract; no support/Founder",async()=>{
 const calls:string[]=[];
 const base={userId:"staff-user",staffMemberId:"staff",founderMode:false,centers};
 const make=(data:unknown):TosV4GateEnv=>({...env,PINO_WORKFORCE_CORE:{async executeWithStaffPassword(r,t){assert.equal(t,"synthetic-session");assert.deepEqual(r,{method:"GET",path:"/context"});calls.push(r.path);return {status:200,requestId:"synthetic",body:{data}};}}});
 const h=req("/tos","tos.pinohouse.art").headers;
 assert.deepEqual(await authorizeTosV4Production(h,make(base)),base);
 for(const data of [{...base,founderMode:true},{...base,staffMemberId:null},{...base,centers:[]}])await assert.rejects(authorizeTosV4Production(h,make(data)));
 const n=calls.length;await assert.rejects(authorizeTosV4Production(new Headers({host:"tos.pinohouse.art",cookie:"pino_support_session=support"}),make(base)));assert.equal(calls.length,n);
});
test("M11 Worker handles exact shell before asset fallback; direct internal renderer denied",async()=>{
 let apps=0,assets=0,legacy=0;
 const e={...env,ASSETS:{fetch:async()=>{assets++;return new Response("asset")}}};
 const app=async()=>{apps++;return new Response("app")};
 const old=async()=>{legacy++;return new Response("legacy")};
 for(const r of [req("/bo/parents"),req("/tos/shift/today","tos.pinohouse.art")])assert.equal(await (await handleHoProductionWorkerRequest(r,e,app,old)).text(),"app");
 assert.equal((await handleHoProductionWorkerRequest(req(M11_BO_RENDER_PATH),e,app,old)).status,404);
 assert.equal((await handleHoProductionWorkerRequest(req("/bo/parents","bo.pinohouse.art","POST"),e,app,old)).status,404);
 assert.equal((await handleHoProductionWorkerRequest(req("/"),e,app,old)).status,200);
 assert.deepEqual({apps,assets,legacy},{apps:2,assets:0,legacy:1});
});
test("M11 uses existing chrome and isolated locked route renderer, no domain integration branch",()=>{
 const tos=readFileSync("app/components/tos-vnext/TosM11Shell.tsx","utf8");
 assert.match(tos,/<TosVNextHome shellOnly/);assert.match(tos,/<TosVNextFrame/);assert.doesNotMatch(tos,/fetch\(|TosVNextIntegrationClient|workforceApi\./);
 const bo=readFileSync("app/bo/m11-shell-render/page.tsx","utf8");
 assert.match(bo,/authorizeM11BoShell/);assert.match(bo,/data-m11-shell-only/);assert.doesNotMatch(bo,/BoRuntimeEntry|fetch\(|BoOperationalView/);
 const mw=readFileSync("middleware.ts","utf8");
 assert.match(mw,/decideM11ShellRequest\(request,shellEnv\)/);assert.match(mw,/forwarded\.set\(M11_BO_ROUTE_HEADER,shell\.path\)/);assert.match(mw,/NextResponse\.rewrite\(target/);
 const home=readFileSync("app/components/tos-vnext/TosVNextHome.tsx","utf8");assert.match(home,/shellOnly\?"Nghiệp vụ chưa kích hoạt"/);
});
