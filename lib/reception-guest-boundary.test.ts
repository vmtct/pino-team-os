import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {receptionGuestBoundary} from "./reception-guest-boundary";
const prefix="pinoria/house/guests";
const center="00000000-0000-7000-8000-000000000001";
const q=(value="")=>new URLSearchParams(value);
const scoped="centerId="+center;
test("Guest search and recent preserve exact query grammar before normalization",()=>{
 assert.equal(receptionGuestBoundary("GET",prefix+"/search",q(scoped+"&query=An&limit=30")),null);
 assert.equal(receptionGuestBoundary("GET",prefix+"/search",q(scoped+"&query=An")),null);
 assert.equal(receptionGuestBoundary("GET",prefix+"/recent",q(scoped)),null);
 for(const raw of [scoped+"&query=An&centerId="+center,scoped+"&query=An&query=An",scoped+"&query=An&limit=30&limit=30",scoped+"&query=An&t=1",scoped+"&query=An&actorId=x",scoped,scoped+"&query=A",scoped+"&query="+("a".repeat(121)),scoped+"&query=An&limit=0",scoped+"&query=An&limit=51",scoped+"&query=An&limit=01",scoped+"&query=An&limit=1e1",scoped.replace(center,"bad")+"&query=An"]){
  assert.equal(receptionGuestBoundary("GET",prefix+"/search",q(raw)),400,raw);
 }
 for(const raw of ["",scoped+"&centerId="+center,scoped+"&query=An",scoped+"&limit=3"])assert.equal(receptionGuestBoundary("GET",prefix+"/recent",q(raw)),400);
});
test("Guest mutations only POST without query overrides; unknown routes fail closed",()=>{
 for(const action of ["check-in","check-out"]){
  assert.equal(receptionGuestBoundary("POST",prefix+"/"+action,q()),null);
  assert.equal(receptionGuestBoundary("POST",prefix+"/"+action,q(scoped)),400);
  assert.equal(receptionGuestBoundary("POST",prefix+"/"+action,q("t=1")),400);
  for(const method of ["GET","PUT","PATCH","DELETE"])assert.equal(receptionGuestBoundary(method,prefix+"/"+action,q()),405);
 }
 for(const action of ["search","recent"])assert.equal(receptionGuestBoundary("POST",prefix+"/"+action,q(scoped)),405);
 for(const path of [prefix,prefix+"/",prefix+"/other",prefix+"/search/more"])assert.equal(receptionGuestBoundary("GET",path,q(scoped)),400);
});
test("unrelated Student and learning routes are not altered",()=>{
 for(const path of ["pinoria/house/search","pinoria/house/pickup-options","pinoria/house/verified-check-out","pinoria/house/check-in","learning/mission-assignments",prefix+"-other"])assert.equal(receptionGuestBoundary("GET",path,q(scoped+"&t=1")),null);
});
test("authenticated facade invokes Guest boundary before generic normalization, preserves Core and TOS credential",()=>{
 const route=readFileSync(new URL("../app/api/tos-learning/[...path]/route.ts",import.meta.url),"utf8");
 const call=route.indexOf("receptionGuestBoundary(request.method,normalizedPath,url.searchParams)");
 assert.ok(call>=0&&call<route.indexOf("for (const [key, value] of url.searchParams)"));
 assert.ok(route.includes("await teamCredential(request, env, \"TOS\")"));
 assert.ok(route.includes("await callTosLearningCoreWithCredential("));
 assert.ok(route.includes("receptionHandoverBoundary(request.method,normalizedPath,url.searchParams)"));
});
