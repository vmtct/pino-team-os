import test from "node:test";
import assert from "node:assert/strict";
import { handleHoProductionWorkerRequest, preserveProductionAssetFirst, type HoProductionWorkerEnv } from "./ho-production-worker-routing";
import {planActorHeader} from "../app/ho/billing/product-plans/product-plan-http-contract";

const host = "ho.pinohouse.art";
const enabled = { APP_ENV: "production", HO_PRODUCTION_ADMISSION: "enabled", HO_PRODUCTION_FOUNDER_USER_IDS: "synthetic-founder" };
const req = (path: string, method = "GET", hostname = host, headerHost = hostname, origin?: string) =>
  new Request("https://" + hostname + path, { method, headers: { host: headerHost, ...(origin ? { origin } : {}) } });
function fixture(vars: Omit<HoProductionWorkerEnv, "ASSETS"> = enabled) {
  const calls: string[] = [];
  const env: HoProductionWorkerEnv = { ...vars, ASSETS: { fetch: async () => {
    calls.push("assets");
    return new Response("fixture asset");
  } } };
  const run = (request: Request) => handleHoProductionWorkerRequest(request, env,
    async () => { calls.push("app"); return new Response("application"); },
    async () => { calls.push("legacy"); return new Response("legacy"); });
  return { calls, run };
}

test("PAP-1017 worker-first disabled, empty cohort and staging deny every HO asset and route", async () => {
  for (const vars of [
    { ...enabled, HO_PRODUCTION_ADMISSION: "disabled" },
    { ...enabled, HO_PRODUCTION_FOUNDER_USER_IDS: "" },
    { ...enabled, APP_ENV: "staging" },
  ]) {
    const f = fixture(vars);
    for (const path of ["/", "/ho/centers", "/_next/static/chunks/fixture.js", "/bo-skeleton/ho-scoped.css", "/api/bo/context"]) {
      const response = await f.run(req(path));
      assert.equal(response.status, 404);
      assert.equal(response.headers.get("cache-control"), "no-store");
    }
    assert.deepEqual(f.calls, []);
  }
});
test("PAP-1017 worker-first denies aliases, mismatched hosts, other namespaces, verbs and queries before any delegate", async () => {
  const f = fixture();
  for (const request of [
    req("/_next/static/chunks/fixture.js", "GET", host, host + "."),
    req("/ho/centers", "GET", host, host + ":443"),
    req("/ho/centers", "GET", "bo.pinohouse.art", host),
    req("/ho/centers", "GET", host, "bo.pinohouse.art"),
    req("/bo"), req("/ho/staff"), req("/api/ho/workforce/global-termweeks"),
    req("/api/bo/centers?limit=1"), req("/api/bo/centers", "POST"),
    req("/_next/static/chunks/fixture.js?x=1"), req("/bo-authority-source/manifest.json"),
    req("/api/staff-auth/login", "POST", host, host, "https://bo.pinohouse.art"),
  ]) assert.equal((await f.run(request)).status, 404);
  assert.deepEqual(f.calls, []);
});
test("PAP-1017 admitted HO dispatches exact framework assets and sends protected CSS and reads to canonical application", async () => {
  const f = fixture();
  const root = await f.run(req("/"));
  assert.equal(root.status, 307);
  assert.equal(root.headers.get("location"), "https://" + host + "/ho/centers");
  assert.deepEqual(f.calls, []);
  assert.equal(await (await f.run(req("/_next/static/chunks/fixture.js"))).text(), "fixture asset");
  for (const path of ["/ho/centers", "/bo-skeleton/ho-scoped.css", "/api/bo/context", "/api/bo/centers"]) {
    assert.equal(await (await f.run(req(path))).text(), "application");
  }
  assert.equal(await (await f.run(req("/api/staff-auth/change-password", "POST", host, host, "https://" + host))).text(), "application");
  assert.deepEqual(f.calls, ["assets", "app", "app", "app", "app", "app"]);
});
test("PAP-1017 all non-HO hosts delegate exactly once, without using the HO app or assets dispatcher", async () => {
  const f = fixture();
  for (const hostname of ["bo.pinohouse.art", "tos.pinohouse.art", "join.pinohouse.art", "ho.staging.pinohouse.art", "preview.workers.dev"]) {
    for (const path of ["/", "/_next/static/chunks/fixture.js", "/staff-login", "/api/bo/context", "/unknown"]) {
      assert.equal(await (await f.run(req(path, "GET", hostname))).text(), "legacy");
    }
  }
  assert.deepEqual(f.calls, Array(25).fill("legacy"));
});

test("PAP-1017 non-HO asset-first restores hits, redirects, conditional and method responses", async () => {
  for (const status of [200, 206, 301, 304, 405, 500]) {
    let appCalls = 0;
    const env: HoProductionWorkerEnv = { ASSETS: { fetch: async r => {
      assert.equal(r.method, "POST");
      return new Response(null, { status, headers: {"x-fixture":"preserved"} });
    } } };
    const r = new Request("https://bo.pinohouse.art/fixture.js", {method:"POST",body:"fixture"});
    const response = await preserveProductionAssetFirst(r, env, async () => {
      appCalls++;
      return new Response("unreachable");
    });
    assert.equal(response.status,status);
    assert.equal(response.headers.get("x-fixture"),"preserved");
    assert.equal(appCalls,0);
  }
});
test("PAP-1017 non-HO asset miss delegates once with untouched original method and body", async () => {
  const request = new Request("https://tos.pinohouse.art/api/fixture", {method:"POST",body:"synthetic-body"});
  let appCalls=0;
  const env: HoProductionWorkerEnv = { ASSETS: { fetch: async copy => {
    assert.notEqual(copy,request);
    assert.equal(await copy.text(),"synthetic-body");
    return new Response(null,{status:404});
  } } };
  const response = await preserveProductionAssetFirst(request,env,async()=>{
    appCalls++;
    assert.equal(request.method,"POST");
    assert.equal(await request.text(),"synthetic-body");
    return new Response("application",{status:202});
  });
  assert.equal(response.status,202);
  assert.equal(appCalls,1);
});
test("PAP-1017 asset binding exception is not swallowed into application fallback", async () => {
  let appCalls=0;
  await assert.rejects(preserveProductionAssetFirst(req("/fixture","GET","bo.pinohouse.art"),
    {ASSETS:{fetch:async()=>{throw Error("fixture asset unavailable");}}},
    async()=>{appCalls++;return new Response("unreachable");}),/fixture asset unavailable/);
  assert.equal(appCalls,0);
});

test("PAP-2606 production pilot missing-session denial precedes legacy asset-first/application streaming", async () => {
  const f=fixture({...enabled,HO_PRODUCTION_ADMISSION:"disabled",BO_PRODUCTION_NATIVE_READS:"workforce-read-v1"});
  const bo="bo.pinohouse.art";
  for(const path of ["/bo/workforce-availability","/bo/workforce-assignments"]){
    for(const method of ["GET","HEAD"]){
      const response=await f.run(req(path,method,bo));
      assert.equal(response.status,307);
      assert.equal(response.headers.get("location"),"https://"+bo+"/staff-login");
    }
  }
  assert.deepEqual(f.calls,[]);
  // The original canonical auth path alone decides whether this untrusted session is valid.
  assert.equal(await (await f.run(new Request("https://"+bo+"/bo/workforce-availability",{headers:{host:bo,cookie:"pino_staff_password_session=untrusted"}}))).text(),"legacy");
  assert.equal(await (await f.run(req("/api/bo/context","GET",bo))).text(),"legacy");
  assert.equal(await (await f.run(req("/bo/parents","GET",bo))).text(),"legacy");
  assert.equal(await (await f.run(req("/bo/workforce-availability","GET","tos.pinohouse.art"))).text(),"legacy");
  assert.equal((await f.run(req("/bo/workforce-availability"))).status,404);
  assert.deepEqual(f.calls,Array(4).fill("legacy"));
});

test("PAP-2706 integrated native Product Plans goes only to the authorized app delegate",async()=>{
 const id="01900000-0000-7000-8000-000000000001";
 const page="/ho/billing/product-plans",api="/api/ho/billing/product-plans";
 const off=fixture();assert.equal((await off.run(req(page))).status,404);assert.deepEqual(off.calls,[]);
 const native={...enabled,HO_PRODUCTION_NATIVE_BE:"m11-native-be-v1",HO_PRODUCTION_FOUNDER_USER_IDS:id};
 const admitted={...native,PAP2715_HO_PRODUCTION_COMPATIBILITY:"pap2715-v1",PAP2715_HO_PRODUCTION_FOUNDER_ID:id,PAP2715_CORE_COMPATIBILITY_TREE:"9eb5b89c434713fa41597ab34c3fa2c167b69e66"};
 const planReq=(path:string,method="GET",extra:Record<string,string>={})=>new Request("https://"+host+path,{method,headers:{host,[planActorHeader]:id,origin:"https://"+host,"content-type":"application/json",...extra}});
 for(const env of [native,{...admitted,PAP2715_CORE_COMPATIBILITY_TREE:"9e7eb0aadbb4222d2fd51a8a32008977a1016b14"},{...admitted,HO_PRODUCTION_FOUNDER_USER_IDS:id+",01900000-0000-7000-8000-000000000002"}]){
   const denied=fixture(env);assert.equal((await denied.run(planReq(api))).status,404);assert.deepEqual(denied.calls,[]);
 }
 const f=fixture(admitted);
 for(const r of [req(page),planReq(api),planReq(api+"/"+id,"PATCH")])assert.equal(await (await f.run(r)).text(),"application");
 for(const r of [req(page+"?m1Preview=1"),planReq(api,"PATCH"),planReq(api+"/"+id,"PATCH",{origin:"https://bo.pinohouse.art"}),planReq(api+"/"+id+"/history","PATCH"),req("/api/ho/pinoria/worlds"),req(api),planReq(api,"GET",{[planActorHeader]:"wrong"}),planReq(api+"/"+id,"PATCH",{"content-type":"text/plain"}),planReq(api,"GET",{"next-action":"synthetic"})])assert.equal((await f.run(r)).status,404);
 assert.deepEqual(f.calls,["app","app","app"]);
});
