import test from "node:test";
import assert from "node:assert/strict";
import {projectNativeAsyncTv,type NativeAsyncTvScope,type NativeAsyncTvSeed,type NativeAsyncTvRead} from "./pap2768-student-house-native-async-tv";
import {defaultSharedTvPolicy} from "./pinoria-tv-policy-runtime";
import {GIFT_WEAR_SLOTS,type GiftWearSlot,type PublishedGiftItem} from "./pap2768-student-house-async-review";
import type {WearingMedia} from "./pap2768-student-house-wearing-projection";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const img={mimeType:"image/png" as const,bytesBase64:"AAAA"};
const scope:NativeAsyncTvScope&{studentProfileId:string}={environment:"staging",canView:true,isolatedReview:true,centerId:id(1),policyRef:"tvp2-house-ambient-"+id(1),visitId:id(2),studentProfileId:id(3),selfId:id(4)};
const item:PublishedGiftItem={itemId:id(5),displayName:"Unit-test wings",revision:5,status:"PUBLISHED",checkInItem:true,type:"ACCESSORY",slot:"BACK",image:img,positionX:0,positionY:0,scale:1,rotationDegrees:null};
const worn:WearingMedia[]=(["HAIR","FACE","OUTFIT"] as const).map((slot,i)=>({itemId:id(20+i),slot,revision:3,status:"PUBLISHED",image:img,positionX:0,positionY:0,scale:1,rotationDegrees:null}));
const slots=Object.fromEntries(GIFT_WEAR_SLOTS.map(s=>[s,worn.find(i=>i.slot===s)?.itemId??null])) as Record<GiftWearSlot,string|null>;
const wearing={selfId:scope.selfId,version:1,slots};
const seed:NativeAsyncTvSeed={studentProfileId:scope.studentProfileId,fixture:{centerId:scope.centerId,visitId:scope.visitId,learnerName:"Station name must not leak",offerRevision:1,catalog:[item],owned:worn.map(i=>i.itemId),wearing},media:{base:img,items:[...worn,item]}};
const conf=defaultSharedTvPolicy();
const policy={data:{policyRef:scope.policyRef,selectedCenterId:scope.centerId,type:"Ambient Welcome",aspectRatio:"16:9",scope:"CENTER",effectiveScope:"CENTER",inherited:false,appliedRevision:1,configuration:{...conf,quietMode:false,events:{...conf.events,ARRIVAL:{...conf.events.ARRIVAL,enabled:true,maxAgeSeconds:60}},visibleContext:{...conf.visibleContext,name:false}}}};
const openedAt="2026-12-14T03:00:00.000Z",now=new Date("2026-12-14T03:00:04.000Z");
const actor={pinoriaSelfId:scope.selfId,actorType:"LEARNER",displayName:"Native viewer name",characterId:null,character:null,loadout:null,wardRender:null,experience:null,sources:[{actorType:"LEARNER",sourceType:"STUDENT_VISIT",sourceId:scope.visitId,openedAt}]};
const presence={data:{centerId:scope.centerId,cursor:12,actors:[actor]}};
const dressing={data:{centerId:scope.centerId,policyRef:scope.policyRef,visitId:scope.visitId,items:[{itemId:item.itemId,displayName:item.displayName,image:img}]}};
const choice:NativeAsyncTvRead={centerId:scope.centerId,visitId:scope.visitId,phase:"CHOICE",wearing};
const ambient:NativeAsyncTvRead={...choice,phase:"AMBIENT"};
const equipped:NativeAsyncTvRead={...ambient,wearing:{...wearing,version:2,slots:{...slots,BACK:item.itemId}}};
const project=(r:NativeAsyncTvRead=choice)=>projectNativeAsyncTv(scope,policy,presence,dressing,seed,r,12,now);
test("TV own presence and Dressing authorize projection; published policy hides name",()=>{
 const v=project();assert.ok(v);assert.equal(v.name,"Piner");assert.deepEqual(v.offers,dressing.data.items);assert.equal(v.layers.some(l=>l.slot==="BACK"),false);
 const named={data:{...policy.data,configuration:{...policy.data.configuration,visibleContext:{...policy.data.configuration.visibleContext,name:true}}}};
 assert.equal(projectNativeAsyncTv(scope,named,presence,dressing,seed,choice,12,now)?.name,actor.displayName);
});
test("wrong actor, Visit, Center, policy or pilot scope fails closed",()=>{
 for(const s of [{...scope,canView:false},{...scope,isolatedReview:false},{...scope,selfId:id(99)},{...scope,visitId:id(99)},{...scope,policyRef:"tvp1-default"}])assert.equal(projectNativeAsyncTv(s,policy,presence,dressing,seed,choice,12,now),null);
 for(const p of [null,{data:{...presence.data,centerId:id(99)}},{data:{...presence.data,actors:[]}},{data:{...presence.data,cursor:11}},{data:{...presence.data,actors:[actor,{...actor,pinoriaSelfId:id(90)}]}}])assert.equal(projectNativeAsyncTv(scope,policy,p,dressing,seed,choice,12,now),null);
 assert.equal(projectNativeAsyncTv(scope,null,presence,dressing,seed,choice,12,now),null);
});
test("only own exact offer read and current arrival policy allows Choice",()=>{
 for(const d of [null,{data:{...dressing.data,items:[]}},{data:{...dressing.data,items:[{...dressing.data.items[0],image:{...img,bytesBase64:"BBBB"}}]}}])assert.equal(projectNativeAsyncTv(scope,policy,presence,d,seed,choice,12,now),null);
 assert.equal(projectNativeAsyncTv(scope,policy,presence,dressing,seed,choice,12,new Date("2026-12-14T04:00:00Z")),null);
});
test("Ambient can retain baseline after acceptance; only exact one-slot simulated Wearing commit renders",()=>{
 const a=projectNativeAsyncTv(scope,policy,presence,null,seed,ambient,12,now);assert.ok(a);assert.equal(a.offers.length,0);
 const b=projectNativeAsyncTv(scope,policy,presence,null,seed,equipped,12,now,a);assert.ok(b);assert.equal(b.layers.find(l=>l.slot==="BACK")?.itemId,item.itemId);
 assert.equal(project({...choice,wearing:equipped.wearing}),null);
 assert.equal(project({...ambient,wearing:{...wearing,version:2,slots:{...slots,HEADWEAR:item.itemId}}}),null);
 assert.equal(projectNativeAsyncTv(scope,policy,presence,null,seed,ambient,12,now,b),null);
 assert.equal(projectNativeAsyncTv(scope,policy,presence,dressing,seed,choice,12,now,b),null);
});
test("calibration drift and missing native presence hide overlay even after mock commit",()=>{
 assert.equal(projectNativeAsyncTv(scope,policy,presence,null,{...seed,media:{...seed.media,items:[...worn,{...item,scale:2}]}},equipped,12,now),null);
 assert.equal(projectNativeAsyncTv(scope,policy,{data:{...presence.data,cursor:13,actors:[]}},null,seed,equipped,13,now),null);
 assert.equal(projectNativeAsyncTv(scope,policy,presence,null,seed,equipped,13,now),null);
});
