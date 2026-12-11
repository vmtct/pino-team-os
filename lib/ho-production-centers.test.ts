import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HO_PRODUCTION_ORIGIN, hoProductionReturnFromSearch, hoProductionAuthContinuation } from "./ho-production-admission";
import { centerDefinition, centerProvider, centerQuery } from "../app/ho/centers/schema";
import { createHoTddAdapter } from "./workspace-adapters";
import { hoProductionCentersSession, surfaceSession } from "./workspace-adapters/session";
import { browserTddNavigation } from "./workspace-adapters/navigation";
import { TddRegistry } from "./workspace-schema";
import { BoApiError } from "./bo-api-error";
const signal=()=>new AbortController().signal;
const id="019d2000-0002-7000-8000-000000000001";
const center={id,key:"SYNTHETIC",displayName:"Synthetic Center",timeZone:"Asia/Ho_Chi_Minh",status:"ACTIVE"};
const denied=(e:unknown)=>e instanceof BoApiError&&[403,404].includes(e.status);
function fixture(){
  const calls:string[]=[];let grants=["team.bo.access","bo.operations.view"];let principal="fixture-founder";
  const fetcher:typeof fetch=async(input,init)=>{const url=new URL(String(input));calls.push(url.pathname);assert.equal(url.origin,HO_PRODUCTION_ORIGIN);assert.equal(init?.method,"GET");assert.equal(url.search,"");
    assert.ok(["/api/bo/context","/api/bo/centers"].includes(url.pathname));
    return Response.json({data:url.pathname.endsWith("/context")?{surface:"BO",entitled:true,userId:principal,permissionKeys:grants}:[center]});
  };
  const options={registry:new TddRegistry(),definition:centerDefinition,provider:centerProvider,origin:HO_PRODUCTION_ORIGIN,fetcher,productionCenters:true};
  return {calls,fetcher,options,setGrants:(v:string[])=>{grants=v;},setPrincipal:(v:string)=>{principal=v;}};
}
test("PAP-1017 Production HO reuses authenticated canonical read-only Centers TDD",async()=>{
  const f=fixture(),adapter=await createHoTddAdapter(f.options,signal());
  try{const result=await adapter.list(centerQuery,signal());assert.equal(result.rows[0]?.id,id);assert.equal(result.rows[0]?.name,center.displayName);assert.equal((await adapter.detail(id,signal()))?.row.id,id);assert.equal(adapter.mutation,undefined);assert.equal(adapter.capabilities.edit,false);assert.equal(adapter.capabilities.create,false);
    f.setGrants(["team.bo.access"]);await assert.rejects(adapter.list(centerQuery,signal()),denied);
  }finally{adapter.dispose();}
  assert.ok(f.calls.every(p=>["/api/bo/context","/api/bo/centers"].includes(p)));
});
test("PAP-1017 Production HO transport and adapter refuse unadmitted module, query, write and cross-origin routes",async()=>{
  const f=fixture();
  assert.throws(()=>surfaceSession("HO",HO_PRODUCTION_ORIGIN,f.fetcher),denied);
  await assert.rejects(createHoTddAdapter({...f.options,productionCenters:false},signal()),denied);
  assert.throws(()=>hoProductionCentersSession("https://ho.staging.pinohouse.art",f.fetcher),denied);
  const session=hoProductionCentersSession(HO_PRODUCTION_ORIGIN,f.fetcher);
  try{for(const path of ["/api/bo/centers?limit=1","/api/bo/context?centerId=synthetic","/api/bo/workforce/staff-records","/api/ho/staff/directory","/api/ho/workforce/global-termweeks","https://bo.pinohouse.art/api/bo/context"])await assert.rejects(session.transport(path),denied);
    for(const method of ["POST","PATCH","DELETE","HEAD"])await assert.rejects(session.transport("/api/bo/centers",{method}),denied);
    await assert.rejects(session.transport("/api/bo/context",{headers:{authorization:"synthetic"}}),denied);
    assert.deepEqual(f.calls,[]);
  }finally{session.dispose();}
  await assert.rejects(createHoTddAdapter({...f.options,definition:{...centerDefinition,key:"staffs"}},signal()),denied);
  await assert.rejects(createHoTddAdapter({...f.options,definition:{...centerDefinition,capabilities:{...centerDefinition.capabilities,edit:"bo.operations.view"}}},signal()),denied);
  assert.deepEqual(f.calls,[]);
});
test("PAP-1017 browser navigation accepts exact Centers only, never an unrelated HO module",()=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,"location");
  try{Object.defineProperty(globalThis,"location",{value:new URL(HO_PRODUCTION_ORIGIN+"/ho/centers"),configurable:true});
    assert.doesNotThrow(()=>browserTddNavigation("HO","centers",centerQuery));
    assert.throws(()=>browserTddNavigation("HO","staffs",centerQuery),/route mismatch/);
    Object.defineProperty(globalThis,"location",{value:new URL(HO_PRODUCTION_ORIGIN+"/ho/staff"),configurable:true});
    assert.throws(()=>browserTddNavigation("HO","centers",centerQuery),/route mismatch/);
  }finally{if(prior)Object.defineProperty(globalThis,"location",prior);else Reflect.deleteProperty(globalThis,"location");}
});
test("PAP-1017 login continuation stays within exact Centers, and private UI suppresses unadmitted controls and probes",()=>{
  assert.equal(hoProductionReturnFromSearch("?returnTo=%2Fho%2Fcenters%3Frecord%3Dfixture"),"/ho/centers?record=fixture");
  for(const q of ["?returnTo=%2Fbo","?returnTo=%2F%2Fevil.example","?returnTo=%2Fho%2Fcenters&returnTo=%2Fho"])assert.equal(hoProductionReturnFromSearch(q),null);
  assert.equal(hoProductionAuthContinuation("/staff-login","?returnTo=%2Fho%2Fcenters"),"/staff-login?returnTo=%2Fho%2Fcenters");
  const centers=readFileSync("app/ho/centers/HoCenters.tsx","utf8"),workspace=readFileSync("app/ho/HoWorkspace.tsx","utf8");
  assert.match(centers,/productionCenters: productionReadOnly/);
  assert.match(centers,/detailOverview=\{productionReadOnly \? undefined :/);
  assert.match(workspace,/if\(productionReadOnly\)return;/);
  assert.match(workspace,/if\(productionReadOnly\)return \{\.\.\.source,modules:productionAccessReadOnly\?\{centers:source\.modules\.centers!,users:source\.modules\.users!,roles:source\.modules\.roles!,audits:source\.modules\.audits!\}:\{centers:source\.modules\.centers!\}\}/);
  assert.match(workspace,/!productionReadOnly && typeof context\?\.staffMemberId/);
});
