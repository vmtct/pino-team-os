import test from "node:test";
import assert from "node:assert/strict";
import {sceneFrame,captureDepartureDisplay,activeDepartureDisplay,type LiveDepartureFrame} from "./pap2915-tv-departure-snapshot";
import type {PresenceEvent} from "../app/pinoria-tv/presence-contract";
const now=Date.parse("2026-12-17T10:00:00Z");
const live:LiveDepartureFrame={centerId:"cantho",policyRef:"house",selfId:"qa-self",actorType:"STAFF",sourceType:"TIMEKEEPING_SESSION",sourceId:"qa-session",frame:{fingerprint:"fixture",layers:[]},experience:null,origin:null};
const event:PresenceEvent={kind:"PRESENCE_EVENT",sequence:42,id:"qa-event",type:"DEPARTURE",actorType:"STAFF",pinoriaSelfId:"qa-self",sourceType:"TIMEKEEPING_SESSION",sourceId:"qa-session",occurredAt:new Date(now).toISOString(),payload:{displayName:"QA",characterId:null,character:null,loadout:null}};
const scene={id:"42",kind:"departure" as const,pinoriaSelfId:event.pinoriaSelfId,sourceType:event.sourceType,sourceId:event.sourceId,actorType:event.actorType};
const scope={centerId:"cantho",policyRef:"house",connected:true,current:true,now};
test("exact decoded live frame survives source removal only for matching farewell window",()=>{
 const s=captureDepartureDisplay(event,live,"cantho","house",now);
 assert.ok(s);assert.equal(activeDepartureDisplay(s,scene,scope)?.frame,live.frame);
 assert.equal(activeDepartureDisplay(s,scene,{...scope,now:now+20000}),undefined);
});
test("never capture wrong source, center, policy, actor or older event; no new frame fetch",()=>{
 for(const altered of [{...live,sourceId:"other"},{...live,centerId:"other"},{...live,policyRef:"other"},{...live,actorType:"LEARNER" as const},{...live,selfId:"other"}])assert.equal(captureDepartureDisplay(event,altered,"cantho","house",now),undefined);
 assert.equal(captureDepartureDisplay(event,undefined,"cantho","house",now),undefined);
 assert.equal(captureDepartureDisplay({...event,type:"ARRIVAL"},live,"cantho","house",now),undefined);
 assert.equal(captureDepartureDisplay(event,live,"cantho","house",now+20000),undefined);
});
test("disconnect, superseding presence and scope changes fail closed",()=>{
 const s=captureDepartureDisplay(event,live,"cantho","house",now);
 for(const altered of [{...scope,connected:false},{...scope,current:false},{...scope,centerId:"other"},{...scope,policyRef:"other"}])assert.equal(activeDepartureDisplay(s,scene,altered),undefined);
 assert.equal(activeDepartureDisplay(s,{...scene,id:"43"},scope),undefined);
 assert.equal(activeDepartureDisplay(s,{...scene,sourceId:"new"},scope),undefined);
});
test("Reception Farewell keeps decoded FACE only within the same display session",()=>{
 const key=JSON.stringify(["display","reception","a"]);
 const snapshot=captureDepartureDisplay(event,{...live,policyRef:key},"cantho",key,now);
 assert.ok(snapshot);
 assert.equal(activeDepartureDisplay(snapshot,scene,{...scope,policyRef:key})?.frame,live.frame);
 for(const policyRef of ["house",JSON.stringify(["display","reception","b"]),JSON.stringify(["display","other","a"])]){
  assert.equal(activeDepartureDisplay(snapshot,scene,{...scope,policyRef}),undefined);
 }
});

test("learner checkout can lose its live frame before the actor leaves the queue",()=>{
 const visit={actorType:"LEARNER" as const,sourceType:"STUDENT_VISIT" as const,sourceId:"visit-a"};
 const saved=captureDepartureDisplay({...event,...visit},{...live,...visit},"cantho","house",now);
 const current={...scene,...visit};
 const active=activeDepartureDisplay(saved,current,scope);
 assert.equal(sceneFrame(undefined,active),live.frame);
 const newer={...live.frame,fingerprint:"newer"};
 assert.equal(sceneFrame(newer,active),newer);
 assert.equal(sceneFrame(undefined,activeDepartureDisplay(saved,{...current,sourceId:"visit-b"},scope)),undefined);
 assert.equal(sceneFrame(undefined,activeDepartureDisplay(saved,current,{...scope,connected:false})),undefined);
 assert.equal(sceneFrame(undefined,activeDepartureDisplay(saved,current,{...scope,now:now+20000})),undefined);
});
