import assert from "node:assert/strict";
import test from "node:test";
import { handleBoOperationalReadRequest,isOperationalReadPath,type BoReadEnv } from "./bo-read-handler";
import {isRetiredBoWorldInstancePath} from "./bo-world-legacy-boundary";
import {isBoAvatarWorldPath} from "./bo-avatar-world-handler";
import { handleBoWriteRequest, isAllowedPostPath, type BoWriteEnv } from "./bo-write-handler";
import { handleBoPinoriaWorldMediaUpload, PINORIA_WORLD_MEDIA_PATH, type BoPinoriaWorldMediaEnv } from "./bo-pinoria-world-media-handler";

const id="01999999-9999-7999-8999-999999999999",scene="01988888-8888-7888-8888-888888888888";

const retired=["pinoria/worlds/instances","pinoria/worlds/learners",`pinoria/worlds/learners/${id}`,`pinoria/worlds/learners/${id}/instances`,`pinoria/worlds/instances/${id}`,`pinoria/worlds/instances/${id}/set-live`,`pinoria/worlds/instances/${id}/revoke`,`pinoria/worlds/instances/${id}/reactivate`,`pinoria/worlds/instances/${id}/scenes/${scene}`,`pinoria/worlds/instances/${id}/layers/${scene}`,`pinoria/worlds/students/${id}/live`];
test("PAP-2838 retire legacy GLOBAL routes, preserve catalog and canonical Center-scoped World",()=>{
  assert.equal(isOperationalReadPath("pinoria/worlds"),true);
  assert.equal(isRetiredBoWorldInstancePath("pinoria/worlds"),false);
  for(const path of retired){assert.equal(isRetiredBoWorldInstancePath(path),true,path);assert.equal(isOperationalReadPath(path),false,path);assert.equal(isAllowedPostPath(path),false,path)}
  for(const path of ["pinoria/worlds",`pinoria/worlds/${id}`,`pinoria/worlds/${id}/scenes`,`pinoria/worlds/scenes/${scene}`,`pinoria/worlds/scenes/${scene}/layers`,`pinoria/worlds/layers/${id}`,PINORIA_WORLD_MEDIA_PATH]) assert.equal(isAllowedPostPath(path),true,path);
  assert.equal(isAllowedPostPath(`pinoria/worlds/${id}/automation`),false);
  assert.equal(isAllowedPostPath(`pinoria/worlds/instances/${id}/keygate`),false);
  assert.equal(isBoAvatarWorldPath(`pinoria/avatars/${id}/world`),true);
  assert.equal(isBoAvatarWorldPath(`pinoria/avatars/${id}/world/commands`),true);
});
test("PAP-2838 retired read and write facade denies before auth, body parse or Core",async()=>{
 let calls=0;const env={PINO_BO_CORE:{async executeWithStaffPassword(){calls++;throw Error("unexpected Core")}}};
 for(const path of retired){
  const url="https://bo.staging.pinohouse.art/api/bo/"+path;
  const read=new Request(url);assert.equal((await handleBoOperationalReadRequest(read,env as unknown as BoReadEnv,path)).status,403,path);
  for(const method of ["POST","PUT","PATCH","DELETE"]){
   const req=new Request(url,{method,headers:{"content-type":"application/json"},body:"not-json"});
   assert.equal((await handleBoWriteRequest(req,env as BoWriteEnv,path)).status,403,method+" "+path);assert.equal(req.bodyUsed,false);
  }
 }
 assert.equal(calls,0);
});

test("Pinoria World facade rejects invalid method/path combinations before Core",async()=>{
  let called=false;const env={PINO_BO_CORE:{async executeWithStaffPassword(){called=true;throw new Error("unexpected")}}} as BoWriteEnv;
  for(const [method,path] of [["PUT","pinoria/worlds"],["DELETE",`pinoria/worlds/learners/${id}/instances`],["POST",`pinoria/worlds/${id}`]] as const){
    const request=new Request(`https://bo.pinohouse.art/api/bo/${path}`,{method,headers:{"content-type":"application/json"},body:JSON.stringify({})});
    const response=await handleBoWriteRequest(request,env,path);assert.equal(response.status,403,`${method} ${path}`);
  }
  assert.equal(called,false);
});

test("HO-only definition writes and retired GLOBAL instance commands are denied before request parsing or Core",async()=>{
  let calls=0;const env={PINO_BO_CORE:{async executeWithStaffPassword(){calls++;throw Error("unexpected Core call")}}} as BoWriteEnv;
  for(const [method,path] of [["POST","pinoria/worlds"],["PATCH",`pinoria/worlds/${id}`],["DELETE",`pinoria/worlds/${id}`],["POST",`pinoria/worlds/${id}/scenes`],["PATCH",`pinoria/worlds/scenes/${scene}`],["POST",`pinoria/worlds/scenes/${scene}/layers`],["PATCH",`pinoria/worlds/layers/${id}`],["DELETE",`pinoria/worlds/layers/${id}`],["POST",PINORIA_WORLD_MEDIA_PATH]] as const){
    const r=new Request("https://bo.staging.pinohouse.art/api/bo/"+path,{method,headers:{"content-type":"application/json"},body:"not-json"});assert.equal((await handleBoWriteRequest(r,env,path)).status,403,path);assert.equal(r.bodyUsed,false,path);
  }
  assert.equal(calls,0);
  for(const [method,path] of [["POST",`pinoria/worlds/learners/${id}/instances`],["POST",`pinoria/worlds/instances/${id}/set-live`],["POST",`pinoria/worlds/instances/${id}/revoke`],["POST",`pinoria/worlds/instances/${id}/reactivate`],["PUT",`pinoria/worlds/instances/${id}/scenes/${scene}`],["PUT",`pinoria/worlds/instances/${id}/layers/${scene}`],["DELETE",`pinoria/worlds/instances/${id}`]] as const){
    const r=new Request("https://bo.staging.pinohouse.art/api/bo/"+path,{method,headers:{"content-type":"application/json"},body:"{}"});const result=await handleBoWriteRequest(r,env,path);assert.equal(result.status,403,path);assert.equal(r.bodyUsed,false,path);
  }
  assert.equal(calls,0);
});
test("retired multipart media rejects before body or Core",async()=>{
  let calls=0;const env={PINO_BO_CORE:{async executeWithStaffPassword(){calls++;throw Error("unexpected Core call")}}} as BoPinoriaWorldMediaEnv;
  const form=new FormData();form.set("file",new File(["x"],"scene.png",{type:"image/png"}));
  const r=new Request("https://bo.staging.pinohouse.art/api/bo/pinoria/worlds/media",{method:"POST",headers:{cookie:"pino_staff_password_session=local-session","idempotency-key":"world-media-qa"},body:form});assert.equal((await handleBoPinoriaWorldMediaUpload(r,env)).status,403);assert.equal(r.bodyUsed,false);assert.equal(calls,0);
});

test("Archived World Studio source retains historical Character semantics; no runtime admission",async()=>{
  const fs=await import("node:fs/promises"),source=await fs.readFile(new URL("../app/bo/pinoria-world/PinoriaWorldManager.tsx",import.meta.url),"utf8");
  assert.match(source,/CORE BACKED/);assert.match(source,/pinoria\/worlds\/instances/);assert.match(source,/Required Character Layer/);const detail=await fs.readFile(new URL("../app/bo/pinoria-world/PinoriaInstanceDetail.tsx",import.meta.url),"utf8");assert.match(detail,/Character · always on/);assert.match(source,/<PinoriaInstanceDirectory\/>/);assert.doesNotMatch(source,/Legacy learner controls/);assert.match(source,/LayeredCharacter/);assert.match(source,/Character unavailable/);assert.doesNotMatch(source,/pinoria\/char-base\.png/);assert.match(source,/image\/png,video\/webm/);assert.match(source,/<option>DISABLED<\/option>/);assert.doesNotMatch(source,/setCatalog\(\[\]\);setInstances\(\[\]\)/);assert.match(source,/Write outcome uncertain; reload canonical state before editing/);assert.doesNotMatch(source,/attendance.*unlock/i);assert.doesNotMatch(source,/keygate.*set-live/i);
});
