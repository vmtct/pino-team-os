import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {readTosM11CanonicalTab as read,nextTosM11CanonicalTabHref as next} from "./tos-m11-canonical-tabs";
import {resolveTosVNextHomeShiftEntry,requiresExplicitTosCenter} from "./tos-vnext-canonical-entry";
const center="01a208c1-8909-7aee-891b-109558e986f9",foreign="01a208c1-8909-7aee-891b-109558e986f8",host="https://tos.staging.pinohouse.art";
const url=(path:string)=>new URL(path+"?centerId="+center,host);
test("PAP-2450 canonical tabs round-trip within each app and exact Center",()=>{
 const matrix={reception:["overview","arrivals","pinoria"],station:["overview","pinoria","students","devices","tv"],training:["progress","certificates"]} as const;
 for(const [app,tabs] of Object.entries(matrix)){for(const from of tabs){for(const to of tabs){
  const u=url("/tos/"+app+"/"+from);assert.equal(read(u,app as keyof typeof matrix,center),from);
  const target=next(u,app as keyof typeof matrix,center,to);assert.equal(target,"/tos/"+app+"/"+to+"?centerId="+center);
  assert.equal(read(new URL(target!,host),app as keyof typeof matrix,center),to);
 }}}
});
test("PAP-2450 tab URL bridge rejects wrong scope, host, credentials, malformed or extra query, fragment and app",()=>{
 const valid=url("/tos/reception/arrivals");
 for(const bad of [new URL(valid.href.replace(host,"https://tos.pinohouse.art")),new URL(valid.href.replace(host,"https://bo.staging.pinohouse.art")),new URL(valid.href.replace(host,"http://tos.staging.pinohouse.art")),new URL(valid.href.replace(host,"https://user@tos.staging.pinohouse.art")),new URL(valid.href+"#bad"),new URL(valid.href+"&centerId="+center),new URL(valid.href+"&other=1"),new URL(valid.href.replace(center,foreign)),url("/tos/reception/unknown"),url("/tos/station/tv")]){
  assert.equal(read(bad,"reception",center),null,bad.pathname);assert.equal(next(bad,"reception",center,"pinoria"),null);
 }
 assert.equal(read(valid,"reception",foreign),null);assert.equal(next(valid,"reception",center,"tv" as never),null);
});
test("PAP-2450 scoped Staff-only path contract preserves Founder browse and existing Home/Shift/Classroom entry",()=>{
 for(const path of ["/tos/reception/overview","/tos/station/tv","/tos/shift-lead","/tos/training/progress"]){const e=resolveTosVNextHomeShiftEntry(path,{centerId:center});assert.ok(e);assert.equal(requiresExplicitTosCenter(e.route),true);}
 for(const path of ["/tos","/tos/shift/today","/tos/classroom"]){const e=resolveTosVNextHomeShiftEntry(path,{});assert.ok(e);assert.equal(requiresExplicitTosCenter(e.route),false);}
 const page=readFileSync("app/tos/[[...segments]]/page.tsx","utf8");assert.match(page,/await authorizeTosV4Staging/);assert.match(page,/requiresExplicitTosCenter\(entry.route\)&&\(actor.founderMode===true/);
 const legacy=readFileSync("app/tos-v4/page.tsx","utf8");assert.match(legacy,/await authorizeTosV4Staging/);assert.match(legacy,/redirect\("\/tos"\)/);
 const shell=readFileSync("app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx","utf8");assert.match(shell,/canonicalEntry&&!ctx.founderMode/);assert.match(shell,/TOS_VNEXT_DEFAULT_PATH\[next\]/);
});
