import test from "node:test";
import assert from "node:assert/strict";
import {isPinnedGiftScene,nativeGiftMountScope,selectNativeGiftTvView} from "./pap2768-student-house-native-tv-mount";
import type {NativeAsyncTvScope,NativeAsyncTvView} from "./pap2768-student-house-native-async-tv";
import type {GiftWearing} from "./pap2768-student-house-async-review";
import type {PresenceActor} from "@/app/pinoria-tv/presence-contract";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const s:NativeAsyncTvScope={environment:"staging",canView:true,isolatedReview:true,centerId:id(1),policyRef:"tvp2-house-ambient-"+id(1),visitId:id(2),studentProfileId:id(3),selfId:id(4)};
const actor:PresenceActor={pinoriaSelfId:s.selfId,actorType:"LEARNER",displayName:"QA",characterId:null,character:null,loadout:null,wardRender:null,experience:null,sources:[{actorType:"LEARNER",sourceType:"STUDENT_VISIT",sourceId:s.visitId,openedAt:"2026-12-14T03:00:00Z"}]};
const view:NativeAsyncTvView={centerId:s.centerId,visitId:s.visitId,selfId:s.selfId,cursor:12,phase:"AMBIENT",name:"QA",wearing:{selfId:s.selfId,version:1,slots:{}} as GiftWearing,offers:[],layers:[]};
const host={centerId:s.centerId,policyRef:s.policyRef,connected:true,cursor:12,inside:[actor],scene:null};
const arrival={kind:"arrival" as const,pinoriaSelfId:s.selfId,sourceType:"STUDENT_VISIT",sourceId:s.visitId};
test("native mount requires exact viewer Center and actual learner source",()=>{
 assert.equal(selectNativeGiftTvView(s,view,host),view);
 for(const h of [{...host,centerId:id(9)},{...host,policyRef:undefined},{...host,connected:false},{...host,inside:[]},{...host,inside:[{...actor,pinoriaSelfId:id(9)}]},{...host,inside:[{...actor,sources:[{...actor.sources[0],sourceId:id(9)}]}]},{...host,inside:[actor,actor]}])assert.equal(selectNativeGiftTvView(s,view,h),null);
 assert.equal(nativeGiftMountScope({...s,isolatedReview:false},s.centerId,s.policyRef),false);
});
test("newer cursor or exact departure suppresses even committed simulated Wearing",()=>{
 assert.equal(selectNativeGiftTvView(s,view,{...host,cursor:13}),null);
 assert.equal(selectNativeGiftTvView(s,view,{...host,scene:{...arrival,kind:"departure"}}),null);
 assert.equal(selectNativeGiftTvView(s,view,{...host,scene:{...arrival,kind:"departure",sourceId:id(9)}}),view);
 assert.equal(isPinnedGiftScene(s,arrival),true);
 assert.equal(isPinnedGiftScene(s,{...arrival,sourceType:"TIMEKEEPING_SESSION"}),false);
});
test("a foreign projection cannot replace another actor or Visit",()=>{
 for(const change of [{centerId:id(9)},{visitId:id(9)},{selfId:id(9)}])assert.equal(selectNativeGiftTvView(s,{...view,...change},host),null);
 assert.equal(selectNativeGiftTvView(s,null,host),null);
});
