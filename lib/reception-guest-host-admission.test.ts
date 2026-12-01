import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {admitGuestHouseRuntime,createActorPinnedGuestRuntime} from "./reception-guest-runtime";
import type {GuestHouseJournal} from "./reception-guest-journal";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const actor=id(1),center=id(2),host="tos.staging.pinohouse.art";
const j:GuestHouseJournal={read:async()=>null,reserve:async()=>{},complete:async()=>{}};
test("mount requires exact host, actual session actor and Core Center read; no mutation",async()=>{
 const calls:string[]=[];
 const request:typeof fetch=async(url,options)=>{
  const path=String(url);calls.push(path);
  assert.ok(!options?.method||options.method==="GET");
  if(path.endsWith("/session"))return Response.json({data:{actorId:actor}});
  assert.ok(path.endsWith("/recent?centerId="+center));
  assert.equal(new Headers(options?.headers).get("x-pino-expected-actor"),actor);
  return Response.json({data:[]});
 };
 const make=(a:string)=>createActorPinnedGuestRuntime(a,j,request);
 for(const name of ["tos.pinohouse.art","bo.staging.pinohouse.art","pino-team-os-staging.minhtri-van42.workers.dev","localhost"])assert.equal(await admitGuestHouseRuntime(name,actor,center,AbortSignal.timeout(1000),request,make),null);
 assert.equal(calls.length,0);
 assert.equal(await admitGuestHouseRuntime(host,actor,"invalid",AbortSignal.timeout(1000),request,make),null);
 assert.equal(await admitGuestHouseRuntime(host,id(9),center,AbortSignal.timeout(1000),request,make),null);
 assert.equal(calls.length,1);
 assert.equal((await admitGuestHouseRuntime(host,actor,center,AbortSignal.timeout(1000),request,make))?.actorId,actor);
 assert.equal(calls.filter(p=>p.includes("/recent?")).length,1);
});
test("missing provider activation, denied Core Center, actor change and cancellation keep Guest unmounted",async()=>{
 for(const failure of [404,403,503]){
  const r:typeof fetch=async(url)=>String(url).endsWith("/session")?Response.json({data:{actorId:actor}}):Response.json({error:{code:"DENIED"}},{status:failure});
  assert.equal(await admitGuestHouseRuntime(host,actor,center,AbortSignal.timeout(1000),r,a=>createActorPinnedGuestRuntime(a,j,r)),null);
 }
 const off:typeof fetch=async()=>Response.json({},{status:404});
 assert.equal(await admitGuestHouseRuntime(host,actor,center,AbortSignal.timeout(1000),off,a=>createActorPinnedGuestRuntime(a,j,off)),null);
 let reads=0;
 const changed:typeof fetch=async(url)=>String(url).endsWith("/session")?Response.json({data:{actorId:++reads<3?actor:id(9)}}):Response.json({data:[]});
 assert.equal(await admitGuestHouseRuntime(host,actor,center,AbortSignal.timeout(1000),changed,a=>createActorPinnedGuestRuntime(a,j,changed)),null);
 const c=new AbortController();c.abort();
 assert.equal(await admitGuestHouseRuntime(host,actor,center,c.signal,changed,a=>createActorPinnedGuestRuntime(a,j,changed)),null);
});
test("existing Staff Reception branch supplies actual actor, no new launcher or founder writer",()=>{
 const host=readFileSync("app/components/tos-vnext/TosVNextReception.tsx","utf8");
 const parent=readFileSync("app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx","utf8");
 const panel=readFileSync("app/components/tos-vnext/ReceptionHouseCheckIn.tsx","utf8");
 assert.match(parent,/<TosVNextReception centerId=\{centerId\} guestActorId=\{ctx\?\.userId\}/);
 assert.match(host,/admitGuestHouseRuntime\(window.location.hostname,guestActorId,centerId,c.signal\)/);
 assert.match(host,/guestAdmission\?\.scope===guestAdmissionScope/);
 assert.match(host,/guestHouse=\{admittedGuestHouse\}/);
 assert.match(panel,/selectedGuestScope=JSON.stringify\(\[guestActor,centerId\]\)/);
 assert.match(panel,/selectedGuestState\?\.scope===selectedGuestScope/);
 assert.match(panel,/selected && wishVisit && <TosWishRuntime/);
 assert.match(panel,/Pself\/TV chưa khả dụng/);
});
