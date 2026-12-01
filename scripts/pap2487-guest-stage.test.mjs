import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildSync} from "esbuild";
const {outputFiles}=buildSync({entryPoints:["app/bo/mytime-guests/guest-pii-m1-fixture.ts"],bundle:true,platform:"node",format:"esm",write:false});
const {createGuestPiiFixture,GUEST_MOCK_SEED}=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].text).toString("base64"));
test("exact scoped mock context respects current feature read/edit/create grants",async()=>{
 const centerId="00000000-0000-7000-8000-000000000001",grants=new Set(["identity.mytime_guest.view"]);
 const f=createGuestPiiFixture({centerId,authorize:p=>grants.has(p)});
 assert.equal(f.context.centerId,centerId);
 assert.equal((await f.port.read(GUEST_MOCK_SEED)).row.guardianPhone,"+84000000000");
 assert.deepEqual(await f.port.update.update(GUEST_MOCK_SEED,{name:"Mẫu sửa"},"1",f.context,new AbortController().signal),{status:"denied"});
 await assert.rejects(f.port.create({name:"Mẫu",gender:"Nam",category:"Người lớn",phone:"+84000000000"},"create"));
 grants.clear();assert.equal(await f.port.read(GUEST_MOCK_SEED),null);
});
test("server host and current actor/Center/feature proof precede synthetic render, no live commands",()=>{
 const page=readFileSync("app/bo/mytime-guests/MyTimeGuestsRuntime.tsx","utf8"),entry=readFileSync("app/bo/mytime-guests/GuestPiiStagingEntry.tsx","utf8");
 assert.match(page,/env\.APP_ENV!=="staging"/);assert.match(page,/PAP2487_GUEST_PII_M1_FIXTURE!=="1"/);assert.match(page,/await authorizeBoShell/);assert.match(page,/permissionKeys\.includes\(READ\)/);
 assert.match(entry,/actor\.userId!==actorId/);assert.match(entry,/center\?\.centers\.some/);assert.match(entry,/await adapter\.list/);assert.match(entry,/current\.userId!==actorId/);assert.match(entry,/authorize:permission=>active\.context\.authorize\(permission\)/);
 assert.doesNotMatch(entry,/adapter\.mutation|createGuest\(|sessionStorage|localStorage/);
});

test("preserve exact canonical Guest entry and unchanged live fallback",()=>{
 const page=readFileSync("app/bo/guests/page.tsx","utf8");
 const runtime=readFileSync("app/bo/mytime-guests/MyTimeGuestsRuntime.tsx","utf8");
 const live=readFileSync("app/bo/mytime-guests/MyTimeGuestsLive.tsx","utf8");
 assert.equal(page.replace(/\r\n/g,"\n"),'import {BoMyTimeGuestsTdd} from "../mytime-guests/MyTimeGuestsRuntime";\nexport default function GuestsPage(){return <BoMyTimeGuestsTdd/>;}\n');
 assert.match(runtime,/PAP2487_GUEST_PII_M1_FIXTURE!=="1"\)return <BoMyTimeGuestsLive\/>/);
 assert.match(runtime,/await authorizeBoShell/);
 assert.match(runtime,/return <GuestPiiStagingEntry actorId=\{actor.userId\}\/>/);
 assert.match(live,/^"use client";/);assert.match(live,/await bindSurface/);assert.match(live,/createGuest\(centerId/);
 const entry=readFileSync("app/bo/mytime-guests/GuestPiiStagingEntry.tsx","utf8");
 assert.match(entry,/location.pathname!=="\/bo\/guests"\|\|location.hash\|\|location.search/);
});