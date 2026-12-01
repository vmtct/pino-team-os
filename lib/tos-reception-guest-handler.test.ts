import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {handleTosReceptionGuest,isReceptionGuestPath} from "./tos-reception-guest-handler";
import {createActorPinnedGuestRuntime,readReceptionGuestActor} from "./reception-guest-runtime";
import type {GuestHouseJournal} from "./reception-guest-journal";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const actor=id(1),center=id(2),person=id(3),guest=id(4),prefix="pinoria/house/guests",root="https://tos.staging.pinohouse.art/api/tos-learning/"+prefix+"/";
const payload={centerId:center,personId:person,guestId:guest,expectedGuestVersion:1,expectedPersonVersion:2};
const entry={...payload,action:"CHECK_IN" as const};
function fixture(staff:string|null=id(5)){
 const calls:unknown[]=[];
 const env={APP_ENV:"staging",TOS_GUEST_HOUSE_MODE:"GUEST_V1",PINO_STAFF_PASSWORD_CORE:{status:async(token:string)=>{assert.equal(token,"synthetic");return {userId:actor,staffMemberId:staff,email:"qa@example.invalid",passwordChangeRequired:false};}},PINO_TOS_LEARNING_CORE:{executeWithStaffPassword:async(request:unknown,token:string)=>{calls.push({request,token});return {status:200,body:{data:[]},requestId:"qa"};}}};
 return {env,calls};
}
function req(action:string,method="GET",body?:unknown,extra:Record<string,string>={},cookie="pino_staff_password_session=synthetic",url=root+action){
 return new Request(url,{method,headers:{host:new URL(url).host,cookie,"x-pino-expected-actor":actor,...(body===undefined?{}:{"content-type":"application/json","idempotency-key":"same-key"}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});
}
const go=(r:Request,env:Parameters<typeof handleTosReceptionGuest>[1])=>handleTosReceptionGuest(r,env,new URL(r.url).pathname.slice("/api/tos-learning/".length));
test("same authenticated credential forwards scoped exact requests; session exposes only actor",async()=>{
 const {env,calls}=fixture(null);
 const session=await go(req("session"),env);assert.deepEqual(await session.json(),{data:{actorId:actor}});
 const read=await go(req("search?centerId="+center+"&query=An&limit=30"),env);assert.equal(read.status,200);assert.match(read.headers.get("cache-control")??"",/no-store/);
 assert.equal((await go(req("check-in","POST",payload),env)).status,200);
 assert.deepEqual(calls,[{request:{method:"GET",path:"/"+prefix+"/search",body:{centerId:center,query:"An",limit:30}},token:"synthetic"},{request:{method:"POST",path:"/"+prefix+"/check-in",body:payload,idempotencyKey:"same-key"},token:"synthetic"}]);
});
test("default-off, wrong environment/host/actor, support and malformed request never reach Core",async()=>{
 const {env,calls}=fixture();
 for(const mode of [undefined,"HOLD","BRIDGE"]){
  const changed={...env,TOS_GUEST_HOUSE_MODE:mode};
  assert.equal((await go(req("session"),changed)).status,404);
 }
 for(const app of ["production","development"])assert.equal((await go(req("session"),{...env,APP_ENV:app})).status,404);
 assert.equal((await go(req("session","GET",undefined,{},undefined,root.replace("tos.staging","bo.staging")+"session"),env)).status,404);
 assert.equal((await go(req("check-in","POST",payload,{"x-pino-expected-actor":id(9)}),env)).status,403);
 assert.equal((await go(req("check-in","POST",payload,{},"pino_support_session=synthetic"),env)).status,403);
 assert.equal((await go(req("session","GET",undefined,{},""),env)).status,401);
 assert.equal((await go(req("session"),{...env,PINO_STAFF_PASSWORD_CORE:{status:async()=>{throw Error("expired");}}})).status,401);
 assert.equal((await go(req("recent?centerId="+center+"&centerId="+center),env)).status,400);
 assert.equal((await go(req("check-in","POST",{...payload,actorId:actor}),env)).status,400);
 assert.equal((await go(req("check-in","POST",{...payload,extra:"x".repeat(9000)}),env)).status,413);
 assert.equal((await go(req("check-in","GET"),env)).status,405);
 assert.equal((await go(req("session?centerId="+center),env)).status,400);
 assert.equal(calls.length,0);
 assert.equal(isReceptionGuestPath("/"+prefix+"/search/"),true);
 assert.equal(isReceptionGuestPath("pinoria/house/search"),false);
});
test("browser port pins actor on each request and refuses a changed session or unverified result",async()=>{
 const j:GuestHouseJournal={read:async()=>null,reserve:async()=>{},complete:async()=>{}};
 let current=actor,changeAfterWrite=false;const calls:string[]=[];
 const f:typeof fetch=async(url,options)=>{
  const p=String(url);
  if(p.endsWith("/session"))return Response.json({data:{actorId:current}});
  assert.equal(new Headers(options?.headers).get("x-pino-expected-actor"),actor);
  assert.equal(options?.credentials,"same-origin");calls.push(p);
  if(changeAfterWrite)current=id(9);
  return Response.json({data:{centerId:center,personId:person,guestId:guest,visitId:id(7),auditEventId:id(8),action:"CHECK_IN",version:1,occurredAt:"2026-12-01T00:00:00.000Z",replayed:false}});
 };
 assert.equal(await readReceptionGuestActor(AbortSignal.timeout(1000),f),actor);
 const port=createActorPinnedGuestRuntime(actor,j,f);
 assert.equal(await port.verifyActor(),true);
 assert.equal((await port.api.transition(entry,"same-key")).version,1);
 current=id(9);await assert.rejects(port.api.transition(entry,"same-key"),/ACTOR_CHANGED/);assert.equal(calls.length,1);
 current=actor;changeAfterWrite=true;await assert.rejects(port.api.transition(entry,"same-key"),/ACTOR_CHANGED/);assert.equal(calls.length,2);
 await assert.rejects(readReceptionGuestActor(AbortSignal.timeout(1000),async()=>Response.json({data:{actorId:actor,email:"x"}})),/UNVERIFIED/);
});
test("generic authenticated facade routes exact Guest namespace before normalization and leaves Student dispatch",()=>{
 const src=readFileSync("app/api/tos-learning/[...path]/route.ts","utf8");
 assert.ok(src.indexOf("if(isReceptionGuestPath(normalizedPath))")<src.indexOf("for (const [key, value] of url.searchParams)"));
 assert.match(src,/return handleTosReceptionGuest\(request,env,normalizedPath\)/);
 assert.match(src,/await teamCredential\(request, env, "TOS"\)/);
 assert.match(src,/receptionHandoverBoundary\(request.method,normalizedPath,url.searchParams\)/);
});
