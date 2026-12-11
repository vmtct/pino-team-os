import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";
import { handleHoProductionMiddleware } from "./ho-production-middleware";
import { handleHoStagingRequest } from "./ho-worker-routing";
import { serveBoSkeleton, type BoSkeletonEnv } from "./bo-skeleton";
import { HO_PRODUCTION_HOSTNAME as host, HO_PRODUCTION_ORIGIN as origin } from "./ho-production-admission";
const env = { APP_ENV: "production", HO_PRODUCTION_ADMISSION: "enabled", HO_PRODUCTION_FOUNDER_USER_IDS: "fixture-founder" };
const req = (path: string, headers: Record<string,string> = {}, method = "GET", base = origin) => new NextRequest(base + path, {method, headers: {host, ...headers}});
test("PAP-1017 actual middleware without trusted Cloudflare context denies before generic routing", () => {
  for (const path of ["/", "/ho/centers", "/staff-login", "/api/bo/context", "/api/bo/workforce/staff-records", "/_next/static/chunks/chunk.js"]) {
    assert.equal(middleware(req(path, {"x-pino-ho-auth-page":"1", "x-pino-ho-return-to":"/bo"})).status, 404, path);
  }
  assert.equal(middleware(req("/api/bo/centers", {host:"bo.pinohouse.art"})).status,404);
  assert.equal(middleware(req("/api/bo/centers", {}, "GET", "https://bo.pinohouse.art")).status,404);
});
test("PAP-1017 production middleware preserves exact same-origin login continuation and strips forged route markers", () => {
  assert.equal(handleHoProductionMiddleware(req("/"), env).headers.get("location"), origin+"/ho/centers");
  const anon=handleHoProductionMiddleware(req("/ho/centers?record=fixture"),env);
  assert.equal(anon.status,307);
  assert.equal(new URL(anon.headers.get("location")!).searchParams.get("returnTo"),"/ho/centers?record=fixture");
  const session=handleHoProductionMiddleware(req("/ho/centers?record=fixture", {cookie:"pino_staff_password_session=fixture-only", "x-pino-ho-return-to":"/bo", "x-pino-ho-auth-page":"1", "x-pino-bo-runtime-path":"/bo"}),env);
  assert.equal(session.headers.get("x-middleware-next"),"1");
  assert.equal(session.headers.get("x-middleware-request-x-pino-ho-return-to"),"/ho/centers?record=fixture");
  assert.equal(session.headers.get("x-middleware-request-x-pino-ho-auth-page"),null);
  assert.equal(session.headers.get("x-middleware-request-x-pino-bo-runtime-path"),null);
  const login=handleHoProductionMiddleware(req("/staff-login?returnTo=%2Fho%2Fcenters",{"x-pino-ho-return-to":"/bo"}),env);
  assert.equal(login.headers.get("x-middleware-request-x-pino-ho-auth-page"),"1");
  assert.equal(login.headers.get("x-middleware-request-x-pino-ho-return-to"),null);
  assert.equal(handleHoProductionMiddleware(req("/staff-login?returnTo=%2Fbo"),env).status,404);
  assert.equal(handleHoProductionMiddleware(req("/api/staff-auth/login",{},"POST"),env).status,404);
  assert.equal(handleHoProductionMiddleware(req("/api/staff-auth/login",{origin},"POST"),env).headers.get("x-middleware-next"),"1");
});
test("PAP-1017 Worker gate never sends protected CSS or denied requests directly to assets", async () => {
  const calls:string[]=[];
  const assets={async fetch(){calls.push("assets");return new Response("asset");}};
  const app=async()=>{calls.push("app");return new Response("application");};
  for(const path of ["/ho/centers","/api/bo/centers","/_next/static/chunks/chunk.js"]) {
    assert.equal((await handleHoStagingRequest(req(path),{ASSETS:assets},app)).status,404);
  }
  for(const path of ["/api/bo/workforce/staff-records","/ho/staff","/ho-authority-source/ho-scoped.css","/bo-skeleton/styles.css"]) {
    assert.equal((await handleHoStagingRequest(req(path),{...env,ASSETS:assets},app)).status,404);
  }
  assert.deepEqual(calls,[]);
  assert.equal((await handleHoStagingRequest(req("/bo-skeleton/ho-scoped.css"),{...env,ASSETS:assets},app)).status,200);
  assert.equal((await handleHoStagingRequest(req("/_next/static/chunks/chunk.js"),{...env,ASSETS:assets},app)).status,200);
  assert.deepEqual(calls,["app","assets"]);
});
test("PAP-1017 protected CSS requires exact gate, cohort and canonical Founder proof before asset read", async () => {
  const calls:string[]=[];let actor="fixture-founder",proof=true;
  const fixture={...env,PINO_BO_CORE:{async executeWithStaffPassword(r:{path:string;method:string},token:string){
    assert.equal(token,"fixture-only");calls.push(r.path);
    return {status:200,requestId:"synthetic",body:{data:r.path==="context"?{userId:actor,email:"fixture@example.invalid",surface:"BO",entitled:true}:{admitted:proof}}};
  }},ASSETS:{async fetch(r:Request){calls.push(new URL(r.url).pathname);return new Response("synthetic-css");}}} as unknown as BoSkeletonEnv;
  const css="/bo-skeleton/ho-scoped.css";
  assert.equal((await serveBoSkeleton(req(css),fixture,"ho-scoped.css")).status,401);
  assert.equal((await serveBoSkeleton(req(css,{cookie:"pino_staff_password_session=fixture-only"}),{...fixture,HO_PRODUCTION_ADMISSION:undefined},"ho-scoped.css")).status,404);
  assert.deepEqual(calls,[]);
  actor="fixture-manager";
  assert.equal((await serveBoSkeleton(req(css,{cookie:"pino_staff_password_session=fixture-only"}),fixture,"ho-scoped.css")).status,403);
  assert.deepEqual(calls,["context"]);calls.length=0;
  actor="fixture-founder";proof=false;
  assert.equal((await serveBoSkeleton(req(css,{cookie:"pino_staff_password_session=fixture-only"}),fixture,"ho-scoped.css")).status,403);
  assert.deepEqual(calls,["context","ho/admission"]);calls.length=0;
  proof=true;const ok=await serveBoSkeleton(req(css,{cookie:"pino_staff_password_session=fixture-only"}),fixture,"ho-scoped.css");
  assert.equal(ok.status,200);assert.equal(ok.headers.get("cache-control"),"private, no-store");
  assert.deepEqual(calls,["context","ho/admission","/ho-authority-source/ho-scoped.css"]);
});

test("PAP-2706 integrated native Product Plans middleware keeps exact guarded continuation",()=>{
 const id="01900000-0000-7000-8000-000000000001";
 const path="/ho/billing/product-plans?record="+id+"&tab=history";
 const admitted={...env,HO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
 assert.equal(handleHoProductionMiddleware(req(path),env).status,404);
 const anon=handleHoProductionMiddleware(req(path),admitted);
 assert.equal(anon.status,307);
 assert.equal(new URL(anon.headers.get("location")!).searchParams.get("returnTo"),path);
 const session=handleHoProductionMiddleware(req(path,{cookie:"pino_staff_password_session=fixture-only","x-pino-ho-return-to":"/ho/staff","x-pino-ho-auth-page":"1"}),admitted);
 assert.equal(session.headers.get("x-middleware-next"),"1");
 assert.equal(session.headers.get("x-middleware-request-x-pino-ho-return-to"),path);
 assert.equal(session.headers.get("x-middleware-request-x-pino-ho-auth-page"),null);
 assert.equal(handleHoProductionMiddleware(req("/staff-login?returnTo="+encodeURIComponent(path)),env).status,404);
 assert.equal(handleHoProductionMiddleware(req("/staff-login?returnTo="+encodeURIComponent(path)),admitted).headers.get("x-middleware-next"),"1");
 assert.equal(handleHoProductionMiddleware(req("/ho/billing/product-plans?m1Preview=1"),admitted).status,404);
});
