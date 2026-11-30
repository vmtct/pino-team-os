import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {nativeWishFacadeUrl,wishEconomyModeUrl} from "./person-pls-wish-bo-runtime-url";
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
