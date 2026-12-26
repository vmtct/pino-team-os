import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decideHostBoundary, HO_STAGING_HOSTNAME } from "./host-boundary";
import { handleHoMissionWrite, handleHoMissionRead, parseHoMissionCommand, type HoMissionWriteEnv } from "./ho-mission-write-facade";
const validId = "01900000-0000-7000-8000-000000000002";
const path = "/api/ho/learning/missions";
const valid = { category: "Staff Training", supplementalUrl: null, code: "mori-1", name: "Mori", status: "ACTIVE", level: 1, plsValue: 25,
  paperSize: "A4", description: "Color", guideline: "Explore", pathProgramId: null,
  pathKeySnapshot: null, prerequisiteMissionId: null, prerequisiteCodeSnapshot: null };
const env = { APP_ENV: "staging" } as HoMissionWriteEnv;
const headers = { host: HO_STAGING_HOSTNAME, origin: "https://" + HO_STAGING_HOSTNAME,
  "content-type": "application/json", "idempotency-key": "pap1207-mission-test" };
function request(method: string, body: unknown = valid, suffix = "", override: Record<string,string> = {}) {
  return new Request("https://" + HO_STAGING_HOSTNAME + path + suffix, {
    method, headers: { ...headers, ...override }, body: JSON.stringify(body),
  });
}
test("PAP-1207: narrow HO staging-only POST/PUT path; BO/TOS/Production denied", () => {
  assert.equal(decideHostBoundary(HO_STAGING_HOSTNAME, path, "POST").action, "next");
  assert.equal(decideHostBoundary(HO_STAGING_HOSTNAME, path + "/" + validId, "PUT").action, "next");
  for (const method of ["GET", "PATCH", "PUT", "DELETE", "HEAD"])
    assert.equal(decideHostBoundary(HO_STAGING_HOSTNAME, path, method).action, "not_found", method);
  assert.equal(decideHostBoundary(HO_STAGING_HOSTNAME, path + "/" + validId, "GET").action, "next");
  for (const method of ["PATCH", "POST", "DELETE", "HEAD"])
    assert.equal(decideHostBoundary(HO_STAGING_HOSTNAME, path + "/" + validId, method).action, "not_found", method);
  for (const host of ["ho.pinohouse.art", "bo.staging.pinohouse.art", "tos.staging.pinohouse.art", "localhost",
    "pino-team-os-staging.minhtri-van42.workers.dev"]) {
    assert.equal(decideHostBoundary(host, path, "POST").action, "not_found", host);
    assert.equal(decideHostBoundary(host, path + "/" + validId, "PUT").action, "not_found", host);
    assert.equal(decideHostBoundary(host, path + "/" + validId, "GET").action, "not_found", host);
  }
  assert.equal(decideHostBoundary(HO_STAGING_HOSTNAME, path + "/not-uuid", "PUT").action, "not_found");
  assert.equal(decideHostBoundary(HO_STAGING_HOSTNAME, path + "/" + validId + "/delete", "PUT").action, "not_found");
  const page = readFileSync("app/ho/learning/missions/HoMissionsTdd.tsx", "utf8");
  assert.doesNotMatch(page, /onClick=\{.*createMission|\/api\/ho\/learning\/missions/);
});
test("PAP-1207: Create and Archive via versioned PUT validate exact Core contract", () => {
  const create = parseHoMissionCommand(valid, "POST");
  assert.deepEqual(create, { ...valid, code: "MORI-1" });
  assert.deepEqual(parseHoMissionCommand({ ...valid, status: "INACTIVE", expectedVersion: 3 }, "PUT"),
    { ...valid, code: "MORI-1", status: "INACTIVE", expectedVersion: 3 });
  for (const bad of [{...valid, studentId: validId },{...valid, status: "DONE"},
    { ...valid, code:"!" }, { ...valid, name:"" }, { ...valid, level:0 },
    { ...valid, level:6 }, { ...valid, plsValue: -1 }, { ...valid, plsValue: 1.2 },
    { ...valid, paperSize:"A1" }, { ...valid, description:"x".repeat(4001) },
    { ...valid, pathProgramId:"not-an-id" }, { ...valid, prerequisiteMissionId:"not-an-id" }, null])
    assert.equal(parseHoMissionCommand(bad, "POST"), null);
  assert.equal(parseHoMissionCommand({ ...valid, expectedVersion:1 }, "POST"), null);
  assert.equal(parseHoMissionCommand({ ...valid }, "PUT"), null);
  assert.equal(parseHoMissionCommand({ ...valid, expectedVersion: 0 }, "PUT"), null);
});
test("PAP-1207: bad host, origin, payload, idempotency and absent Founder auth never call Core", async () => {
  let calls = 0;
  const wrapped = { ...env, PINO_CORE: { async executeWithStaffPassword() {
    calls++; return { status:201, body:{data:valid}, requestId:"r1" };
  } } } as HoMissionWriteEnv;
  assert.equal((await handleHoMissionWrite(request("POST"), { ...wrapped, APP_ENV: "production" })).status,404);
  assert.equal((await handleHoMissionWrite(request("POST",valid,"", { origin: "https://evil.invalid" }), wrapped)).status,403);
  assert.equal((await handleHoMissionWrite(request("POST",valid,"", { "idempotency-key":"" }), wrapped)).status,400);
  assert.equal((await handleHoMissionWrite(request("POST", {...valid, centerId:validId}), wrapped)).status,400);
  assert.ok([401,403].includes((await handleHoMissionWrite(request("PUT", {...valid,expectedVersion:1}),wrapped,validId)).status));
  assert.ok([401,403].includes((await handleHoMissionWrite(request("POST", valid), wrapped)).status));
  assert.equal((await handleHoMissionWrite(request("POST", valid,"?unexpected=1"), wrapped)).status,404);
  assert.equal((await handleHoMissionWrite(request("PUT", {...valid,expectedVersion:1}),wrapped,"invalid")).status,404);
  assert.equal(calls,0);
});

test("PAP-1207: HO exact GET readback is Staging-only, GLOBAL-Founder and Core gated", async () => {
  let calls = 0;
  const protectedEnv = { ...env, PINO_CORE: { async executeWithStaffPassword() {
    calls++; return { status: 200, body: { data: { ...valid, id: validId, version: 1 } }, requestId: "r-read" };
  } } } as HoMissionWriteEnv;
  const read = (host = HO_STAGING_HOSTNAME, suffix = "") =>
    new Request("https://" + host + path + "/" + validId + suffix, {
      method: "GET", headers: { host },
    });
  assert.equal((await handleHoMissionRead(read(), { ...protectedEnv, APP_ENV: "production" }, validId)).status, 404);
  assert.equal((await handleHoMissionRead(read(), protectedEnv, "not-an-id")).status, 404);
  assert.equal((await handleHoMissionRead(read("bo.staging.pinohouse.art"), protectedEnv, validId)).status, 404);
  assert.equal((await handleHoMissionRead(read(HO_STAGING_HOSTNAME, "?filter=evil"), protectedEnv, validId)).status, 404);
  const unauthorized = await handleHoMissionRead(read(), protectedEnv, validId);
  assert.ok([401, 403].includes(unauthorized.status));
  assert.equal(calls, 0);
  const source = readFileSync("app/api/ho/learning/missions/[missionId]/route.ts", "utf8");
  assert.match(source, /export async function GET/);
  assert.match(source, /handleHoMissionRead/);
});
test("PAP-2394 M3 facade requires create category and preserves omitted update metadata",()=>{
 const legacy=Object.fromEntries(Object.entries(valid).filter(([k])=>k!=="category"&&k!=="supplementalUrl"));
 assert.equal(parseHoMissionCommand(legacy,"POST"),null);const update=parseHoMissionCommand({...legacy,expectedVersion:2},"PUT");assert.ok(update);assert.ok(!("category" in update));assert.ok(!("supplementalUrl" in update));
 assert.deepEqual(parseHoMissionCommand({...legacy,category:"MyTime",supplementalUrl:" https://example.test/guide "},"POST"),{...legacy,code:"MORI-1",category:"MyTime",supplementalUrl:"https://example.test/guide"});
 assert.equal(parseHoMissionCommand({...legacy,category:null,expectedVersion:2},"PUT"),null);for(const supplementalUrl of ["ftp://example.test","https://user:pw@example.test",42])assert.equal(parseHoMissionCommand({...valid,supplementalUrl},"POST"),null);assert.equal(parseHoMissionCommand({...valid,expectedVersion:2,supplementalUrl:null},"PUT")?.supplementalUrl,null);
});

test("PAP-3040 publication is limited to the canonical Staging HO route",async()=>{
 const url=path+"/"+validId+"/lesson-publication";
 for(const method of ["GET","POST"]){
  assert.equal(decideHostBoundary(HO_STAGING_HOSTNAME,url,method).action,"next");
  for(const host of ["ho.pinohouse.art","bo.staging.pinohouse.art","tos.staging.pinohouse.art"]){
   assert.equal(decideHostBoundary(host,url,method).action,"not_found");
  }
 }
 for(const verb of ["PUT","PATCH","DELETE"])assert.equal(decideHostBoundary(HO_STAGING_HOSTNAME,url,verb).action,"not_found");
 const {handleLessonPublication}=await import("./ho-mission-write-facade");
 const suffix="/"+validId+"/lesson-publication";
 assert.equal((await handleLessonPublication(request("POST",{},suffix,{origin:"https://example.invalid"}),env,validId)).status,400);
 assert.equal((await handleLessonPublication(request("POST",{},suffix),{...env,APP_ENV:"production"} as HoMissionWriteEnv,validId)).status,404);
});

test("PAP-2917 Mission Pathway publication is limited to the canonical Staging HO route",async()=>{
 const url=path+"/"+validId+"/pathway-publication";
 for(const method of ["GET","POST"]){
  assert.equal(decideHostBoundary(HO_STAGING_HOSTNAME,url,method).action,"next");
  for(const host of ["ho.pinohouse.art","bo.staging.pinohouse.art","tos.staging.pinohouse.art"]){
   assert.equal(decideHostBoundary(host,url,method).action,"not_found");
  }
 }
 for(const verb of ["PUT","PATCH","DELETE"])assert.equal(decideHostBoundary(HO_STAGING_HOSTNAME,url,verb).action,"not_found");
 const {handleLessonPublication}=await import("./ho-mission-write-facade");
 const suffix="/"+validId+"/pathway-publication";
 assert.equal((await handleLessonPublication(request("POST",{},suffix,{origin:"https://example.invalid"}),env,validId,"pathway")).status,400);
 assert.equal((await handleLessonPublication(request("POST",{},suffix),{...env,APP_ENV:"production"} as HoMissionWriteEnv,validId,"pathway")).status,404);
});
