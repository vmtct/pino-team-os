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
test("PAP-944 canonical shift-lead requires explicit Center, never query preview",()=>{
 assert.equal(resolve("/tos/shift-lead",{}) ,null);
 assert.equal(resolve("/tos/shift-lead",{centerId:center})?.route.app,"shift-lead");
 assert.equal(resolve("/tos/shift-lead",{centerId:center,review:"1"}),null);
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
