import assert from "node:assert/strict";
import test from "node:test";
import {resolveTosVNextHomeShiftEntry as resolve,isTosVNextCenterAuthorized as allowed,tosVNextScopedHref as href,tosShiftCanonicalPath} from "./tos-vnext-canonical-entry";
const center="01a208c1-8909-7aee-891b-109558e986f9";
test("PAP-2450 Home and Ca Lam direct entries resolve actual tab state",()=>{
 assert.deepEqual(resolve("/tos",{}),{route:{path:"/tos",app:"home",tab:null},centerId:null});
 for(const [slug,tab] of [["today","today"],["schedule","calendar"],["history","hours"],["income","pay"]]){
  const path="/tos/shift/"+slug;
  assert.equal(resolve(path,{centerId:center})?.route.tab,tab);
  assert.equal(tosShiftCanonicalPath(tab),path);
 }
 assert.equal(resolve("/tos/shift",{})?.route.path,"/tos/shift/today");
 assert.equal(tosShiftCanonicalPath("other"),null);
});
test("PAP-2450 rejects unfinished routes, query-only preview, duplicates and malformed scope",()=>{
 for(const path of ["/tos/reception/arrivals","/tos/station/tv","/tos/classroom/record","/tos/shift/today/","/tos/shift/%74oday"])assert.equal(resolve(path,{}),null,path);
 for(const query of [{cameraReview:"1"},{centerId:[center,center]},{centerId:"foreign"},{centerId:center,from:"extra-time"},{returnTo:"//evil.example"}])assert.equal(resolve("/tos/shift/today",query),null);
});
test("PAP-2450 URL scope is exact and requires existing authorized Center membership",()=>{
 assert.equal(allowed(center,[{id:center}]),true);
 assert.equal(allowed(center,[{id:"other"}]),false);
 assert.equal(allowed(center,null),false);
 assert.equal(allowed(null,[]),true);
 assert.equal(href("/tos/shift/history",center),"/tos/shift/history?centerId="+center);
 assert.equal(href("/tos",null),"/tos");
 assert.throws(()=>href("/tos/shift/today","//evil.example"));
});

// PAP-2821: bounded extension of the existing canonical Training route.
test("Academy catalogue and approved module routes require explicit Center and preserve Training tab identities",()=>{
 for(const path of ["/tos/training/academy","/tos/training/academy/fnd-01","/tos/training/academy/fnd-03","/tos/training/academy/fnd-04"]){assert.equal(resolve(path,{centerId:center})?.route.app,"training");assert.equal(resolve(path,{centerId:center})?.route.tab,"progress");assert.equal(href(path as Parameters<typeof href>[0],center),path+"?centerId="+center);assert.equal(resolve(path,{}),null);assert.throws(()=>href(path as Parameters<typeof href>[0],null));assert.equal(resolve(path,{centerId:center,preview:"1"}),null)}
 assert.equal(resolve("/tos/training",{})?.route.path,"/tos/training/progress");assert.equal(resolve("/tos/training/certificates",{centerId:center})?.route.tab,"certificates");
 for(const path of ["/tos/training/academy/fnd-02","/tos/training/academy/FND-01","/tos/training/academy/fnd-01/","/tos/training/academy/%66nd-01","/tos/training/academy/fnd-01/result"])assert.equal(resolve(path,{centerId:center}),null,path);
});
