import test from "node:test";
import assert from "node:assert/strict";
import {IsolatedHouseAds} from "./house-ad-isolated-playback.ts";
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
function fixture(){
 let now=1000,visible=false,timer;
 const actions=[];
 const data={ad:{revision:1,mime:"image/png",pngBase64:"iVBORw0KGgoAAA=",seconds:15,expiresAtMs:61000}};
 const port={next:async()=>data,start:async()=>{actions.push("start");return {outcome:"started",duplicate:false}},finish:async(_id,outcome)=>{actions.push(outcome)},decode:async()=>{},show:()=>{visible=true;actions.push("show")},hide:()=>{visible=false;actions.push("hide")},now:()=>now,id:()=> "test-play-123456789",later:(_ms,cb)=>{timer=cb;return ()=>{timer=undefined}}};
 const controller=new IsolatedHouseAds(port);
 return {data,port,controller,actions,visible:()=>visible,tick:()=>{now+=15000;timer?.()},setNow:(n)=>{now=n}};
}
test("disabled and busy never play",async()=>{const f=fixture();await f.controller.poll();assert.deepEqual(f.actions,[])});
test("confirmed start then completion",async()=>{const f=fixture();f.controller.setSafeBoundary(true);await f.controller.poll();assert.equal(f.visible(),true);f.tick();assert.equal(f.visible(),false);assert.deepEqual(f.actions,["start","show","hide","completed"])});
test("Welcome immediately hides then records interruption",async()=>{const f=fixture();f.controller.setSafeBoundary(true);await f.controller.poll();f.controller.setSafeBoundary(false);assert.equal(f.visible(),false);f.tick();assert.deepEqual(f.actions,["start","show","hide","interrupted"])});
test("late next after Welcome is discarded",async()=>{const f=fixture(),d=defer();f.port.next=()=>d.promise;f.controller.setSafeBoundary(true);const p=f.controller.poll();f.controller.setSafeBoundary(false);d.resolve(f.data);await p;assert.deepEqual(f.actions,[])});
test("late acknowledged start after Welcome records interruption without display",async()=>{const f=fixture(),d=defer(),entered=defer();f.port.start=()=>{entered.resolve(true);return d.promise};f.controller.setSafeBoundary(true);const p=f.controller.poll();await entered.promise;f.controller.setSafeBoundary(false);d.resolve({outcome:"started",duplicate:false});await p;assert.deepEqual(f.actions,["interrupted"])});
test("duplicate ack, unrecognized, unavailable, expired all fail closed",async()=>{for(const ack of [{outcome:"started",duplicate:true},{ad:null},null]){const f=fixture();f.port.start=async()=>ack;f.controller.setSafeBoundary(true);await f.controller.poll();assert.equal(f.visible(),false)}const f=fixture();f.setNow(50000);f.controller.setSafeBoundary(true);await f.controller.poll();assert.deepEqual(f.actions,[])});
test("decode failure never consumes start",async()=>{const f=fixture();f.port.decode=async()=>{throw Error("decode")};f.controller.setSafeBoundary(true);await f.controller.poll();assert.equal(f.actions.includes("start"),false)});
test("parallel poll only starts once",async()=>{const f=fixture();f.controller.setSafeBoundary(true);await Promise.all([f.controller.poll(),f.controller.poll()]);assert.equal(f.actions.filter(x=>x==="start").length,1)});
test("network start failure never renders",async()=>{const f=fixture();f.port.start=async()=>{throw Error("network")};f.controller.setSafeBoundary(true);await f.controller.poll();assert.equal(f.visible(),false)});

test("same-origin HTTP client uses exact target and refuses redirect/error",async()=>{
 const {houseAdsApi}=await import("./house-ad-isolated-playback.ts");const centerId="019b56ca-b59a-7000-8000-000000000001",policyRef="tvp2-house-ambient-"+centerId,calls=[];
 const api=houseAdsApi(centerId,policyRef,async(url,init)=>{calls.push([url,init]);return Response.json({data:{ad:null}})});
 await api.next();await api.start("test-play-123456789",2);await api.finish("test-play-123456789","interrupted");
 assert.equal(calls[0][0],"/api/tos-learning/pinoria/tv-ads/house/next?centerId="+centerId+"&policyRef="+policyRef);
 assert.equal(calls[0][1].redirect,"error");assert.equal(calls[0][1].credentials,"same-origin");assert.deepEqual(JSON.parse(calls[1][1].body),{centerId,policyRef,playId:"test-play-123456789",revision:2});
 assert.deepEqual(JSON.parse(calls[2][1].body),{centerId,policyRef,playId:"test-play-123456789",outcome:"interrupted"});
 assert.throws(()=>houseAdsApi(centerId,"fake"));await assert.rejects(houseAdsApi(centerId,policyRef,async()=>new Response("",{status:403})).next());
});