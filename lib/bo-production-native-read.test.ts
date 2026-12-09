import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boProductionNativeReadsEnabled as enabled, boProductionNativeReadPath as path, assertBoProductionNativeReadScope as assertScope, boProductionNativeReadEntryDenial as entryDenial } from "./bo-production-native-read";
import { decideHostBoundary } from "./host-boundary";
const host="bo.pinohouse.art", env={APP_ENV:"production",BO_PRODUCTION_NATIVE_READS:"workforce-read-v1"};
test("PAP-1598 production native reads require explicit exact production-only opt-in",()=>{
  assert.equal(enabled(env,host),true);
  assert.equal(enabled({...env,BO_UI_ONLY:"disabled"},host),true);
  for(const h of ["bo.staging.pinohouse.art","ho.pinohouse.art","tos.pinohouse.art","bo.pinohouse.art:443","bo.pinohouse.art.","BO.PINOHOUSE.ART","localhost","bo.pinohouse.art.evil.test"])assert.equal(enabled(env,h),false,h);
  for(const APP_ENV of [undefined,"staging","development","Production"])assert.equal(enabled({...env,APP_ENV},host),false);
  for(const BO_PRODUCTION_NATIVE_READS of [undefined,"disabled","enabled","1","workforce-read-v2"])assert.equal(enabled({...env,BO_PRODUCTION_NATIVE_READS},host),false);
  assert.equal(enabled({...env,BO_UI_ONLY:"enabled"},host),false);
});
test("only exact two existing read routes; no aliases, create routes, payroll or review fixtures",()=>{
  for(const k of ["workforce-availability","workforce-assignments"]){
    assert.equal(path("/bo/"+k,k),true);
    assert.equal(path("/bo/"+k),true);
    assert.deepEqual(decideHostBoundary(host,"/bo/"+k,"GET"),{action:"next"});
    assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art","/bo/"+k,"GET"),{action:"next"});
  }
  for(const p of ["/bo","/bo/workforce-shift-plans","/bo/payroll-periods","/bo/workforce-availability/","/bo/workforce-assignments/123","/bo/workforce-availability?fixture=1","/bo/workforce/staffs","/bo/parents","/ho/centers","/tos"])assert.equal(path(p),false,p);
  assert.equal(path("/bo/workforce-availability","workforce-assignments"),false);
});
test("explicit selected Core-authorized Center and exact module required for every read",()=>{
  const k="workforce-availability", a="authorized-a", b="authorized-b";
  assert.doesNotThrow(()=>assertScope(k,k,a,[a,b],a));
  for(const args of [[k,"workforce-assignments",a,[a,b],a],[k,k,a,[b],a],[k,k,a,[a],b],[k,k,a,[a],undefined],[k,k,"",[],undefined],["workforce-shift-plans","workforce-shift-plans",a,[a],a]] as const)
    assert.throws(()=>assertScope(args[0], args[1], args[2], args[3], args[4]),/BO_NATIVE_READ_SCOPE_DENIED/);
});
test("presentation wiring never switches on the staging user or a new business writer",()=>{
  const read=(p:string)=>readFileSync(p,"utf8");
  const layout=read("app/bo/layout.tsx"),runtime=read("app/bo/components/registration/BoRuntimeBoundary.tsx"),shell=read("app/bo/shell/BoApplicationShell.tsx"),route=read("app/bo/architecture/BoWorkforceRoute.tsx");
  assert.match(layout,/productionNativeReads = boProductionNativeReadsEnabled\(env, requestHeaders\.get\("host"\) \|\| ""\)/);
  assert.match(runtime,/RuntimeContext.Provider value=\{staging \? currentUser : null\}/);
  assert.match(runtime,/ProductionNativeReadContext.Provider value=\{!staging && productionNativeReads \? currentUser : null\}/);
  assert.match(runtime,/boProductionNativeReadPath\(pathname, moduleKey\)/);
  assert.match(shell,/productionNativeRead=\{productionNativeReads && boProductionNativeReadPath\(pathname\)\}/);
  const nativeSource=read("app/bo/architecture/bo-production-native-read-source.ts");
  assert.match(route,/createBoProductionNativeReadSource\(moduleKey, selected, authorizedIds\)/);
  assert.match(nativeSource,/readOnly: true/);
  assert.match(nativeSource,/allowStudentCreate: false/);
  assert.match(nativeSource,/assertBoProductionNativeReadScope\(moduleKey, key, selected, authorizedIds, requestedOptions.centerId\)/);
  assert.match(route,/return <BoModuleFactory moduleKey=\{moduleKey\} adapter=\{adapter\} \/>/);
  assert.doesNotMatch(read("wrangler.jsonc"),/BO_PRODUCTION_NATIVE_READS/);
});

test("PAP-2606 exact opted-in anonymous pilot pages redirect before rendering",()=>{
  for(const page of ["/bo/workforce-availability","/bo/workforce-assignments"]){
    for(const method of ["GET","HEAD"]){
      for(const cookie of [undefined,"pino_staff_password_session=","pino_support_session=synthetic","other=synthetic","pino_staff_password_session=; pino_staff_password_session=synthetic"]){
        for(const explicitHost of [false,true]){
          const headers=new Headers();
          if(cookie!==undefined) headers.set("cookie",cookie);
          if(explicitHost) headers.set("host",host);
          const response=entryDenial(new Request("https://"+host+page+"?centerId=synthetic",{method,headers}),env);
          assert.ok(response);
          assert.equal(response.status,307);
          assert.equal(response.headers.get("location"),"https://bo.pinohouse.art/staff-login");
          assert.equal(response.headers.get("cache-control"),"no-store");
        }
      }
    }
    const mismatch=entryDenial(new Request("https://"+host+page,{headers:{host:"tos.pinohouse.art"}}),env);
    assert.equal(mismatch?.status,404);
    assert.equal(mismatch?.headers.get("cache-control"),"no-store");
  }
});
test("PAP-2606 entry guard never grants cookie authentication or changes other routes/flags/verbs",()=>{
  const pilot="/bo/workforce-availability";
  for(const cookie of ["pino_staff_password_session=untrusted","other=synthetic; pino_staff_password_session=untrusted"]){
    assert.equal(entryDenial(new Request("https://"+host+pilot,{headers:{host,cookie}}),env),undefined);
  }
  for(const url of ["https://bo.staging.pinohouse.art"+pilot,"https://tos.pinohouse.art"+pilot,"https://ho.pinohouse.art"+pilot,"http://"+host+pilot,"https://"+host+"/bo/workforce-shift-plans","https://"+host+"/api/bo/context","https://"+host+pilot+"/"]){
    assert.equal(entryDenial(new Request(url),env),undefined,url);
  }
  for(const config of [{...env,APP_ENV:"staging"},{...env,BO_PRODUCTION_NATIVE_READS:"disabled"},{...env,BO_UI_ONLY:"enabled"},{}]){
    assert.equal(entryDenial(new Request("https://"+host+pilot),config),undefined);
  }
  assert.equal(entryDenial(new Request("https://"+host+pilot,{method:"POST"}),env),undefined);
});
