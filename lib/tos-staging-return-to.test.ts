import test from "node:test";
import assert from "node:assert/strict";
import {safeTosStagingReturnTo as safe,tosStagingReturnFromSearch as fromSearch,tosStagingAuthPath as auth,tosStagingAuthContinuation as continuation} from "./tos-staging-return-to";
const center="01a208c1-8909-7aee-891b-109558e986f9";
test("PAP-2450 exact Home and Ca Lam paths preserve bounded Center through auth",()=>{
 for(const path of ["/tos","/tos/shift/today","/tos/shift/schedule","/tos/shift/history","/tos/shift/income"]){
  const href=path+"?centerId="+center;
  assert.equal(safe(href),href);
  const login=auth("/staff-login",href);
  const search=new URL(login,"https://tos.staging.pinohouse.art").search;
  assert.equal(fromSearch(search),href);
  const change=continuation("/staff-password/change",search);
  assert.equal(fromSearch(new URL(change,"https://tos.staging.pinohouse.art").search),href);
 }
 assert.equal(safe("/tos/shift"),"/tos/shift/today");
});
test("PAP-2450 rejects open redirects, path normalization, unknown routes and fixture queries",()=>{
 for(const bad of ["https://evil.example/tos","//evil.example/tos","/tos\\shift","/tos/../tos","/tos/%73hift","/tos/shift/today/","/tos/shift/unknown","/tos-v4","/tos/classroom/record","/tos?cameraReview=1","/tos?centerId=bad","/tos?centerId="+center+"&centerId="+center,"/tos#x","/tos?returnTo=/tos","/tos\n"]){
  assert.equal(safe(bad),null,bad);
  assert.equal(auth("/staff-login",bad),"/staff-login");
 }
 assert.equal(fromSearch("?returnTo=%2Ftos&returnTo=%2Ftos"),null);
});

// PAP-2821: direct-link login preserves only exact authorized navigation hints.
test("Academy return-to round trips exact codes and Center through login/password change",()=>{
 for(const p of ["/tos/training/academy","/tos/training/academy/fnd-01","/tos/training/academy/fnd-03","/tos/training/academy/fnd-04"]){const x=p+"?centerId="+center;assert.equal(safe(x),x);const url=new URL(auth("/staff-login",x),"https://tos.staging.pinohouse.art");assert.equal(fromSearch(url.search),x);assert.equal(safe(p),null);assert.equal(safe(x+"&preview=1"),null);assert.equal(safe(x+"&centerId="+center),null)}
 assert.equal(safe("/tos/training/academy/fnd-99?centerId="+center),null);assert.equal(safe("/tos/training/academy/FND-01?centerId="+center),null);assert.equal(safe("/tos/training/academy/fnd-01?centerId=bad"),null);
});
