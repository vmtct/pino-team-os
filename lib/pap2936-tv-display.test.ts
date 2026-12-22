import test from "node:test";
import assert from "node:assert/strict";
import {createAvatarReaderV2Port} from "./pap2936-avatar-frame-v2";
test("Reception binds the frame and FACE alternate to one display, never retrying via Staff",async()=>{
 const centerId="01999999-1111-7000-8000-000000000001";
 const scope={centerId,policyRef:"tvp2-house-ambient-"+centerId,selfId:centerId,actorType:"LEARNER",sourceType:"STUDENT_VISIT",sourceId:centerId} as const;
 const calls:string[]=[];
 const port=createAvatarReaderV2Port(async(url,opts)=>{
  calls.push(String(url));
  assert.equal(new Headers(opts?.headers).get("x-tv-session"),"session");
  assert.equal(opts?.redirect,"error");
  return new Response(null,{status:403});
 },{displayId:"display",sessionId:"session"});
 const signal=new AbortController().signal;
 assert.equal(await port.readDescriptor(scope,signal),null);
 assert.equal(await port.readMedia(scope,{fingerprint:"a".repeat(64),slot:"FACE",variant:"CLOSE_EYE"},signal),null);
 assert.equal(calls.length,2);
 assert.ok(calls.every(url=>url.startsWith("/api/tv/runtime/display/pinoria-house/avatar-frame?")));
 assert.ok(calls[1].includes("variant=CLOSE_EYE"));
});
