import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {nativeWishFacadeUrl,wishEconomyModeUrl,nativeWishRewardFacadeRequest} from "./person-pls-wish-bo-runtime-url";
import {planPersonWishRead,type PersonWishReadPlan} from "./person-pls-wish-bo-read-contract";
import {planNativeWishFacade} from "./person-pls-wish-bo-facade";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0"),center=id(1),person=id(2),event=id(3),at="2026-11-30T00:00:00.000Z";
const origin="https://bo.staging.pinohouse.art",root="/api/bo/pinoria/person-pls-wish/events";
test("actual facade plans round trip canonical mode, list, cursor and detail",()=>{
 assert.deepEqual(planNativeWishFacade(new Request(origin+wishEconomyModeUrl(center)),"staging"),{kind:"mode",centerId:center});
 for(const url of [root+"?centerId="+center+"&limit=50",root+"?centerId="+center+"&limit=7&personId="+person+"&beforeCreatedAt="+encodeURIComponent(at)+"&beforeEventId="+event,root+"/"+event+"?centerId="+center]){
  const expected=planPersonWishRead({url:origin+url,method:"GET",environment:"staging",mode:"PERSON"});
  const roundTrip=planNativeWishFacade(new Request(origin+nativeWishFacadeUrl(expected.request)),"staging");
  assert.deepEqual(roundTrip,{kind:"event",centerId:center,plan:expected});
 }
});
test("native runtime cannot map unrelated, malformed or write requests",()=>{
 const request={method:"GET",path:"pinoria/person-pls-wish/events",resource:{centerId:center},body:{limit:50}};
 for(const bad of [{...request,method:"POST"},{...request,path:"context"},{...request,path:request.path+"/"+event+"/invalidate"},{...request,resource:{centerId:"bad"}},{...request,body:{limit:101}},{...request,body:{limit:50,learnerId:person}}]){
  assert.throws(()=>nativeWishFacadeUrl(bad as PersonWishReadPlan["request"]));
 }
 assert.throws(()=>wishEconomyModeUrl("bad"));
});
test("existing runtime requires authorized mode read before catalog and preserves legacy host",()=>{
 const source=readFileSync(new URL("../app/bo/pinoria-wish-events/BoWishRuntime.tsx",import.meta.url),"utf8");
 assert.match(source,/parseWishEconomyMode\(await readEnvelope\(wishEconomyModeUrl\(centerId\)/);
 assert.match(source,/if\(!cap\|\|!economy\)return/);
 assert.match(source,/if\(economy.mode==="DRAIN"\)return/);
 assert.match(source,/current.actor!==cap.actor/);
 assert.match(source,/<BoWishEconomyReadOnlyCatalog[^\n]*legacy=\{<BoWishEventCatalog/);
 assert.match(source,/invalidate=\{host\} loadRewardPreview=\{reward\}/);
});
test("native PERSON reward maps only exact detail and ordinal media with actor pin",()=>{
 const actor=id(12),base="pinoria/person-pls-wish/events/"+event;
 for(const ordinal of [1,10]){
  const req={method:"GET" as const,path:base+"/reward-media/"+ordinal,resource:{centerId:center}};
  const {url,init}=nativeWishRewardFacadeRequest(req,actor);
  assert.equal(url,root+"/"+event+"/reward-media/"+ordinal+"?centerId="+center);
  assert.equal(init.redirect,"error");
  assert.deepEqual(planNativeWishFacade(new Request(origin+url,init),"staging"),{kind:"media",centerId:center,eventId:event,ordinal,actorId:actor});
 }
 const request={method:"GET" as const,path:base,resource:{centerId:center}};
 const {url,init}=nativeWishRewardFacadeRequest(request,actor);
 assert.equal(url,nativeWishFacadeUrl(request));
 assert.equal(planNativeWishFacade(new Request(origin+url,init),"staging").kind,"event");
 for(const path of [base+"/reward-media/0",base+"/reward-media/11",base+"/reward-media/01",base+"/reward-media/1/",base+"/invalidate",base+"/../reward-media/1",base+"/reward-media/1?centerId="+person,"pinoria/pls-wish/events/"+event+"/reward-media/1"]){
  assert.throws(()=>nativeWishRewardFacadeRequest({...request,path},actor));
 }
 assert.throws(()=>nativeWishRewardFacadeRequest(request,"wrong"));
 assert.throws(()=>nativeWishRewardFacadeRequest({...request,resource:{centerId:"wrong"}},actor));
 const extra={...request,body:{limit:1}};
 assert.throws(()=>nativeWishRewardFacadeRequest(extra,actor));
});
test("native runtime wires protected preview only in PERSON epoch three and keeps legacy preview",()=>{
 const source=readFileSync(new URL("../app/bo/pinoria-wish-events/BoWishRuntime.tsx",import.meta.url),"utf8");
 assert.match(source,/const nativeReward=useMemo<BoPersonWishRewardSource\|undefined>/);
 assert.match(source,/if\(!cap\|\|economy\?\.mode!=="PERSON"\|\|economy\.epoch!==3\)return undefined/);
 assert.match(source,/loadNativeWishReward\(async\(request,readSignal\)=>/);
 assert.match(source,/nativeWishRewardFacadeRequest\(request,scope\.actorId\)/);
 assert.match(source,/current\.actor!==scope\.actorId/);
 assert.match(source,/loadNativeRewardPreview=\{nativeReward\}/);
 assert.match(source,/invalidate=\{host\} loadRewardPreview=\{reward\}/);
});
