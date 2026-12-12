import test from "node:test";
import assert from "node:assert/strict";
import {planNativeWishFacade,executeNativeWishFacade} from "./person-pls-wish-bo-facade";
import {boPlsWishHostDecision} from "./bo-pls-wish-host-contract";
import type {BoAccessRequest,BoAccessResponse} from "./bo-core";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const origin="https://bo.staging.pinohouse.art",mode="/api/bo/pinoria/pls-wish/economy-mode",native="/api/bo/pinoria/person-pls-wish/events",center=id(1),event=id(2),q="?centerId="+center;
const plan=(path:string)=>planNativeWishFacade(new Request(origin+path),"staging");
const response=(data:unknown,status=200):BoAccessResponse=>({status,body:{data},requestId:"local-proof"});
const modeResponse=(m="PERSON",epoch=3,centerId=center)=>response({centerId,mode:m,epoch});
const row={eventId:event,personId:id(3),centerId:center,selfId:id(4),actorUserId:id(5),sourceType:"TIMEKEEPING_SESSION",sourceId:id(6),createdAt:"2026-11-30T00:00:00.000Z",count:1,unitCost:10,spent:10,balanceBefore:20,balanceAfter:10,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"qa",highestRarity:5,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,personName:"QA",personGender:null,centerName:null,actorName:null,reversedByName:null,policyName:null,bannerName:null};
const detail={...row,outcomes:[{ordinal:1,item_id:id(10),item_revision:1,rarity:5,duplicate:0,grant_event_id:id(11),before4:0,before5:0,before_featured:0,after4:0,after5:0,after_featured:0,itemName:null,provenance:"WISH_DRAW"}]};
test("mode and native list/detail are exact staging BO GET-only routes",()=>{
 for(const path of [mode,native,native+"/"+event,native+"/"+event+"/reward-media/1"]){
  assert.equal(boPlsWishHostDecision("bo.staging.pinohouse.art",path,"GET"),"next");
  for(const host of ["ho.staging.pinohouse.art","tos.staging.pinohouse.art","bo.pinohouse.art"])assert.equal(boPlsWishHostDecision(host,path,"GET"),"not_found");
  for(const method of ["POST","DELETE","HEAD"])assert.equal(boPlsWishHostDecision("bo.staging.pinohouse.art",path,method),"not_found");
 }
 for(const path of [mode+"/",native+"/",native+"/"+event+"/invalidate",native+"/"+event+"/reward-media/0",native+"/"+event+"/reward-media/11",native+"/"+event+"/reward-media/01",native+"/bad"])assert.equal(boPlsWishHostDecision("bo.staging.pinohouse.art",path,"GET"),"not_found");
 for(const path of [mode,mode+q+"&mode=PERSON",mode+q+"&centerId="+center,native+q+"&learnerId="+event,native+q+"&limit=101"])assert.throws(()=>plan(path));
 assert.throws(()=>planNativeWishFacade(new Request(origin+native+q,{headers:{"idempotency-key":"irrelevant"}}),"staging"));
 assert.throws(()=>planNativeWishFacade(new Request(origin+native+q),"production"));
 assert.deepEqual(plan(mode+q),{kind:"mode",centerId:center});
});
test("mode read and native wire read use only the exact provider descriptors",async()=>{
 const calls:BoAccessRequest[]=[];
 const reply=response(detail);
 const read=async(r:BoAccessRequest)=>{calls.push(r);return r.path.endsWith("economy-mode")?modeResponse():reply;};
 assert.deepEqual(await executeNativeWishFacade(plan(mode+q),read),modeResponse());
 assert.equal(calls.length,1);calls.length=0;
 assert.equal(await executeNativeWishFacade(plan(native+"/"+event+q),read),reply);
 assert.deepEqual(calls,[{method:"GET",path:"pinoria/pls-wish/economy-mode",resource:{centerId:center}},{method:"GET",path:"pinoria/person-pls-wish/events/"+event,resource:{centerId:center}},{method:"GET",path:"pinoria/pls-wish/economy-mode",resource:{centerId:center}}]);
});
test("unavailable/legacy/drain/denied and drift never expose native readback",async()=>{
 for(const first of [modeResponse("ABSENT",0),modeResponse("LEGACY",1),modeResponse("DRAIN",2),response(null,403)]){
  let calls=0;const result=await executeNativeWishFacade(plan(native+q),async()=>{calls++;return first;});
  assert.equal(result.status,first.status===200?409:403);assert.equal(calls,1);
 }
 for(const last of [modeResponse("DRAIN",2),response(null,403)]){
  let calls=0;const result=await executeNativeWishFacade(plan(native+q),async()=>++calls===1?modeResponse():calls===2?response([row]):last);
  assert.equal(result.status,last.status===200?409:403);assert.equal(calls,3);
 }
 await assert.rejects(executeNativeWishFacade(plan(native+q),async(r)=>r.path.endsWith("economy-mode")?modeResponse():response([{...row,centerId:id(99)}])));
 await assert.rejects(executeNativeWishFacade(plan(mode+q),async()=>modeResponse("PERSON",3,id(99))));
});

const actor=id(12),mediaPath=native+"/"+event+"/reward-media/1",media={itemId:id(10),revision:1,rarity:5,mimeType:"image/png",byteSize:8,bytesBase64:"iVBORw0KGgo="};
const mediaPlan=()=>planNativeWishFacade(new Request(origin+mediaPath+q,{headers:{"x-pino-expected-actor":actor}}),"staging");
const context=(userId=actor)=>response({userId,surface:"BO",entitled:true,permissionKeys:["pinoria.wish_event.view"]});
test("native protected media plan has exact actor and ordinal, no additional query or writes",()=>{
 assert.deepEqual(mediaPlan(),{kind:"media",centerId:center,eventId:event,ordinal:1,actorId:actor});
 assert.throws(()=>plan(mediaPath+q));
 for(const path of [mediaPath+q+"&itemId="+event,mediaPath+q+"&centerId="+center,mediaPath.replace("/1","/01")+q])assert.throws(()=>planNativeWishFacade(new Request(origin+path,{headers:{"x-pino-expected-actor":actor}}),"staging"));
 assert.throws(()=>planNativeWishFacade(new Request(origin+mediaPath+q,{headers:{"x-pino-expected-actor":"bad"}}),"staging"));
});
test("native media uses current context, mode, exact historical readbacks and bytes",async()=>{
 const calls:string[]=[];const reply=response(media);
 const read=async(r:BoAccessRequest)=>{assert.deepEqual(r.resource,{centerId:center});assert.equal(r.method,"GET");calls.push(r.path);return r.path==="context"?context():r.path.endsWith("economy-mode")?modeResponse():r.path.includes("/reward-media/")?reply:response(detail);};
 assert.equal(await executeNativeWishFacade(mediaPlan(),read),reply);
 assert.deepEqual(calls,["pinoria/pls-wish/economy-mode","context","pinoria/person-pls-wish/events/"+event,"pinoria/person-pls-wish/events/"+event+"/reward-media/1","pinoria/person-pls-wish/events/"+event,"pinoria/pls-wish/economy-mode","context"]);
});
test("native media denies actor change before or after read and never returns stale media",async()=>{
 for(const firstDenied of [true,false]){
  let contexts=0,mediaCalls=0;
  const result=await executeNativeWishFacade(mediaPlan(),async r=>r.path==="context"?(++contexts===(firstDenied?1:2)?context(id(99)):context()):r.path.endsWith("economy-mode")?modeResponse():r.path.includes("/reward-media/")?(mediaCalls++,response(media)):response(detail));
  assert.equal(result.status,403);assert.equal(mediaCalls,firstDenied?0:1);
 }
 let modes=0;const changed=await executeNativeWishFacade(mediaPlan(),async r=>r.path==="context"?context():r.path.endsWith("economy-mode")?(++modes===1?modeResponse():modeResponse("DRAIN",2)):r.path.includes("/reward-media/")?response(media):response(detail));
 assert.equal(changed.status,409);
 for(const bad of [{...media,rarity:4},{...media,revision:2},{...media,byteSize:9},{...media,mimeType:"text/html"}])await assert.rejects(executeNativeWishFacade(mediaPlan(),async r=>r.path==="context"?context():r.path.endsWith("economy-mode")?modeResponse():r.path.includes("/reward-media/")?response(bad):response(detail)));
 let details=0;await assert.rejects(executeNativeWishFacade(mediaPlan(),async r=>r.path==="context"?context():r.path.endsWith("economy-mode")?modeResponse():r.path.includes("/reward-media/")?response(media):response(++details===1?detail:{...detail,sourceId:id(99)})));
 const abort=new AbortController();abort.abort();await assert.rejects(executeNativeWishFacade(mediaPlan(),async()=>{throw Error("unexpected read");},abort.signal));
});

test("native invalidation admits only exact POST perimeter; read plans stay read-only",()=>{
 const action=native+"/"+event+"/invalidate";
 assert.equal(boPlsWishHostDecision("bo.staging.pinohouse.art",action,"POST"),"next");
 for(const h of ["ho.staging.pinohouse.art","tos.staging.pinohouse.art","bo.pinohouse.art","unknown.invalid"])assert.equal(boPlsWishHostDecision(h,action,"POST"),"not_found");
 for(const m of ["GET","HEAD","PUT","PATCH","DELETE"])assert.equal(boPlsWishHostDecision("bo.staging.pinohouse.art",action,m),"not_found");
 for(const path of [action+"/",action.toUpperCase().replace("/API/","/api/"),native+"/bad/invalidate",native+"/"+event+"/reward-media/1",native+"/"+event+"/complete"])assert.notEqual(boPlsWishHostDecision("bo.staging.pinohouse.art",path,"POST"),"next");
 assert.throws(()=>plan(action+q));
});
